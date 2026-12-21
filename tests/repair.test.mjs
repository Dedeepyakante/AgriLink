import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {DatabaseSync} from 'node:sqlite';
import {extractFields} from '../scripts/local-ocr/extract.mjs';
const root=new URL('../',import.meta.url);
function mod(file,dependencies={}){
 const src=fs.readFileSync(new URL(file,root),'utf8');
 const js=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const m={exports:{}};new Function('require','module','exports',js)(name=>{if(!(name in dependencies))throw Error('Unexpected import '+name);return dependencies[name]},m,m.exports);return m.exports;
}
const rules=mod('app/document-ai-rules.ts');
test('field extraction preserves English, Telugu and Hindi names and plot identifiers',()=>{
 for(const text of ['Land record\nOwner name: Sample Farmer\nSurvey number: 123/4','భూమి రికార్డు\nరైతు పేరు: రామయ్య\nసర్వే నంబర్: 123/4','भूमि अभिलेख\nकिसान का नाम: राम कुमार\nखसरा संख्या: 123/4']){
  const e=rules.parseExtraction(extractFields(text,95));assert.ok(e.owner_names.length||e.cultivator_names.length);assert.ok(e.plot_references.includes('123/4'));
 }
});
test('OCR never certifies authenticity, and blanks remain unreadable',()=>{
 const e=extractFields('Land record\nOwner name: Sample Farmer\nSurvey number: 123/4',95);
 const r=rules.evaluateExtraction(e,{kind:'farmer',name:'Sample Farmer',plot:'123/4',season:'2026',cultivationType:'owner',crop:''},false,'2026-11-15');
 assert.equal(r.status,'consistent');assert.equal(r.authorityVerified,false);assert.equal(r.cultivationVerified,false);assert.equal(extractFields('',0).readability,'unreadable');
});
test('completed OCR statuses render without readOnly scope errors and escape document text',()=>{
 const src=fs.readFileSync(new URL('public/document-ai.js',root),'utf8');
 const end=src.indexOf('  function mount(host)');
 const prefix=src.slice(src.indexOf("  'use strict';"),end);
 const ctx=vm.createContext({window:{},document:{documentElement:{lang:'en'}}});
 vm.runInContext('(function(){'+prefix+'\nglobalThis.renderResult=resultHTML;})();',ctx);
 for(const status of ['consistent','mismatch','incomplete','unreadable','error'])assert.doesNotThrow(()=>ctx.renderResult({status,result:{rawText:'<script>bad</script>'}},false));
 assert.ok(ctx.renderResult({status:'incomplete',result:{rawText:'<script>bad</script>'}},false).includes('&lt;script&gt;'));
 assert.ok(!ctx.renderResult({status:'incomplete'},true).includes('Run the check again'));
});
function dbFixture(){
 const sql=new DatabaseSync(':memory:');for(const f of fs.readdirSync(new URL('drizzle',root)).filter(x=>x.endsWith('.sql')).sort())sql.exec(fs.readFileSync(new URL('drizzle/'+f,root),'utf8'));
 const db={prepare(q){return {bind(...args){return {
 async first(){return sql.prepare(q).get(...args)||null},
 async all(){return {results:sql.prepare(q).all(...args)}},
 async run(){const r=sql.prepare(q).run(...args);return {meta:{changes:r.changes}}}
 };}};}};
 return {sql,db};
}
test('FPO assignment SQL denies unrelated or inactive representatives',async()=>{
 const {sql,db}=dbFixture();
 sql.exec("INSERT INTO approved_fpos VALUES ('f','Sample FPO','REG1','Village','https://example.org',1,'admin',1); INSERT INTO fpo_representatives VALUES ('rep','f',1); INSERT INTO profiles VALUES ('farmer','farmer','Sample Farmer','9999999999','Village',1); INSERT INTO farmer_checks(user_id,document_key,status,note,updated_at,cultivation_type,verification_route,plot,season,fpo_id) VALUES ('farmer','','pending','',1,'owner','field','123/4','2026','f');");
 const c=mod('app/cultivation.ts',{'../db/raw':{database:()=>db}});
 assert.equal(await c.assignedRepresentative('rep','farmer'),true);assert.equal(await c.assignedRepresentative('other','farmer'),false);
 assert.equal((await c.fpoDetails('rep')).farmers.length,1);assert.equal((await c.fpoDetails('other')).farmers.length,0);
 sql.exec("UPDATE approved_fpos SET active=0");assert.equal(await c.assignedRepresentative('rep','farmer'),false);sql.close();
});
test('password login creates session after real provider validation without depending on SMTP',async()=>{
 let calls=[];const env={};
 const auth={verifyCaptcha:async(req,token)=>{assert.equal(token,'fixture-token')},configured:()=>true,provider:async(path,data)=>{calls.push(path);return {user:{id:'sample',email_confirmed_at:'2026-01-01'},access_token:'fixture'}},issueSession:async()=>Response.json({ok:true}),settings:()=>({origin:'http://localhost:5173'}),cookie:()=>''};
 const route=mod('app/auth/[...path]/route.ts',{'cloudflare:workers':{env},'../../auth-provider':auth,'../../../db/raw':{database:()=>({})}});
 const req=()=>new Request('http://localhost:5173/auth/login',{method:'POST',headers:{origin:'http://localhost:5173'},body:JSON.stringify({email:'test@example.org',password:'existing8',captchaToken:'fixture-token'})});
 assert.equal((await route.POST(req())).status,200);assert.deepEqual(calls,['token?grant_type=password']);
 auth.provider=async()=>{throw Error('invalidCredentials')};assert.equal((await (await route.POST(req())).json()).error,'invalidCredentials');
 auth.verifyCaptcha=async()=>{throw Error('captchaRequired')};assert.equal((await (await route.POST(req())).json()).error,'captchaRequired');
});
test('local cookies work on HTTP while deployed cookies remain secure; real CAPTCHA fails closed',async()=>{
 const env={SITE_ORIGIN:'http://localhost:5173',TURNSTILE_SITE_KEY:'real',TURNSTILE_SECRET_KEY:'real'};
 const a=mod('app/auth-provider.ts',{'cloudflare:workers':{env},'../db/raw':{}});
 let r=new Response();a.setCookie(r,'ag_access','fixture');assert.ok(!r.headers.get('set-cookie').includes('Secure'));
 env.SITE_ORIGIN='https://example.org';r=new Response();a.setCookie(r,'ag_access','fixture');assert.ok(r.headers.get('set-cookie').includes('Secure'));
 const original=global.fetch;try{global.fetch=async()=>Response.json({success:true,hostname:'',action:''});await assert.rejects(()=>a.verifyCaptcha(new Request('https://example.org'),'fixture'),/captchaRequired/);}finally{global.fetch=original;}
});
test('OCR persists fresh results, caches ordinary requests and rate-limits forced retries',async()=>{
 const {sql,db}=dbFixture();
 sql.exec("INSERT INTO profiles VALUES ('farmer','farmer','Sample Farmer','9999999999','Village',1); INSERT INTO farmer_checks(user_id,document_key,status,note,updated_at,cultivation_type,verification_route,plot,season) VALUES ('farmer','docs/sample.pdf','pending','',1,'owner','document','123/4','2026');");
 const bytes=new TextEncoder().encode('%PDF-1.7 synthetic fixture');let calls=0;
 const ai=mod('app/document-ai.ts',{'./cultivation':{assignedRepresentative:async()=>false},'cloudflare:workers':{env:{DOCUMENT_AI_ENABLED:'true',LOCAL_OCR_TOKEN:'fixture'}},'./auth-provider':{appUser:async()=>({userId:'farmer'}),isAdmin:()=>false},'../db/raw':{database:()=>db,bucket:()=>({get:async()=>({customMetadata:{owner:'farmer'},size:bytes.length,httpMetadata:{contentType:'application/pdf'},arrayBuffer:async()=>bytes.buffer})})},'./document-ai-rules':rules});
 const request=force=>new Request('http://localhost:5173/api/document-ai',{method:'POST',headers:{origin:'http://localhost:5173','content-type':'application/json'},body:JSON.stringify({kind:'farmer',consent:true,force})});
 const orig=global.fetch;try{
  global.fetch=async()=>{calls++;return Response.json({text:'Fresh reading '+calls,extraction:extractFields('Land record\nOwner name: Sample Farmer\nSurvey number: 123/4',95)})};
  let r=await ai.documentAI(request(false));assert.equal(r.status,200,JSON.stringify(await r.clone().json()));assert.equal((await r.json()).screening.result.rawText,'Fresh reading 1');
  r=await ai.documentAI(request(false));assert.equal((await r.json()).cached,true);assert.equal(calls,1);
  assert.equal((await ai.documentAI(request(true))).status,429);
  sql.exec('UPDATE document_screenings SET updated_at=updated_at-61000');
  r=await ai.documentAI(request(true));assert.equal(r.status,200);assert.equal((await r.json()).screening.result.rawText,'Fresh reading 2');assert.equal(calls,2);
  assert.equal(sql.prepare('SELECT status FROM farmer_checks').get().status,'approved');
  assert.equal(sql.prepare('SELECT reviewer FROM farmer_checks').get().reviewer,'automated-document-check');
 }finally{global.fetch=orig;sql.close()}
});
test('LP and Khata are compared independently and cannot be swapped',()=>{
 const e=extractFields('Land record\nOwner name: Sample Farmer\nLP number: 2544\nKhata number: 834',95);
 rules.parseExtraction(e);
 const claim={kind:'farmer',name:'Sample Farmer',plot:'LP: 2544; Khata: 834',season:'2026',cultivationType:'owner',crop:''};
 assert.equal(rules.evaluateExtraction(e,claim,false,'2026-11-15').status,'consistent');
 claim.plot='LP: 834; Khata: 2544';assert.equal(rules.evaluateExtraction(e,claim,false,'2026-11-15').status,'mismatch');
});
test('duplicate upload is advisory when all document fields match',()=>{
 const e=extractFields('Land record\nOwner name: Sample Farmer\nLP number: 2544\nKhata number: 834',95);
 const claim={kind:'farmer',name:'Sample Farmer',plot:'LP: 2544; Khata: 834',season:'2026',cultivationType:'owner',crop:''};
 const result=rules.evaluateExtraction(e,claim,true,'2026-11-15');
 assert.equal(result.status,'consistent');assert.ok(result.messages.some(m=>m.includes('another account')));assert.equal(result.authorityVerified,false);
 claim.plot='LP: 2544; Khata: 999';assert.equal(rules.evaluateExtraction(e,claim,true,'2026-11-15').status,'mismatch');
});
test('automated approval respects rejection, changed evidence, and failed matches',async()=>{
 const {sql,db}=dbFixture();
 sql.exec("INSERT INTO profiles VALUES ('farmer','farmer','Sample Farmer','9999999999','Village',1); INSERT INTO farmer_checks(user_id,document_key,status,note,updated_at,cultivation_type,verification_route,plot,season) VALUES ('farmer','docs/sample.pdf','pending','',1,'owner','document','123/4','2026'); INSERT INTO document_screenings(id,user_id,kind,target_id,document_key,document_hash,claim_hash,status,model,prompt_version,consent_at,created_at,updated_at,result_json) VALUES ('r','farmer','farmer','farmer','docs/sample.pdf','h','claim','consistent','local','v',1,1,1,'{}');");
 const ai=mod('app/document-ai.ts',{'./cultivation':{},'cloudflare:workers':{env:{}},'./auth-provider':{},'../db/raw':{database:()=>db},'./document-ai-rules':rules});
 const row={...sql.prepare('SELECT * FROM farmer_checks').get(),name:'Sample Farmer',location:'Village'};
 const record=sql.prepare('SELECT * FROM document_screenings').get();
 assert.equal(await ai.approveMatchedFarmer('farmer',row,{...record,status:'mismatch'}),false);
 sql.exec("UPDATE farmer_checks SET status='rejected'");assert.equal(await ai.approveMatchedFarmer('farmer',row,record),false);
 sql.exec("UPDATE farmer_checks SET status='pending',document_key='docs/new.pdf'");assert.equal(await ai.approveMatchedFarmer('farmer',row,record),false);
 sql.exec("UPDATE farmer_checks SET document_key='docs/sample.pdf'");assert.equal(await ai.approveMatchedFarmer('farmer',row,record),true);
 assert.equal(await ai.approveMatchedFarmer('crop',row,record),false);
 sql.exec("UPDATE farmer_checks SET status='pending',reviewer=NULL,cultivation_type='tenant',updated_at=1");
 const tenant={...row,cultivation_type:'tenant'};
 const expired={...record,result_json:JSON.stringify({extracted:{lease_start:'2020-01-01',lease_end:'2020-12-31'}})};
 assert.equal(await ai.approveMatchedFarmer('farmer',tenant,expired),false);
 const current={...record,result_json:JSON.stringify({extracted:{lease_start:'2026-01-01',lease_end:'2099-12-31'}})};
 assert.equal(await ai.approveMatchedFarmer('farmer',tenant,current),true);
 sql.close();
});
