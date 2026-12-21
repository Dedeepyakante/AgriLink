import { existsSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const defaults=readFileSync(existsSync('.dev.vars.independent') ? '.dev.vars.independent' : '.dev.vars.example','utf8');
if(!existsSync('.dev.vars'))writeFileSync('.dev.vars',defaults);
else{
 const original=readFileSync('.dev.vars','utf8');let text=original;
 for(const line of defaults.split(/\r?\n/)){
  if(!/^[A-Z_]+=/.test(line))continue;
  const name=line.slice(0,line.indexOf('='));const re=new RegExp('^'+name+'=(.*)$','m');const found=text.match(re);
  if(!found)text+='\n'+line;
  else if(!found[1].trim()||name==='ADMIN_EMAILS'&&found[1].trim()==='seedy@sites.test')text=text.replace(re,()=>line);
 }
 if(text!==original){if(!existsSync('.dev.vars.before-login-update'))copyFileSync('.dev.vars','.dev.vars.before-login-update');writeFileSync('.dev.vars',text+'\n')}
}
const r=spawnSync(process.execPath,['node_modules/wrangler/bin/wrangler.js','d1','migrations','apply','DB','--config','wrangler.local.json','--local','--persist-to','.wrangler/state'],{stdio:'inherit'});
if(r.error)throw r.error;if(r.status)process.exit(r.status);
console.log('Local database ready. Complete LOGIN_SETUP.md, then run pnpm dev.');
