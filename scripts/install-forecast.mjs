import { existsSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));const app=path.join(root,'public/app.js');
for(const f of ['package.json','public/app.js','public/forecast/forecast.js','ml/forecast/train.py'])if(!existsSync(path.join(root,f)))throw Error('Missing '+f+'. Copy the update contents into the existing project folder (next to package.json), not into a nested AgriLink folder.');
let source=readFileSync(app,'utf8');
if(source.includes('AGRILINK_FORECAST_LOADER_V1')){console.log('Forecast panel is already installed.');process.exit(0);}
const marker=`\n// AGRILINK_FORECAST_LOADER_V1
(function(){if(document.querySelector('script[data-agri-forecast]'))return;var s=document.createElement('script');s.src='/forecast/forecast.js';s.dataset.agriForecast='1';document.body.appendChild(s);})();\n`;
copyFileSync(app,app+'.before-forecast-'+Date.now());writeFileSync(app,source+marker);
const ignore=path.join(root,'.gitignore');const extra='\n# Local forecasting datasets and model artifacts\nml/data/\nml/outputs/\nml/forecast/__pycache__/\n.venv-forecast/\n';
const prior=existsSync(ignore)?readFileSync(ignore,'utf8'):'';if(!prior.includes('.venv-forecast/'))writeFileSync(ignore,prior+extra);
console.log('Forecast panel installed. Restart AgriLink. Open http://localhost:5173/forecast/index.html or Add crop. Real forecasts appear after training on your historical CSV.');
