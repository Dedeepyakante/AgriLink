import {spawnSync} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const backup='update-backups/market-'+Date.now();
mkdirSync(backup,{recursive:true});
function run(args){const r=spawnSync(process.execPath,['node_modules/wrangler/bin/wrangler.js','d1',...args,'--config','wrangler.local.json','--local',...(args[0]==='execute'?['--persist-to','.wrangler/state']:[])],{stdio:'inherit'});if(r.error)throw r.error;if(r.status!==0)throw Error('Database operation failed; stop and inspect the output.');}
run(['export','DB','--output',backup+'/database.sql']);
run(['execute','DB','--file','scripts/market-cleanup.sql']);
console.log('FPO directory updated. Target listing deleted if it had no orders, otherwise made inactive. Database backup: '+backup+'/database.sql');
