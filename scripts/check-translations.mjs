import fs from 'node:fs';
import vm from 'node:vm';
const context={window:{},localStorage:{getItem:()=>null}};vm.createContext(context);
vm.runInContext(fs.readFileSync(new URL('../public/languages.js',import.meta.url),'utf8')+'\nglobalThis.catalog={packs,languageNames};',context);
const {packs,languageNames}=context.catalog;let failures=0;
for(const [code,name] of languageNames){const missing=Object.keys(packs.en).filter(key=>typeof packs[code]?.[key]!=='string'||!packs[code][key].trim());console.log(`${name} (${code}): ${Object.keys(packs.en).length-missing.length}/${Object.keys(packs.en).length} labels`);if(missing.length){console.error('Missing:',missing);failures+=missing.length}}
if(languageNames.length!==23)throw Error('Expected English and 22 Indian languages');
if(failures)process.exitCode=1;else console.log('PASS: all interface keys are present. This checks coverage, not linguistic accuracy.');
