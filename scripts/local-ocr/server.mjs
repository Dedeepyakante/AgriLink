import http from 'node:http';
import { spawn } from 'node:child_process';
import { timingSafeEqual } from 'node:crypto';
import { readFileSync,existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url));
process.loadEnvFile(root+'.dev.vars');
const token=process.env.LOCAL_OCR_TOKEN;
if(!token||token.length<32)throw Error('Run node scripts/setup-free-ocr.mjs first.');
if(!existsSync(new URL('node_modules/tesseract.js',import.meta.url)))throw Error('OCR dependencies missing. Run node scripts/setup-free-ocr.mjs.');
for(const lang of ['eng','tel','hin'])if(!existsSync(new URL('models/'+lang+'.traineddata',import.meta.url)))throw Error('OCR language model missing. Reinstall the free update.');
let busy=false;let active;
const reply=(res,code,body)=>{if(!res.destroyed)res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(body));};
const server=http.createServer(async(req,res)=>{
 const expected=Buffer.from('Bearer '+token),given=Buffer.from(req.headers.authorization||'');
 if(req.headers.origin||given.length!==expected.length||!timingSafeEqual(given,expected)){reply(res,403,{error:'forbidden'});return;}
 if(req.url==='/health'&&req.method==='GET'){reply(res,200,{ready:true,busy,engine:'local-ocr'});return;}
 if(req.url!=='/read'||req.method!=='POST'){reply(res,404,{error:'not_found'});return;}
 if(!req.headers['content-type']?.includes('application/json')){reply(res,415,{error:'invalid_request'});return;}
 if(busy){reply(res,429,{error:'local_ocr_busy'});return;}
 busy=true;
 try{
  let size=0;const chunks=[];
  for await(const c of req){size+=c.length;if(size>7200000){reply(res,413,{error:'document_too_large'});req.destroy();return;}chunks.push(c);}
  const body=Buffer.concat(chunks),input=JSON.parse(body);
  if(typeof input.file!=='string'||!['image/png','image/jpeg','application/pdf'].includes(input.mime)){reply(res,400,{error:'invalid_file'});return;}
  await new Promise(resolve=>{
   const child=spawn(process.execPath,['--max-old-space-size=512',fileURLToPath(new URL('engine.mjs',import.meta.url))],{stdio:['pipe','pipe','pipe'],windowsHide:true,env:Object.fromEntries(['PATH','Path','SystemRoot','WINDIR','TEMP','TMP','HOME','LANG','FONTCONFIG_PATH'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]))});active=child;
   let out='',finished=false;const end=(status,value)=>{if(finished)return;finished=true;clearTimeout(timer);active=null;reply(res,status,value);resolve();};
   const timer=setTimeout(()=>{child.kill();end(504,{error:'local_ocr_timeout'});},70000);
   child.stdout.on('data',data=>{out+=data.toString();if(out.length>150000){child.kill();end(502,{error:'local_ocr_unreadable'});}});
   // No raw OCR text, document contents or credentials are logged.
   child.stderr.resume();child.stdin.on('error',()=>{});
   child.on('error',()=>end(503,{error:'local_ocr_unavailable'}));
   child.on('close',()=>{try{const value=JSON.parse(out);end(value.extraction?200:422,value);}catch{end(422,{error:'local_ocr_unreadable'});}});
   child.stdin.end(body);
  });
 }catch{reply(res,400,{error:'invalid_file'});}finally{busy=false;}
});
server.requestTimeout=80000;server.headersTimeout=10000;
server.listen(8788,'127.0.0.1',()=>console.log('Free document reader ready on this laptop (port 8788). Keep this terminal open.'));
server.on('error',e=>{console.error(e.code==='EADDRINUSE'?'Port 8788 is already in use. Check whether the reader is already running.':'The local document reader could not start.');process.exitCode=1;});
process.on('SIGINT',()=>{active?.kill();server.close();process.exit(0);});
