const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{DatabaseSync}=require('node:sqlite'),ts=require('typescript');
const db=new DatabaseSync(':memory:');db.exec(fs.readFileSync('drizzle/0000_cooing_hellfire_club.sql','utf8'));db.exec(fs.readFileSync('drizzle/0001_dusty_agent_zero.sql','utf8'));db.exec(fs.readFileSync('drizzle/0002_nice_true_believers.sql','utf8'));let identity=null;const files=new Map;
class Stmt{constructor(sql){this.sql=sql;this.args=[]}bind(...a){this.args=a;return this}async first(){return db.prepare(this.sql).get(...this.args)||null}async all(){return {results:db.prepare(this.sql).all(...this.args)}}async run(){const r=db.prepare(this.sql).run(...this.args);return {success:true,meta:{changes:Number(r.changes)}}}}
const d1={prepare:s=>new Stmt(s),async batch(stmts){db.exec('BEGIN');try{let r=[];for(const s of stmts)r.push(await s.run());db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}};
const r2={async put(k,bytes,opts){files.set(k,{bytes,...opts})},async head(k){return files.get(k)||null},async get(k){const f=files.get(k);return f?{body:f.bytes,...f}:null}};

const env={SUPABASE_URL:'https://example.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',ADMIN_EMAILS:'admin@example.test',TURNSTILE_SITE_KEY:'test-site',TURNSTILE_SECRET_KEY:'test-secret'};
let calls=[],verifyEmail='person@example.test',issued=0;
const fetchMock=async(url,opts)=>{if(url.includes('turnstile')){const d=JSON.parse(opts.body);return Response.json({success:d.response==='pass',hostname:'agrilink.test',action:'agrilink_auth'})}const path=url.split('/auth/v1/')[1],d=JSON.parse(opts.body||'{}');calls.push({path,data:d});if(path.startsWith('token?grant_type=password'))return Response.json({user:{id:'user-1'}});if(path==='otp'||path==='recover')return Response.json({});if(path==='verify'){if(d.token!=='123456')return Response.json({error:'invalid'},{status:400});issued++;return Response.json({access_token:'jwt-'+issued,refresh_token:'refresh-'+issued,expires_in:3600,user:{id:'user-1',email:verifyEmail,email_confirmed_at:'2026-01-01'}})}if(path==='user')return Response.json({id:'user-1',email:verifyEmail,email_confirmed_at:'2026-01-01'});if(path==='logout')return Response.json({});return Response.json({error:'invalid'},{status:400})};
function moduleLoad(file,deps){const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,require:p=>deps(p),Error,Response,Request,URL,crypto,Uint8Array,TextEncoder,AbortSignal,fetch:fetchMock,Date,console,btoa});return exports}
const auth=moduleLoad('app/auth-provider.ts',p=>p==='cloudflare:workers'?{env}:p.includes('chatgpt-auth')?{getChatGPTUser:async()=>identity}:{database:()=>d1});
const routes=moduleLoad('app/auth/[...path]/route.ts',p=>p.includes('auth-provider')?auth:p.includes('chatgpt-auth')?{getChatGPTUser:async()=>identity,chatGPTSignInPath:p=>'/signin-with-chatgpt?return_to='+encodeURIComponent(p),chatGPTSignOutPath:()=>'/signout-with-chatgpt'}:{database:()=>d1});
let jar={};function cookieHeader(){return Object.entries(jar).map(([k,v])=>k+'='+v).join('; ')}
async function request(path,data={},origin='https://agrilink.test'){const res=await routes.POST(new Request('https://agrilink.test/auth/'+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:cookieHeader()},body:JSON.stringify({captchaToken:'pass',...data})}));for(const h of res.headers.getSetCookie()){const [name,v]=h.split(';')[0].split('=');jar[name]=v}return {status:res.status,body:await res.json()}}
(async()=>{
assert.equal((await request('login',{email:'person@example.test',password:'longpassword'},'https://evil.test')).status,403);
assert.equal((await request('login',{email:'person@example.test',password:'short'})).body.error,'passwordRule');
assert.equal((await request('login',{email:'person@example.test',password:'longpassword'})).body.codeRequired,true);
assert.equal(db.prepare('SELECT count(*) n FROM auth_sessions').get().n,0);
assert.equal((await request('otp',{email:'person@example.test'})).status,429);
assert.equal((await request('verify',{code:'000000'})).status,400);
assert.equal((await request('verify',{code:'123456'})).status,200);
assert.equal((await auth.appUser(new Request('https://agrilink.test/api/session',{headers:{Cookie:cookieHeader()}}))).userId,'sb:user-1');
assert.equal(await auth.appUser(new Request('https://agrilink.test/api/session',{headers:{Authorization:'Bearer arbitrary-token'}})),null);
assert.equal((await request('verify',{code:'123456'})).status,400);
assert.equal((await request('reset-password',{password:'newlongpassword'})).status,401);
await request('logout');assert.equal(db.prepare('SELECT count(*) n FROM auth_sessions').get().n,0);
assert.equal((await request('recover',{email:'person@example.test'})).body.codeRequired,true);
assert.equal((await request('verify',{code:'123456'})).body.recovery,true);
assert.equal(await auth.appUser(new Request('https://agrilink.test/api/session',{headers:{Cookie:cookieHeader()}})),null);
assert.equal((await request('reset-password',{password:'newlongpassword'})).status,200);
assert.equal((await auth.appUser(new Request('https://agrilink.test/api/session',{headers:{Cookie:cookieHeader()}}))).userId,'sb:user-1');
assert.equal(auth.isAdmin({email:'attacker@example.test',user_metadata:{role:'admin'}}),false);
assert.equal(auth.isAdmin({email:'admin@example.test'}),false);assert.equal(auth.isAdmin({email:'admin@example.test',source:'admin'}),true);

await request('logout');jar={};
const req=()=>new Request('https://agrilink.test/api/session',{headers:{Cookie:cookieHeader()}});
assert.equal(await auth.appUser(req()),null);
const api=moduleLoad('app/api/[...path]/route.ts',p=>p.includes('auth-provider')?auth:{database:()=>d1,bucket:()=>r2});
assert.equal((await api.GET(new Request('https://agrilink.test/api/my-crops'))).status,401);
assert.equal((await request('login',{email:'admin@example.test',password:'longpassword',captchaToken:''})).body.error,'captchaRequired');
assert.equal((await request('signup',{email:'admin@example.test',password:'longpassword',captchaToken:'bad'})).body.error,'captchaRequired');
const pass='Only for local test 2026!',creds={email:'admin@example.test',password:pass,confirm:pass};
assert.equal((await request('admin-setup',creds)).status,403,'Unauthenticated admin setup denied');
verifyEmail='admin@example.test';
await request('login',{email:verifyEmail,password:'longpassword'});
assert.equal((await request('verify',{code:'123456'})).status,200);
assert.equal(auth.isAdmin(await auth.appUser(req())),false,'Verified allowlisted identity still needs admin password');
assert.equal((await request('admin-setup',creds,'https://evil.test')).status,403);
assert.equal((await request('admin-setup',creds)).status,200);
assert.equal((await request('admin-setup',creds)).status,403);
assert.equal((await auth.adminState(req())).setup,false);
assert.equal((await request('admin-login',{...creds,password:'Wrong long password!'})).status,401);
assert.equal((await request('admin-login',creds)).status,200);
assert.equal(auth.isAdmin(await auth.appUser(req())),true);
const siteToken=jar.ag_site;
await request('logout');jar.ag_site=siteToken;
assert.equal(await auth.appUser(req()),null,'Old admin cookie cannot authenticate without provider identity');
assert.equal((await routes.GET(new Request('https://agrilink.test/auth/chatgpt?role=farmer'))).status,404);
assert.equal((await routes.GET(new Request('https://agrilink.test/auth/native-complete'))).status,404);
assert.equal((await routes.GET(new Request('https://agrilink.test/auth/google'))).status,404,'GET cannot bypass CAPTCHA');
assert.equal((await request('google-start',{role:'farmer',captchaToken:'bad'})).body.error,'captchaRequired');
const google=await request('google-start',{role:'farmer'});assert.equal(google.status,200);assert.equal(new URL(google.body.url).searchParams.get('provider'),'google');assert.equal(jar.ag_oauth_role,'farmer');assert.ok(jar.ag_pkce);
const cancel=await routes.GET(new Request('https://agrilink.test/auth/complete?error=access_denied',{headers:{Cookie:cookieHeader()}}));assert.equal(cancel.headers.get('Location'),'/farmer-login?auth_error=1');
env.TURNSTILE_SECRET_KEY='';assert.equal((await request('google-start',{})).body.error,'captchaUnavailable','Missing CAPTCHA configuration fails closed');
console.log('PASS: provider authentication, OTP single use, recovery isolation, admin two-stage login, CAPTCHA required, Google PKCE role preservation and removal of ChatGPT endpoints. External providers mocked.');
})().catch(e=>{console.error(e);process.exitCode=1});
