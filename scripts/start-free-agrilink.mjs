import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));process.chdir(root);
if(!existsSync('.dev.vars'))throw Error('Run pnpm setup:local, enter your configuration in .dev.vars, then run node scripts/setup-free-ocr.mjs.');
process.loadEnvFile('.dev.vars');
if(!process.env.LOCAL_OCR_TOKEN||process.env.LOCAL_OCR_TOKEN.length<32)throw Error('First run: node scripts/setup-free-ocr.mjs');
const children=[];let stopping=false;
function stop(code=0){if(stopping)return;stopping=true;for(const p of children)p.kill();process.exitCode=code;}
function launch(args){const p=spawn(process.execPath,args,{cwd:root,stdio:'inherit',windowsHide:true});children.push(p);p.on('error',()=>stop(1));p.on('exit',code=>{if(!stopping)stop(code||0)});return p;}
async function health(){try{const r=await fetch('http://127.0.0.1:8788/health',{headers:{Authorization:'Bearer '+process.env.LOCAL_OCR_TOKEN},signal:AbortSignal.timeout(1000)});return r.ok&&(await r.json()).ready===true;}catch{return false;}}
process.on('SIGINT',()=>stop());process.on('SIGTERM',()=>stop());
let ready=await health();
if(!ready){
 launch(['scripts/local-ocr/server.mjs']);
 const deadline=Date.now()+15000;
 while(!ready&&!stopping&&Date.now()<deadline){await new Promise(r=>setTimeout(r,250));ready=await health();}
}
if(!ready){console.error('OCR did not become ready. Check the reader error above; run node scripts/setup-free-ocr.mjs if dependencies are missing.');stop(1);}
else if(!stopping){
 launch(['node_modules/vite/bin/vite.js','--config','vite.local.config.ts','--host','localhost','--port','5173','--strictPort']);
 console.log('Free reader is ready. Open http://localhost:5173 when Vite is ready. Keep this terminal open.');
}
