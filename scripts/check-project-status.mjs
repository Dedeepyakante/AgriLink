import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const read=name=>fs.existsSync(path.join(root,name))?fs.readFileSync(path.join(root,name),'utf8'):'';
console.log('AgriLink project: '+root);
const frontend=read('public/app.js'), client=read('app/client.tsx');
console.log('UI refresh: '+(frontend.includes('AGRILINK_UI_REFRESH_20261011')?'installed':'missing'));
console.log('Required stars: '+(client.includes('/required-fields.js?v=')&&read('public/required-fields.js').includes('agriRefreshRequired')?'connected':'missing'));
let result;try{result=JSON.parse(read('public/forecast/results.json'))}catch{}
console.log('Random Forest: '+(result?.available===true?'results present — check the data date below':'NOT TRAINED — a real historical CSV and training run are still needed'));
for(const s of result?.series||[])console.log('  '+s.commodity+' / '+s.market+' — last report '+s.last_report_date);
const vars=read('.dev.vars');
const value=name=>{const line=vars.split(/\r?\n/).find(l=>l.trim().startsWith(name+'='));return line?line.slice(line.indexOf('=')+1).trim().replace(/^['"]|['"]$/g,''):''};
console.log('Free document reader: '+(value('DOCUMENT_AI_ENABLED')==='true'&&value('DOCUMENT_AI_PROVIDER')==='local'&&value('LOCAL_OCR_TOKEN')?'local configuration present (reader connection not tested)':'run node scripts/setup-free-ocr.mjs'));
console.log('Languages: run node scripts/check-translations.mjs for coverage.');
console.log('Database: run pnpm --dir . setup:local to apply the included migrations.');
console.log('AI text matching does not grant a verified-farmer badge. Issuer or field confirmation is still required.');
