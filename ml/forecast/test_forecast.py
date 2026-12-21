"""Synthetic software tests only. These fixtures are NOT crop-price research data."""
import argparse, importlib.util, json, tempfile, unittest
from pathlib import Path
import numpy as np
import pandas as pd

HERE=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('forecast_training',HERE/'train.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)


def fixture(crop='Tomato',count=400):
    dates=pd.date_range('2023-01-01',periods=count,freq='D')
    rng=np.random.default_rng(12)
    # Deliberately synthetic smooth trend; no claims about real market accuracy.
    price=20+np.arange(count)*.03+np.sin(np.arange(count)/8)+rng.normal(0,.05,count)
    return pd.DataFrame({'state':'Andhra Pradesh','district':'Test District','market':'Synthetic Test Market',
      'commodity':crop,'variety':'Synthetic','grade':'Test','date':dates,'price':price})


class ForecastTests(unittest.TestCase):
    def test_units_dates_and_duplicates(self):
        with tempfile.TemporaryDirectory() as t:
            p=Path(t)/'input.csv';data=fixture(count=50)
            data['Modal_Price']=data.price*100;data['Arrival_Date']=data.date.dt.strftime('%d/%m/%Y')
            data=data.drop(columns=['price','date']);pd.concat([data,data.iloc[[0]]]).to_csv(p,index=False)
            out,quality=m.load_history([p],'quintal','Andhra Pradesh',['Tomato','Onion','Potato'])
            self.assertAlmostEqual(out.price.iloc[0],fixture(count=50).price.iloc[0]);self.assertEqual(quality['exact_duplicates_removed'],1)
            data2=data.iloc[[0]].copy();data2['Modal_Price']=9999;pd.concat([data,data2]).to_csv(p,index=False)
            with self.assertRaisesRegex(ValueError,'Conflicting'):m.load_history([p],'quintal','Andhra Pradesh',['Tomato'])
    def test_invalid_input_fails(self):
        with tempfile.TemporaryDirectory() as t:
            p=Path(t)/'bad.csv';d=fixture(count=30);d['modal_price']=d.price;d.loc[0,'modal_price']=-2;d.drop(columns='price').to_csv(p,index=False)
            with self.assertRaisesRegex(ValueError,'invalid'):m.load_history([p],'kg','Andhra Pradesh',['Tomato'])
    def test_lags_have_no_future_information(self):
        g=fixture();a=m.feature_at(g,40);changed=g.copy();changed.loc[41:,'price']=100000
        self.assertEqual(a,m.feature_at(changed,40));self.assertEqual(a['last_price'],g.price.iloc[40])
        self.assertEqual(a['previous_report_price'],g.price.iloc[39]);self.assertAlmostEqual(a['mean7_reports'],g.price.iloc[34:41].mean())
    def test_gaps_are_not_filled_and_week_is_calendar_based(self):
        g=fixture().iloc[[i for i in range(400) if i%7!=0]].reset_index(drop=True)
        f=m.feature_at(g,30);anchor=g.iloc[30].date
        self.assertEqual(f['price_at_least_7_days_ago'],g[g.date<=anchor-pd.Timedelta(days=7)].iloc[-1].price)
        pairs,_=m.build_pairs(g,14);self.assertEqual(pairs.iloc[0].target,g.iloc[14].price)
        self.assertTrue((pairs.gap_days>1).any())
        broken=pd.concat([fixture().iloc[:30],fixture().iloc[70:]]).reset_index(drop=True)
        pairs,excluded=m.build_pairs(broken,14);self.assertEqual(excluded,1);self.assertLessEqual(pairs.gap_days.max(),14)
    def test_target_date_splits(self):
        pairs,_=m.build_pairs(fixture(),14);cut1=pd.Timestamp('2023-08-01');cut2=pd.Timestamp('2023-10-01')
        train,val,test=m.split_pairs(pairs,cut1,cut2)
        self.assertTrue((train.target_date<=cut1).all());self.assertTrue((val.target_date>cut1).all());self.assertTrue((val.target_date<=cut2).all());self.assertTrue((test.target_date>cut2).all())
        self.assertTrue((pairs.origin_date<pairs.target_date).all())
    def test_metrics(self):
        r=m.metric([10,20],[12,16]);self.assertEqual(r['mae'],3);self.assertAlmostEqual(r['rmse'],np.sqrt(10))
    def test_scope_selection_uses_training_coverage(self):
        a=fixture(count=300);b=fixture(count=400);b['market']='Other'
        b=b[b.date>'2023-09-01'];data=pd.concat([a,b]);config={'crops':['Tomato'],'series':{}}
        selected=m.choose_series(data,config,pd.Timestamp('2023-08-01'))
        self.assertEqual(selected[0].market.iloc[0],'Synthetic Test Market')
    def test_full_run_and_test_labels_do_not_select_model(self):
        config=json.loads((HERE/'config.json').read_text())
        public=HERE.parent.parent/'public/forecast/results.json';before=public.read_bytes() if public.exists() else None
        with tempfile.TemporaryDirectory() as t:
            t=Path(t);data=pd.concat([fixture(crop) for crop in config['crops']]);data['modal_price']=data.price*100;data=data.drop(columns='price');p=t/'synthetic.csv';data.to_csv(p,index=False)
            args=argparse.Namespace(csv=[p],price_unit='quintal',source_url='https://example.invalid/SYNTHETIC-TEST-ONLY',source_note='Synthetic software test',config=HERE/'config.json',output=t/'outputs',publish=False)
            report=m.run(args);self.assertEqual(len(report['series']),3);self.assertTrue(all(s['test_metrics']['random_forest']['n']>=20 for s in report['series']))
            # Modify only the final holdout targets; the validation-selected method/settings must not change.
            g=fixture();train_end=pd.Timestamp('2023-10-07');val_end=pd.Timestamp('2023-12-06')
            r1=m.train_one(g,config,train_end,val_end,t/'first');g.loc[g.date>val_end,'price']*=2
            r2=m.train_one(g,config,train_end,val_end,t/'changed')
            self.assertEqual(r1['selected_method'],r2['selected_method']);self.assertEqual(r1['tuning'],r2['tuning']);self.assertNotEqual(r1['test_metrics'],r2['test_metrics'])
            self.assertTrue(list((t/'outputs').glob('*/report.html')))
        self.assertEqual(before,public.read_bytes() if public.exists() else None)

if __name__=='__main__':unittest.main(verbosity=2)
