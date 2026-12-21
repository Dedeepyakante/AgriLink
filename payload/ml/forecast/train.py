"""Reproducible next-reported mandi-price forecasting. No data downloads or synthetic training data.
All prices are converted explicitly to INR/kg. Run --help for the import contract.
"""
from __future__ import annotations
import argparse, hashlib, html, json, math, os, platform, tempfile
from datetime import datetime, timezone
from pathlib import Path
import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.ensemble import RandomForestRegressor

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
GROUP = ['state', 'district', 'market', 'commodity', 'variety', 'grade']
FEATURES = ['last_price', 'previous_report_price', 'lag2_report_price', 'lag6_report_price',
            'mean7_reports', 'mean14_reports', 'std7_reports', 'price_at_least_7_days_ago',
            'days_since_previous_report', 'month_sin', 'month_cos', 'weekday']
METHODS = ['random_forest', 'last_observed', 'mean7_reports']
LABELS = {'random_forest': 'Random Forest', 'last_observed': 'Last observed price',
          'mean7_reports': 'Moving average of 7 reports'}
ALIASES = {'arrival_date': 'date', 'report_date': 'date', 'price_date': 'date',
           'modal_price_rs_quintal': 'modal_price', 'modal_price_rs_kg': 'modal_price',
           'commodity_name': 'commodity', 'market_name': 'market', 'state_name': 'state',
           'district_name': 'district'}


def load_history(paths, unit, state, crops):
    """Parse explicit ISO or DD/MM/YYYY dates; retain varieties/grades as distinct series."""
    frames, sources = [], []
    for path in paths:
        path = Path(path)
        content = path.read_bytes()
        frame = pd.read_csv(path, dtype=str, encoding='utf-8-sig')
        names = [str(c).strip().lower().replace(' ', '_').replace('.', '').replace('/', '_') for c in frame.columns]
        # Support the OGD names: State, District, Market, Commodity, Variety, Grade, Arrival_Date, Modal_Price.
        names = [ALIASES.get(c, c) for c in names]
        if len(names) != len(set(names)):
            raise ValueError(f'Duplicate or ambiguous CSV columns in {path.name}.')
        frame.columns = names
        required = {'state', 'market', 'commodity', 'variety', 'date', 'modal_price'}
        missing = required - set(frame.columns)
        if missing:
            raise ValueError(f'{path.name}: missing columns: {sorted(missing)}. See DATA_GUIDE.md.')
        for optional in ['district', 'grade']:
            if optional not in frame:
                frame[optional] = 'Not specified'
        frame['source_file'] = path.name
        frames.append(frame)
        sources.append({'filename': path.name, 'sha256': hashlib.sha256(content).hexdigest(), 'rows': len(frame)})
    raw = pd.concat(frames, ignore_index=True)
    for col in GROUP:
        raw[col] = raw[col].fillna('').str.strip()
    aliases = {'tomatoes': 'tomato', 'onions': 'onion', 'potatoes': 'potato'}
    raw['commodity'] = raw['commodity'].map(lambda v: aliases.get(v.casefold(), v.casefold()))
    wanted = {c.casefold(): c for c in crops}
    raw = raw[(raw.state.str.casefold() == state.casefold()) & raw.commodity.isin(wanted)].copy()
    if raw.empty:
        raise ValueError('No rows match the configured state and crops.')
    raw['commodity'] = raw.commodity.map(wanted)
    raw['state'] = state
    # Normalize casing for grouping without combining different markets/varieties.
    for col in ['district', 'market', 'variety', 'grade']:
        raw[col] = raw[col].str.casefold().str.title()
    dates = raw['date'].astype(str).str.strip()
    parsed = pd.Series(pd.NaT, index=raw.index, dtype='datetime64[ns]')
    iso = dates.str.fullmatch(r'\d{4}-\d{2}-\d{2}')
    dmy = dates.str.fullmatch(r'\d{2}/\d{2}/\d{4}')
    parsed.loc[iso] = pd.to_datetime(dates.loc[iso], format='%Y-%m-%d', errors='coerce')
    parsed.loc[dmy] = pd.to_datetime(dates.loc[dmy], format='%d/%m/%Y', errors='coerce')
    raw['date'] = parsed
    value = pd.to_numeric(raw['modal_price'].str.replace(',', '', regex=False), errors='coerce')
    raw['price'] = value / (100 if unit == 'quintal' else 1)
    invalid = raw.date.isna() | ~np.isfinite(raw.price) | (raw.price <= 0)
    invalid |= raw.date > pd.Timestamp(datetime.now(timezone.utc).date())
    for col in GROUP:
        invalid |= raw[col].eq('')
    if 'min_price' in raw and 'max_price' in raw:
        lo = pd.to_numeric(raw.min_price.str.replace(',', '', regex=False), errors='coerce')
        hi = pd.to_numeric(raw.max_price.str.replace(',', '', regex=False), errors='coerce')
        invalid |= lo.notna() & hi.notna() & ((lo > value) | (hi < value) | (lo > hi))
    if invalid.any():
        raise ValueError(f'{int(invalid.sum())} invalid matching rows (dates, blank fields, prices or min/modal/max order). '
                         'Correct the input; the trainer does not silently discard these rows.')
    keys = GROUP + ['date']
    conflicts = raw.groupby(keys).price.nunique()
    if (conflicts > 1).any():
        example = str(conflicts[conflicts > 1].index[0])
        raise ValueError(f'Conflicting prices for the same date/market/variety/grade: {example}. Resolve the source records; no averaging is applied.')
    duplicates = int(raw.duplicated(keys).sum())
    raw = raw.drop_duplicates(keys).sort_values(keys).reset_index(drop=True)
    return raw, {'files': sources, 'matched_rows': len(raw), 'exact_duplicates_removed': duplicates,
                 'input_unit': 'INR/' + unit, 'output_unit': 'INR/kg',
                 'missing_dates': 'Left missing; no interpolation or forward filling of targets.'}


def feature_at(g, i):
    """All features use only information published by origin date i, including that day's price."""
    date = g.iloc[i].date
    p = g.price.to_numpy(float)
    earlier = g[g.date <= date - pd.Timedelta(days=7)]
    if i < 13 or earlier.empty:
        return None
    angle = 2 * math.pi * date.month / 12
    return dict(zip(FEATURES, [p[i], p[i-1], p[i-2], p[i-6], np.mean(p[i-6:i+1]),
               np.mean(p[i-13:i+1]), np.std(p[i-6:i+1]), float(earlier.iloc[-1].price),
               (date-g.iloc[i-1].date).days, math.sin(angle), math.cos(angle), date.dayofweek]))


def build_pairs(g, max_gap):
    g = g.sort_values('date').reset_index(drop=True)
    rows, excluded_gaps = [], 0
    for i in range(len(g)-1):
        f = feature_at(g, i)
        if f is None:
            continue
        next_date = g.iloc[i+1].date
        gap = (next_date - g.iloc[i].date).days
        if gap > max_gap:
            excluded_gaps += 1
            continue
        rows.append({**f, 'origin_date': g.iloc[i].date, 'target_date': next_date,
                     'target': float(g.iloc[i+1].price), 'gap_days': gap})
    return pd.DataFrame(rows), excluded_gaps


def split_pairs(pairs, train_end, validation_end):
    # Split on label date, so no training target lies in validation/test, even at boundaries.
    return (pairs[pairs.target_date <= train_end].copy(),
            pairs[(pairs.target_date > train_end) & (pairs.target_date <= validation_end)].copy(),
            pairs[pairs.target_date > validation_end].copy())


def metric(y, predicted):
    errors = np.asarray(predicted, float) - np.asarray(y, float)
    return {'mae': float(np.mean(np.abs(errors))), 'rmse': float(np.sqrt(np.mean(errors**2))), 'n': len(errors)}


def forest(params, seed):
    return RandomForestRegressor(n_estimators=200, random_state=seed, n_jobs=1, **params)


def model_predictions(model, frame):
    return {'random_forest': model.predict(frame[FEATURES]),
            'last_observed': frame.last_price.to_numpy(), 'mean7_reports': frame.mean7_reports.to_numpy()}


def summarize(frame, predictions):
    return {method: metric(frame.target, pred) for method, pred in predictions.items()}


def choose_series(data, config, train_end):
    """Choose from training-period coverage only, never by test accuracy."""
    selected = []
    for crop in config['crops']:
        rows = data[data.commodity == crop]
        explicit = config.get('series', {}).get(crop, {})
        for field in ['district', 'market', 'variety', 'grade']:
            if explicit.get(field):
                rows = rows[rows[field].str.casefold() == explicit[field].casefold()]
        coverage = rows[rows.date <= train_end].groupby(GROUP).size().sort_index()
        if coverage.empty:
            raise ValueError(f'No training-period series for {crop}; check state/crop/config.series filters.')
        # Stable tie break by group name, maximum history based only on training dates.
        key = coverage.sort_values(ascending=False, kind='stable').index[0]
        selected.append(rows[(rows[GROUP] == pd.Series(key, index=GROUP)).all(axis=1)].sort_values('date').reset_index(drop=True))
    return selected


def train_one(g, config, train_end, validation_end, evidence_dir):
    identity = {k: str(g.iloc[0][k]) for k in GROUP}
    title = ' / '.join(identity[k] for k in ['commodity', 'market', 'variety', 'grade'])
    if (g.date.max()-g.date.min()).days < config['minimum_history_days']:
        raise ValueError(f'{title}: fewer than {config["minimum_history_days"]} calendar days of history.')
    pairs, excluded = build_pairs(g, config['maximum_target_gap_days'])
    if pairs.empty:
        raise ValueError(f'{title}: too little history for lagged features.')
    train, val, test = split_pairs(pairs, train_end, validation_end)
    for partition, frame in [('train', train), ('validation', val), ('test', test)]:
        minimum = config['minimum_' + partition + '_rows']
        if len(frame) < minimum:
            raise ValueError(f'{title}: {partition} has {len(frame)} target rows, needs {minimum}. '
                             'Supply more history or select another supported series. No results published.')
    candidates = [{'max_depth': 6, 'min_samples_leaf': 5}, {'max_depth': 12, 'min_samples_leaf': 3}]
    tuning, models = [], []
    for params in candidates:
        m = forest(params, config['random_seed']).fit(train[FEATURES], train.target)
        tuning.append({'parameters': params, **metric(val.target, m.predict(val[FEATURES]))})
        models.append(m)
    index = int(np.argmin([r['mae'] for r in tuning]))
    chosen_params = candidates[index]
    validation_predictions = model_predictions(models[index], val)
    val_scores = summarize(val, validation_predictions)
    # Winner selected exclusively on validation MAE; test is never used for selection.
    method = min(METHODS, key=lambda k: val_scores[k]['mae'])
    train_val = pd.concat([train, val])
    evaluated = forest(chosen_params, config['random_seed']).fit(train_val[FEATURES], train_val.target)
    test_predictions = model_predictions(evaluated, test)
    test_scores = summarize(test, test_predictions)
    best_baseline = min(['last_observed', 'mean7_reports'], key=lambda k: val_scores[k]['mae'])
    base_mae = test_scores[best_baseline]['mae']
    improvement = ((base_mae - test_scores['random_forest']['mae']) / base_mae * 100) if base_mae else None
    final = forest(chosen_params, config['random_seed']).fit(pairs[FEATURES], pairs.target)
    last = feature_at(g, len(g)-1)
    current = pd.DataFrame([last], columns=FEATURES)
    forecasts = {'random_forest': float(final.predict(current)[0]),
                 'last_observed': float(last['last_price']), 'mean7_reports': float(last['mean7_reports'])}
    series_id = hashlib.sha256(json.dumps(identity, sort_keys=True).encode()).hexdigest()[:16]
    evidence_dir.mkdir(parents=True, exist_ok=True)
    joblib.dump(final, evidence_dir / f'{series_id}.joblib')
    evidence = test[['origin_date', 'target_date', 'gap_days', 'target']].copy()
    for name, pred in test_predictions.items():
        evidence[name] = pred
        evidence[name+'_absolute_error'] = np.abs(pred-test.target.to_numpy())
    evidence.to_csv(evidence_dir / f'{series_id}_test_predictions.csv', index=False)
    # Snapshot the retained source series for reproducibility; no fabricated rows.
    g[GROUP+['date','price']].to_csv(evidence_dir / f'{series_id}_observations.csv', index=False)
    partition_dates = {}
    for name, frame in [('train', train), ('validation', val), ('test', test)]:
        partition_dates[name] = {'rows': len(frame), 'first_target': str(frame.target_date.min().date()),
                                 'last_target': str(frame.target_date.max().date())}
    worst = evidence.assign(error=evidence['random_forest_absolute_error']).nlargest(5, 'error')
    return {'id': series_id, **identity, 'last_report_date': str(g.iloc[-1].date.date()),
            'last_reported_price': float(g.iloc[-1].price), 'selected_method': method,
            'forecast': forecasts[method], 'forecasts': forecasts, 'test_metrics': test_scores,
            'validation_metrics': val_scores, 'validation_best_baseline': best_baseline,
            'rf_test_improvement_percent': improvement, 'rf_beats_baseline_on_test': bool(test_scores['random_forest']['mae'] < base_mae),
            'split': partition_dates, 'tuning': tuning, 'target_gap_days': {
                'median': float(pairs.gap_days.median()), 'max': int(pairs.gap_days.max()), 'excluded_long_gaps': excluded},
            'feature_importance': dict(zip(FEATURES, map(float, evaluated.feature_importances_))),
            'recent_observations': [{'date': str(r.date.date()), 'price': float(r.price)} for _,r in g.tail(30).iterrows()],
            'test_examples': [{'origin_date': str(r.origin_date.date()), 'target_date': str(r.target_date.date()),
                              'actual': float(r.target), 'rf': float(r.random_forest),
                              'absolute_error': float(r.random_forest_absolute_error)} for _,r in worst.iterrows()]}


def write_json(path, value):
    path = Path(path); path.parent.mkdir(parents=True, exist_ok=True)
    # Replacement happens only after complete serialization and close (Windows compatible).
    data = json.dumps(value, indent=2, ensure_ascii=False, allow_nan=False)
    with tempfile.NamedTemporaryFile('w', encoding='utf-8', dir=path.parent, delete=False) as f:
        f.write(data); temporary = f.name
    os.replace(temporary, path)


def render_report(report):
    e = lambda x: html.escape(str(x))
    sections = []
    for s in report['series']:
        rows = ''.join('<tr><td>'+e(LABELS[m])+'</td><td>'+str(s['test_metrics'][m]['n'])+'</td><td>'+f'{s["test_metrics"][m]["mae"]:.3f}'+'</td><td>'+f'{s["test_metrics"][m]["rmse"]:.3f}'+'</td></tr>' for m in METHODS)
        failures = ''.join(f'<tr><td>{e(r["target_date"])}</td><td>{r["actual"]:.2f}</td><td>{r["rf"]:.2f}</td><td>{r["absolute_error"]:.2f}</td></tr>' for r in s['test_examples'])
        sections.append(f'<section><h2>{e(s["commodity"])} · {e(s["market"])}</h2><p>{e(s["variety"])} · {e(s["grade"])} · last report {e(s["last_report_date"])}</p><p>Selected using validation: <b>{e(LABELS[s["selected_method"]])}</b>. RF beat the validation-selected baseline on test: <b>{e(s["rf_beats_baseline_on_test"])}</b>.</p><table><tr><th>Method</th><th>Test rows</th><th>MAE ₹/kg</th><th>RMSE ₹/kg</th></tr>{rows}</table><h3>Largest Random Forest test errors</h3><table><tr><th>Target report date</th><th>Actual ₹/kg</th><th>RF ₹/kg</th><th>Absolute error</th></tr>{failures}</table><details><summary>Splits, parameters and feature importances</summary><pre>{e(json.dumps({k:s[k] for k in ["split","tuning","feature_importance","target_gap_days"]},indent=2))}</pre></details></section>')
    return f'''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>AgriLink forecasting evaluation</title><style>body{{font:16px/1.55 system-ui;max-width:1050px;margin:40px auto;padding:20px;color:#173a2b;background:#f7f9f5}}section{{background:white;padding:24px;margin:24px 0;border:1px solid #c9d6cd;border-radius:12px}}table{{border-collapse:collapse;width:100%;text-align:left}}td,th{{border-bottom:1px solid #dae3dc;padding:10px}}pre{{white-space:pre-wrap;overflow-wrap:anywhere}}h1{{font-size:32px}}a{{color:#126547}}</style><h1>AgriLink · Next reported mandi price</h1><p>Generated {e(report['generated_at'])}. Prices and errors: INR/kg.</p><p>{e(report['evaluation_protocol'])}</p><p>Source declared by dataset importer: {e(report['source']['url'])}. {e(report['source']['note'])}</p><p>Publication status: {e(report['data_kind'])}. No predictive interval is claimed. Future performance may differ. Forecast dates are not known in advance.</p>{''.join(sections)}<details><summary>Reproducibility and data quality</summary><pre>{e(json.dumps({k:report[k] for k in ['source','data_quality','versions','config']},indent=2))}</pre></html>'''


def run(args):
    config = json.loads(Path(args.config).read_text(encoding='utf-8'))
    if len(config.get('crops', [])) != 3 or len(set(config['crops'])) != 3:
        raise ValueError('This study requires exactly three distinct crops in config.json.')
    if not args.source_url.startswith('https://'):
        raise ValueError('Provide the real HTTPS source URL for your dataset.')
    data, quality = load_history(args.csv, args.price_unit, config['state'], config['crops'])
    start, end = data.date.min(), data.date.max()
    days = (end-start).days
    train_end = start+pd.Timedelta(days=int(days*.70))
    validation_end = start+pd.Timedelta(days=int(days*.85))
    selected = choose_series(data, config, train_end)
    output = Path(args.output)
    output.mkdir(parents=True, exist_ok=True)
    run_id = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
    run_dir = output / run_id
    all_series = [train_one(g, config, train_end, validation_end, run_dir) for g in selected]
    report = {'schema_version': 1, 'available': True, 'data_kind': 'historical_import',
              'generated_at': datetime.now(timezone.utc).isoformat(), 'state': config['state'],
              'target': 'Next reported modal wholesale price for the same market, crop, variety and grade',
              'freshness_days': config['freshness_days'], 'series': all_series,
              'source': {'url': args.source_url, 'note': args.source_note,
                         'provenance': 'Declared by importer; the software does not authenticate third-party CSV files.'},
              'evaluation_protocol': 'Global 70/15/15 chronological calendar cutoffs by target date. '
                   'Series chosen by training coverage. RF settings and deployed method selected on validation MAE. '
                   'RF refit on train+validation before one-step test scoring; observed earlier test reports may be used as later test inputs. '
                   'Test scores are not used for selection. Production RF is refit on all labelled pairs only after evaluation.',
              'config': config, 'data_quality': quality, 'versions': {'python': platform.python_version(),
                   'numpy': np.__version__, 'pandas': pd.__version__, 'sklearn': sklearn.__version__}}
    write_json(run_dir/'evaluation.json', report)
    (run_dir/'report.html').write_text(render_report(report), encoding='utf-8')
    if args.publish:
        # Only aggregate numbers/source metadata are public. Pickles and raw observations remain in ml/outputs.
        write_json(ROOT/'public/forecast/results.json', report)
        print('Published public/forecast/results.json. Refresh AgriLink. Historical/stale inputs are labelled in the UI.')
    print(f'Evaluation: {run_dir / "report.html"}')
    for s in all_series:
        print(f'{s["commodity"]} | {s["market"]} | selected={s["selected_method"]} | test RF MAE={s["test_metrics"]["random_forest"]["mae"]:.3f} INR/kg | RF beats baseline={s["rf_beats_baseline_on_test"]}')
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--csv', nargs='+', required=True, help='One or more real historical CSV files. No today-only snapshot.')
    parser.add_argument('--price-unit', choices=['quintal','kg'], required=True, help='Explicit unit of every supplied CSV. 1 quintal = 100 kg.')
    parser.add_argument('--source-url', required=True, help='Provenance URL of your historical dataset')
    parser.add_argument('--source-note', default='', help='Download date, licence, original source and any preprocessing')
    parser.add_argument('--config', default=str(HERE/'config.json'))
    parser.add_argument('--output', default=str(HERE.parent/'outputs'))
    parser.add_argument('--publish', action='store_true', help='Publish results and forecasts to this local AgriLink project after all three series succeed')
    args=parser.parse_args()
    try:
        run(args)
    except (ValueError, OSError, KeyError) as ex:
        parser.exit(2, f'Forecast training stopped: {ex}\n')

if __name__ == '__main__':
    main()
