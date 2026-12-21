const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{DatabaseSync}=require('node:sqlite'),ts=require('typescript');
const db=new DatabaseSync(':memory:');db.exec(fs.readFileSync('drizzle/0000_cooing_hellfire_club.sql','utf8'));db.exec(fs.readFileSync('drizzle/0001_dusty_agent_zero.sql','utf8'));db.exec(fs.readFileSync('drizzle/0002_nice_true_believers.sql','utf8'));db.exec(fs.readFileSync('drizzle/0003_voice_orders.sql','utf8'));let identity=null;const files=new Map;
class Stmt{constructor(sql){this.sql=sql;this.args=[]}bind(...a){this.args=a;return this}async first(){return db.prepare(this.sql).get(...this.args)||null}async all(){return {results:db.prepare(this.sql).all(...this.args)}}async run(){const r=db.prepare(this.sql).run(...this.args);return {success:true,meta:{changes:Number(r.changes)}}}}
const d1={prepare:s=>new Stmt(s),async batch(stmts){db.exec('BEGIN');try{let r=[];for(const s of stmts)r.push(await s.run());db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}};
const r2={async put(k,bytes,opts){files.set(k,{bytes,...opts})},async head(k){return files.get(k)||null},async get(k){const f=files.get(k);return f?{body:f.bytes,...f}:null}};
let clock=Date.parse('2026-09-27T05:00:00Z'),providerCalls=0,failProvider=false;
class Clock extends Date {constructor(...args){super(...(args.length?args:[clock]))}static now(){return clock}}
const voiceEnv={VOICE_ENABLED:'true',TWILIO_ACCOUNT_SID:'AC'+'a'.repeat(32),TWILIO_AUTH_TOKEN:'private-test-token',TWILIO_FROM_NUMBER:'+12025550123',VOICE_PUBLIC_ORIGIN:'https://voice.agrilink.test',VOICE_RUNNER_SECRET:'test-scheduler-secret-'.repeat(3)};
const voice={};const voiceCode=ts.transpileModule(fs.readFileSync('app/voice.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
vm.runInNewContext(voiceCode,{exports:voice,require:p=>p==='cloudflare:workers'?{env:voiceEnv}:{database:()=>d1},Response,Request,URL,URLSearchParams,crypto,Uint8Array,TextEncoder,Date:Clock,Set,AbortSignal,fetch:async()=>{providerCalls++;if(failProvider)throw Error("timeout");return Response.json({sid:"CA"+String(providerCalls).padStart(32,"0")})},btoa});
const moduleExports={};const compiled=ts.transpileModule(fs.readFileSync('app/api/[...path]/route.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
vm.runInNewContext(compiled,{exports:moduleExports,require:p=>p.endsWith('/voice')?voice:p.includes('auth-provider')?{appUser:async()=>identity?{...identity}:null,isAdmin:u=>u?.userId==='admin-1',configured:()=>false,cookie:()=>'',adminState:async()=>({eligible:false,setup:false})}:p.includes('chatgpt-auth')?{getChatGPTUser:async()=>identity?{...identity}:null,chatGPTSignInPath:p=>'/signin-with-chatgpt?return_to='+encodeURIComponent(p),chatGPTSignOutPath:()=>'/signout-with-chatgpt'}:{database:()=>d1,bucket:()=>r2},Response,Request,URL,crypto,Uint8Array,TextDecoder,console:{error(){}},Set,Date:Clock});
const users={admin:{userId:'admin-1',email:'admin@example.test',displayName:'Admin'},farmer:{userId:'farmer-1',email:'farmer@example.test',displayName:'Farmer One'},buyer:{userId:'buyer-1',email:'buyer@example.test',displayName:'Buyer One'},other:{userId:'other-1',email:'other@example.test',displayName:'Other'}};
async function call(who,path,data,extra={}){identity=users[who]||null;const req=new Request('https://agrilink.test/api/'+path,{method:data?'POST':'GET',...(data?{headers:{'Content-Type':'application/json',Origin:'https://agrilink.test',...extra},body:JSON.stringify(data)}:{})});const res=await moduleExports[data?'POST':'GET'](req);return {status:res.status,body:await res.json()}}

const {createHmac}=require('node:crypto');
async function tick(){return voice.runVoice(new Request('http://localhost:5173/voice/run',{method:'POST',headers:{Authorization:'Bearer '+voiceEnv.VOICE_RUNNER_SECRET}}))}
async function webhook(a,path,digit,round=0,extra={}){
 const suffix='/voice/'+path+'?attempt='+a.id+(path==='answer'?'&round='+round:'');
 const p=new URLSearchParams({AccountSid:voiceEnv.TWILIO_ACCOUNT_SID,CallSid:a.sid||'CA'+'9'.repeat(32),To:a.phone,From:voiceEnv.TWILIO_FROM_NUMBER,...(digit===undefined?{}:{Digits:digit}),...extra});
 let payload=voiceEnv.VOICE_PUBLIC_ORIGIN+suffix;for(const k of [...p.keys()].sort())payload+=k+p.get(k);
 const signature=createHmac('sha1',voiceEnv.TWILIO_AUTH_TOKEN).update(payload).digest('base64');
 return voice.voiceWebhook(new Request('http://localhost:5173'+suffix,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded','X-Twilio-Signature':signature},body:p}));
}
const newest=()=>db.prepare('SELECT * FROM voice_attempts ORDER BY created_at DESC,rowid DESC LIMIT 1').get();
(async()=>{
 for(const [id,role] of [['farmer-1','farmer'],['buyer-1','customer'],['other-1','customer']])db.prepare('INSERT INTO profiles VALUES(?,?,?,?,?,?)').run(id,role,id,'9000000000','Guntur',clock);
 db.prepare("INSERT INTO farmer_checks(user_id,document_key,status,note,updated_at) VALUES('farmer-1','docs/proof.pdf','approved','',?)").run(clock);
 db.prepare("INSERT INTO crops(id,owner_id,name,category,farmer_name,location,price,stock,active,created_at) VALUES('tomatoes','farmer-1','Tomatoes','Vegetables','Farmer','Guntur',3000,100,1,?)").run(clock);
 db.prepare("INSERT INTO crop_checks(crop_id,status,note,updated_at) VALUES('tomatoes','approved','',?)").run(clock);
 db.prepare("INSERT INTO approved_fpos VALUES('fpo-a','FPO A','R1','Guntur','https://proof.test',1,'admin-1',?)").run(clock);
 db.prepare("INSERT INTO approved_fpos VALUES('fpo-b','FPO B','R2','Guntur','https://proof.test',1,'admin-1',?)").run(clock);
 assert.equal((await call('buyer','voice-preferences',{phone:'+919876543210',language:'te',consent:true})).status,403);
 assert.equal((await call('farmer','voice-preferences',{phone:'9876543210',language:'te',consent:true})).status,400);
 const prefs={phone:'+919876543210',language:'te',consent:true,fpoId:'fpo-a'};
 assert.equal((await call('farmer','voice-preferences',prefs)).status,200);
 assert.equal((await call('farmer','voice-verify',{userId:'farmer-1',note:'Verified ownership by call',verified:true})).status,403);
 assert.equal((await call('admin','voice-verify',{userId:'farmer-1',note:'Verified ownership by call',verified:true})).status,200);
 assert.equal((await call('admin','voice-representative',{userId:'other-1',fpoId:'fpo-b'})).status,200);
 assert.equal((await call('other','voice-console')).body.jobs.length,0);
 const order=async n=>call('buyer','checkout',{checkoutId:'voice-checkout-'+n,slot:'morning',items:[{id:'tomatoes',qty:2,price:3000}]});
 const o=await order(1),id=o.body.ids[0];assert.equal(o.status,201);
 await order(1);assert.equal(db.prepare('SELECT count(*) n FROM voice_jobs').get().n,1);
 assert.equal((await call('other','voice-assist',{id,status:'Accepted',confirmed:true,note:'Spoke to farmer on phone'})).status,403);
 assert.equal((await voice.runVoice(new Request('https://voice.agrilink.test/voice/run',{method:'POST'}))).status,403);
 await Promise.all([tick(),tick()]);assert.equal(providerCalls,1,'concurrent schedulers send once');
 let a=newest();
 assert.equal((await voice.voiceWebhook(new Request('https://voice.agrilink.test/voice/answer?attempt='+a.id,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'Digits=1'}))).status,403);
 assert.equal((await webhook(a,'answer','1',0,{To:'+919999999999'})).status,403);
 const prompt=await (await webhook(a,'prompt')).text();assert.ok(prompt.includes('Google.te-IN-Standard-C'));assert.ok(prompt.includes('Tomatoes'));assert.ok(prompt.includes('numDigits="1"'));
 await webhook(a,'answer','3');assert.equal(db.prepare('SELECT status FROM orders WHERE id=?').get(id).status,'Placed');
 await webhook(a,'answer','1');assert.equal(db.prepare('SELECT status FROM orders WHERE id=?').get(id).status,'Accepted');
 await webhook(a,'answer','2');await webhook(a,'status',undefined,0,{CallStatus:'completed'});
 assert.equal(db.prepare('SELECT status FROM orders WHERE id=?').get(id).status,'Accepted','replay cannot reject accepted order');
 assert.equal(db.prepare('SELECT count(*) n FROM order_events WHERE order_id=?').get(id).n,1);
 assert.equal(db.prepare("SELECT count(*) n FROM voice_jobs WHERE kind='ready'").get().n,1);
 clock+=61*60000;await tick();a=newest();await webhook(a,'answer','2');
 assert.equal(db.prepare('SELECT status FROM orders WHERE id=?').get(id).status,'Accepted','more time does not mark ready');
 clock+=31*60000;await tick();a=newest();await webhook(a,'answer','1');
 assert.equal(db.prepare('SELECT status FROM orders WHERE id=?').get(id).status,'Ready');
 assert.equal((await call('farmer','order-status',{id,status:'Delivered'})).status,403);
 assert.equal((await call('buyer','order-status',{id,status:'Delivered'})).status,409);
 await call('buyer','voice-pickup',{id,collector:'Buyer pickup'});await call('buyer','order-status',{id,status:'Delivered'});
 assert.equal(db.prepare('SELECT status FROM orders WHERE id=?').get(id).status,'Delivered');
 const o2=await order(2),id2=o2.body.ids[0];
 for(let i=0;i<3;i++){await tick();a=newest();await webhook(a,'status',undefined,0,{CallStatus:'no-answer'});clock+=6*60000}
 assert.equal(db.prepare("SELECT state FROM voice_jobs WHERE order_id=? AND kind='accept'").get(id2).state,'followup');
 assert.equal(db.prepare('SELECT status FROM orders WHERE id=?').get(id2).status,'Placed');
 assert.equal((await call('other','voice-console')).body.jobs.length,0,'different FPO cannot see farmer orders');
 await call('admin','voice-representative',{userId:'other-1',fpoId:'fpo-a'});
 assert.equal((await call('other','voice-console')).body.jobs.length,1);
 assert.equal((await call('other','voice-assist',{id:id2,status:'Rejected',confirmed:true,note:'Farmer refused by telephone'})).status,200);
 const stock=db.prepare("SELECT stock FROM crops WHERE id='tomatoes'").get().stock;
 assert.equal((await call('other','voice-assist',{id:id2,status:'Rejected',confirmed:true,note:'Duplicate request by telephone'})).status,409);
 assert.equal(db.prepare("SELECT stock FROM crops WHERE id='tomatoes'").get().stock,stock,'restore once');
 const o3=await order(3);await tick();a=newest();
 await call('farmer','voice-preferences',{...prefs,consent:false});await webhook(a,'answer','1');
 assert.equal(db.prepare('SELECT status FROM orders WHERE id=?').get(o3.body.ids[0]).status,'Placed','opt-out invalidates active call');
 await call('farmer','voice-preferences',{...prefs,phone:'+919876543211'});
 assert.equal((await call('farmer','voice-preferences')).body.preferences.verified,0,'phone changes require reverification');
 await call('admin','voice-verify',{userId:'farmer-1',note:'Verified the updated phone',verified:true});
 await order(4);const before=providerCalls;clock=Date.parse('2026-09-27T17:00:00Z');await tick();assert.equal(providerCalls,before,'quiet hours');
 clock=Date.parse('2026-09-28T05:00:00Z');failProvider=true;await tick();const after=providerCalls;await tick();assert.equal(providerCalls,after,'ambiguous failures not retried');
 assert.ok(db.prepare("SELECT count(*) n FROM voice_jobs WHERE last_error='provider_error_check_console'").get().n>0);
 console.log('PASS: signed webhooks, role isolation, consent, phone verification, atomic dispatch, keypad decisions, replay protection, readiness retries, three-call escalation, pickup/receipt, stock restoration, quiet hours and provider failure handling.');
})().catch(e=>{console.error(e);process.exitCode=1});
