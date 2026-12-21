import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const env={...process.env};
for(const line of readFileSync('.dev.vars','utf8').split(/\r?\n/)){
 const m=line.match(/^([A-Z_]+)=(.*)$/);if(m)env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');
}
if(!env.VOICE_RUNNER_SECRET||env.VOICE_RUNNER_SECRET.length<32)throw Error('Set VOICE_RUNNER_SECRET to a random value of at least 32 characters in .dev.vars.');
const origin=env.VOICE_RUNNER_ORIGIN||env.SITE_ORIGIN||'http://localhost:5173';
console.log('AgriLink order call scheduler started. Keep this terminal open.');
let running=false;
async function tick(){if(running)return;running=true;try{
 const r=await fetch(origin+'/voice/run',{method:'POST',headers:{Authorization:'Bearer '+env.VOICE_RUNNER_SECRET},signal:AbortSignal.timeout(240000)});
 const result=await r.json();console.log(new Date().toISOString(),r.ok?JSON.stringify(result):'Scheduler failed: HTTP '+r.status);
}catch{console.error('Scheduler cannot reach AgriLink. Check that the app is running.')}finally{running=false}}
await tick();setInterval(tick,60000);
