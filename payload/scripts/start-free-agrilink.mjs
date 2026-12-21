import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));process.chdir(root);process.loadEnvFile('.dev.vars');
if(!process.env.LOCAL_OCR_TOKEN)throw Error('First run: node scripts/setup-free-ocr.mjs');
const children=[];let stopping=false;
function stop(code=0){if(stopping)return;stopping=true;for(const p of children)p.kill();process.exitCode=code;}
function launch(args){const p=spawn(process.execPath,args,{cwd:root,stdio:'inherit',windowsHide:true});children.push(p);p.on('error',()=>stop(1));p.on('exit',code=>{if(!stopping)stop(code||0)});return p;}
let ready=false;try{const r=await fetch('http://127.0.0.1:8788/health',{headers:{Authorization:'Bearer '+process.env.LOCAL_OCR_TOKEN},signal:AbortSignal.timeout(2000)});ready=r.ok&&(await r.json()).ready;}catch{}
if(!ready)launch(['scripts/local-ocr/server.mjs']);
launch(['node_modules/vite/bin/vite.js','--config','vite.local.config.ts','--host','127.0.0.1','--port','5173','--strictPort']);
console.log('Starting AgriLink and the free document reader. Open http://localhost:5173 when Vite is ready.');
process.on('SIGINT',()=>stop());process.on('SIGTERM',()=>stop());
