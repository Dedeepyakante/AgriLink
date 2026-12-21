import { existsSync,readFileSync,writeFileSync,copyFileSync } from 'node:fs';
import { randomBytes,createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));process.chdir(root);
if(!existsSync('.dev.vars'))throw Error('Run pnpm --dir . setup:local first, then run this setup again.');
console.log('Installing the free local document reader. This one-time step needs internet.');
const result=spawnSync(process.platform==='win32'?'npm.cmd':'npm',['ci','--prefix','scripts/local-ocr','--no-audit','--no-fund'],{cwd:root,stdio:'inherit',shell:process.platform==='win32'});
if(result.error||result.status)throw Error('OCR installation did not finish. Check your internet connection, then run this command again.');
for(const {language,sha256} of JSON.parse(readFileSync('scripts/local-ocr/models.json','utf8'))){
 const data=readFileSync('scripts/local-ocr/models/'+language+'.traineddata');
 if(createHash('sha256').update(data).digest('hex')!==sha256)throw Error('Language model is incomplete. Extract and install the full ZIP again.');
}
let text=readFileSync('.dev.vars','utf8');
if(!existsSync('.dev.vars.before-free-ocr'))copyFileSync('.dev.vars','.dev.vars.before-free-ocr');
function set(key,value){const re=new RegExp('^'+key+'=.*$','gm');text=re.test(text)?text.replace(re,()=>key+'='+value):text.replace(/\s*$/,'')+'\n'+key+'='+value+'\n';}
const previous=text.match(/^LOCAL_OCR_TOKEN=([a-f0-9]{64})\s*$/m)?.[1];
set('LOCAL_OCR_TOKEN',previous||randomBytes(32).toString('hex'));set('DOCUMENT_AI_ENABLED','true');set('DOCUMENT_AI_PROVIDER','local');
writeFileSync('.dev.vars',text,{mode:0o600});
console.log('Free mode configured. No OpenAI calls or API credits are used by this document reader.');
console.log('Restart the website. In a second terminal, run: node scripts/local-ocr/server.mjs');
