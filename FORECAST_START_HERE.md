# AgriLink: next reported mandi-price forecasting

## What is delivered

A real scikit-learn RandomForestRegressor training/evaluation pipeline, two baselines, chronological validation/testing, saved models and per-prediction evidence, and an AgriLink forecast panel. The panel also works as a standalone page at /forecast/index.html. Python trains the models; the existing AgriLink server displays exported results. No separate Python server, database migration or authentication change is required.

Current status: software tested using isolated synthetic fixtures. Real historical data has not been obtained. Therefore no real-trained model, claimed accuracy, or invented market forecast is included. The screen correctly says "No model trained yet" until a successful real-data run. The packaged results.json is only that unavailable status.

## 1. Install the update

Stop the app (Ctrl+C). Back up your AgriLink folder.
Extract the ZIP and copy everything INSIDE its AgriLink folder into your existing project directory. Do not create AgriLink inside AgriLink. The correct directory is the one containing package.json:

C:\Users\kante\Downloads\AgriLink_VSCode\AgriLink

From the VS Code PowerShell terminal, run:

```powershell
cd "C:\Users\kante\Downloads\AgriLink_VSCode\AgriLink"
node scripts/install-forecast.mjs
pnpm --dir . dev
```

Open http://localhost:5173/forecast/index.html. Add crop and FPO-assisted crop forms also gain a forecast panel. Older app build errors (such as a missing app/voice.ts) must be fixed independently. The installer adds a loader to your existing app.js and keeps a backup, preserving previous eye-button and kg-label edits. Replacing app.js with an older patch later may require rerunning this installer.

## 2. Prepare Python once

Open a second terminal in the same project folder. You already have Python 3.13; use it here:

```powershell
py -3.13 -m venv .venv-forecast
.\.venv-forecast\Scripts\python.exe -m pip install -r ml\forecast\requirements.txt
```

If the py launcher is unavailable, use `python -m venv .venv-forecast` for the first command. You do not need to activate the environment. Python 3.12 also works. Pinned versions were tested on Python 3.12 in this workspace; a Windows/Python 3.13 installation has not been executed here.

## 3. Obtain historical data

See ml/forecast/DATA_GUIDE.md. Save your real CSV as ml/data/mandi_history.csv. Create ml/data if necessary:

```powershell
New-Item -ItemType Directory -Force ml\data
```

Default study: Andhra Pradesh, Tomato, Onion and Potato, one market/variety/grade series each. Edit ml/forecast/config.json if your data supports a different scope. Aim for 12–24 months. Today's prices alone are insufficient. No API key is needed to train an already downloaded CSV.

## 4. Train, compare and publish locally

If the CSV prices are in rupees per quintal, run this command. Replace the source URL if your data came from a different source:

```powershell
.\.venv-forecast\Scripts\python.exe ml\forecast\train.py --csv ml\data\mandi_history.csv --price-unit quintal --source-url "https://agmarknet.gov.in/" --source-note "Historical export; record its actual download date and licence here" --publish
```

For prices already in rupees per kilogram, use --price-unit kg. Never select the wrong unit. Multiple files are supported after --csv, separated by spaces; quote filenames containing spaces. Use one unit for all files.

A run succeeds only if all three crops have enough training/validation/test observations. It outputs:
- ml/outputs/<run-id>/report.html: readable evaluation report with failures as well as successes.
- evaluation.json: protocol, configurations, input hashes, library versions, validation/test scores.
- *_test_predictions.csv: every held-out target and each model's prediction/error.
- *_observations.csv: the selected source observations.
- *.joblib: final fitted forests. These stay local; never load pickle/joblib models from an untrusted sender.
- public/forecast/results.json: public aggregate metrics, recent prices and the forecast used by the app.

Open report.html directly in your browser to review it. Refresh localhost to see the forecasts. The forecast does not automatically change a farmer's price. "Use this estimate" copies it only on request and only when the crop matches and the imported data is within the freshness window.

## 5. Understand the target and evaluation

Target: the next REPORTED modal wholesale price after an observed report for the exact same state/district/market/commodity/variety/grade. It is not necessarily tomorrow's price. The future report date is unknown at prediction time. Training/evaluation omit target gaps longer than 14 days; this restriction is displayed. The predictor has not been validated for longer gaps.

Features: latest reported price; previous-report lags; 7-report and 14-report averages; 7-report price spread; last price available at least seven calendar days earlier; days between reports; month sine/cosine; weekday of the known report. These use only information available by the forecast origin. No future arrival, weather, target-date, minimum or maximum price is used as an input. Separate models are fitted for separate market series, so unlike produce is not pooled. Month captures a seasonal proxy; it is not a measured agronomic season label.

Global calendar cutoffs: first 70% of the overall observed span for training, next 15% for validation, last 15% for test, partitioned by TARGET date. The actual number of rows can differ from these percentages because reporting is irregular. No random shuffle. Models are trained only on labels known by the relevant cutoff.

Two predeclared RF settings are compared using validation MAE. The best RF and two baselines (last observed, mean of last 7 reports) are compared on validation; the best method is selected there. The RF is then refitted on train+validation before test scoring. Later test predictions use earlier observed test prices as lagged inputs, representing rolling one-step forecasting, not a multi-step forecast from one fixed origin. There is no updating with unseen future test labels. Test scores are not used for choosing a method or tuning it. A simple baseline may be the selected forecasting method.

After all evaluation is complete, the final RF is refitted on all labelled pairs for the newest forecast. The displayed test errors belong to the earlier evaluated model, not a separate test of the final refit. MAE and RMSE are in INR/kg; there is no classification-style "accuracy percentage". Negative RF improvement means the RF did worse than the validation-selected baseline on test. Feature importances are descriptive, not causal explanations. No calibrated prediction interval is claimed.

This is an initial chronological holdout study. Stronger claims need further seasons/markets and predeclared rolling-origin evaluations. No forecast or income improvement is guaranteed.

## 6. Refreshing and stale data

This is an offline batch training workflow. Import new reports and rerun the command to update predictions; there is no automatic daily historical download or scheduler in this version. The UI shows the last data date and marks data older than seven calendar days as historical/stale. It disables copying stale estimates into the price field. The next reported price may already exist at the source even inside seven days, so check for updates before acting.

The older recency-weighted benchmark remains separate and is labelled "Recent market benchmark" in the crop form. New forecast labels are in English. Existing translations and deferred voice setup are preserved.

## 7. Software checks

```powershell
.\.venv-forecast\Scripts\python.exe ml\forecast\test_forecast.py
```

Tests generate SYNTHETIC fixtures in temporary folders and never publish them. They test parsing/units, conflicting duplicates, future-data isolation, report gaps, target-date splits, metrics, training-only series selection, full three-crop execution, and whether changing test labels improperly changes model selection. They establish software behavior, not real-world forecasting quality.

Validation limitation: a Chromium browser binary was unavailable here, so a full visual browser run was not completed. JavaScript syntax, generated UI states and installer checks passed. Check the page on your Windows browser after installing.
