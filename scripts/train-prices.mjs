// Local convenience wrapper for the existing evaluated Random Forest pipeline.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const args=process.argv.slice(2), options={};
for(let i=0;i<args.length;i+=2){if(!['--csv','--unit','--source','--note'].includes(args[i])||!args[i+1])throw Error('Expected --csv FILE --unit quintal|kg --source HTTPS_URL [--note TEXT]');options[args[i].slice(2)]=args[i+1]}
if(!options.csv||!['quintal','kg'].includes(options.unit)||!options.source){console.log('Usage: node scripts/train-prices.mjs --csv ml/data/mandi_history.csv --unit quintal --source https://agmarknet.gov.in/ --note "Actual download date and source details"');console.log('Supply real historical observations for the three crops in ml/forecast/config.json. A current-day snapshot is insufficient.');process.exit(1)}
const csv=path.resolve(root,options.csv);
if(!fs.existsSync(csv))throw Error('Historical CSV not found: '+csv+'. No model has been trained.');
if(new URL(options.source).protocol!=='https:')throw Error('Use the actual HTTPS source URL for your dataset.');
function run(command,argv){const result=spawnSync(command,argv,{cwd:root,stdio:'inherit',shell:false});if(result.error)throw result.error;if(result.status!==0)throw Error('Command failed; see its error above. Existing forecasts are retained.')}
const python=path.join(root,'.venv-forecast',process.platform==='win32'?'Scripts/python.exe':'bin/python');
if(!fs.existsSync(python)){
 const candidates=process.platform==='win32'?[['py',['-3.13']],['python',[]]]:[['python3',[]],['python',[]]];
 const found=candidates.find(([command,prefix])=>spawnSync(command,[...prefix,'-c','import sys;sys.exit(0 if sys.version_info >= (3,11) else 1)'],{stdio:'ignore',shell:false}).status===0);
 if(!found)throw Error('Python 3.11 or newer was not found. Install Python, reopen the terminal and retry.');
 run(found[0],[...found[1],'-m','venv',path.join(root,'.venv-forecast')]);
}
run(python,['-m','pip','install','-r',path.join(root,'ml','forecast','requirements.txt')]);
run(python,[path.join(root,'ml','forecast','train.py'),'--csv',csv,'--price-unit',options.unit,'--source-url',options.source,'--source-note',options.note||'User supplied historical CSV; consult the original source.','--publish']);
console.log('Training finished. Open the evaluation report shown above, then click Refresh price data in AgriLink.');
