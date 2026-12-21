import { env } from 'cloudflare:workers';
import { database } from '../db/raw';
export type AppUser={userId:string,email:string,displayName:string,source:string};
export const settings=()=>({url:env.SUPABASE_URL?.replace(/\/$/,''),key:env.SUPABASE_PUBLISHABLE_KEY,origin:env.SITE_ORIGIN||'http://localhost:5173'});
export const configured=()=>{const c=settings();return !!(c.url&&/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(c.url)&&c.key)};
export const cookie=(req:Request,name:string)=>{const raw=req.headers.get('cookie')||'';for(const part of raw.split(';')){const i=part.indexOf('=');if(part.slice(0,i).trim()===name)return decodeURIComponent(part.slice(i+1))}return ''};
export const digest=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))).map(b=>b.toString(16).padStart(2,'0')).join('');
export async function provider(path:string,data?:unknown,token?:string,method?:string){if(!configured())throw Error('authConfig');const c=settings(),r=await fetch(c.url+'/auth/v1/'+path,{method:method||(data?'POST':'GET'),headers:{apikey:c.key!,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(data?{body:JSON.stringify(data)}:{}),signal:AbortSignal.timeout(15000)}).catch(()=>{throw Error('emailServiceError')});const body:any=await r.json().catch(()=>({}));if(!r.ok){const codes:Record<string,string>={invalid_credentials:'invalidCredentials',email_not_confirmed:'emailNotConfirmed',otp_expired:'codeExpired',otp_disabled:'authConfig',email_address_not_authorized:'emailDeliveryRestricted',over_email_send_rate_limit:'emailSendLimit',over_request_rate_limit:'rateLimit',over_email_send_rate:'emailSendLimit',weak_password:'passwordRule',signup_disabled:'signupDisabled',email_address_invalid:'invalidEmail'};const code=String(body.code||body.error_code||''); if(['unexpected_failure','email_provider_disabled'].includes(code))throw Error('emailServiceError'); if(['captcha_failed'].includes(code))throw Error('captchaRequired'); if(r.status===401&&/api.?key/i.test(String(body.message||body.msg||'')))throw Error('authConfig');throw Error(codes[code]||(r.status===429?'rateLimit':r.status>=500?'emailServiceError':'authError'))}return body as any}
export async function appUser(req:Request):Promise<AppUser|null>{const bearer=req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1],token=bearer||cookie(req,'ag_access');if(token){if(!configured())return null;try{const hash=await digest(token),entry=await database().prepare('SELECT * FROM auth_sessions WHERE jwt_hash=? AND expires>? AND recovery=0').bind(hash,Date.now()).first<any>();if(!entry)return null;const u=await provider('user',undefined,token);if(!u.id||!u.email_confirmed_at||'sb:'+u.id!==entry.user_id)return null;const elevated=cookie(req,'ag_site')?await database().prepare("SELECT user_id FROM site_sessions WHERE hash=? AND user_id=? AND kind='admin' AND expires>?").bind(await digest(cookie(req,'ag_site')),entry.user_id,Date.now()).first():null;return {userId:entry.user_id,email:u.email,displayName:u.user_metadata?.full_name||u.email,source:elevated?'admin':'supabase'}}catch{return null}}if(cookie(req,'ag_email_mode')==='1')return null;return null}
export function isAdmin(user:AppUser|null){return !!user&&user.source==='admin'&&allowedAdmin(user.email)}
export function allowedAdmin(email:string){return (env.ADMIN_EMAILS||'').split(',').map(s=>s.trim().toLowerCase()).includes(email.toLowerCase())}
export function setCookie(res:Response,name:string,value:string,seconds=3600){
 const origin=new URL(settings().origin);
 const local=origin.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(origin.hostname);
 res.headers.append('Set-Cookie',`${name}=${encodeURIComponent(value)}; Path=/; HttpOnly;${local?'':' Secure;'} SameSite=Lax; Max-Age=${seconds}`);
}
export async function issueSession(body:any,recovery=false){if(!body.access_token||!body.refresh_token||!body.user?.id||!body.user?.email_confirmed_at)throw Error('authError');const seconds=Math.min(Number(body.expires_in)||3600,86400);await database().prepare('INSERT INTO auth_sessions (jwt_hash,refresh_hash,user_id,expires,recovery) VALUES (?,?,?,?,?) ON CONFLICT(jwt_hash) DO UPDATE SET refresh_hash=excluded.refresh_hash,expires=excluded.expires,recovery=excluded.recovery').bind(await digest(body.access_token),await digest(body.refresh_token),'sb:'+body.user.id,Date.now()+seconds*1000,recovery?1:0).run();const res=Response.json({ok:true,recovery},{headers:{'Cache-Control':'no-store'}});setCookie(res,'ag_site','',0);setCookie(res,'ag_access',body.access_token,seconds);setCookie(res,'ag_refresh',body.refresh_token,30*86400);setCookie(res,'ag_email_mode','1',30*86400);setCookie(res,'ag_challenge','',0);return res}

export async function elevateAdmin(res:Response,u:{userId:string},kind:string){const token=crypto.randomUUID()+crypto.randomUUID(),seconds=kind==='admin'?1800:43200;await database().prepare('INSERT INTO site_sessions (hash,user_id,expires,kind) VALUES (?,?,?,?)').bind(await digest(token),u.userId,Date.now()+seconds*1000,kind).run();setCookie(res,'ag_site',token,seconds);return res}
export async function adminState(req:Request){const u=await appUser(req);if(!u||!allowedAdmin(u.email))return {eligible:false,setup:false};const p=await database().prepare('SELECT user_id FROM admin_passwords WHERE user_id=?').bind(u.userId).first();return {eligible:true,setup:!p,email:u.email}}
export async function passwordHash(password:string,salt:string){const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new TextEncoder().encode(salt),iterations:100000},key,256);return Array.from(new Uint8Array(bits),b=>b.toString(16).padStart(2,'0')).join('')}

export function captchaSiteKey(){return env.TURNSTILE_SITE_KEY||''}
export async function verifyCaptcha(req:Request,token:unknown){
 if(!env.TURNSTILE_SECRET_KEY||!captchaSiteKey())throw Error('captchaUnavailable');
 if(typeof token!=='string'||!token||token.length>2048)throw Error('captchaRequired');
 let r:any;try{const response=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({secret:env.TURNSTILE_SECRET_KEY,response:token}),signal:AbortSignal.timeout(10000)});if(!response.ok)throw Error();r=await response.json()}catch{throw Error('captchaUnavailable')}
 // Use the configured SITE_ORIGIN as the expected hostname, not req.url which may vary (localhost vs 127.0.0.1).
 const expectedHost=new URL(settings().origin).hostname;
 // Cloudflare's official test secret key returns success:true but empty hostname and action.
 // Detect test mode server-side (not from request params) and skip those fields only then.
 const isTestSecret=env.TURNSTILE_SECRET_KEY==='1x0000000000000000000000000000000AA';
 if(r.success!==true)throw Error('captchaRequired');
 if(isTestSecret&&(!['localhost','127.0.0.1','[::1]'].includes(expectedHost)||!['localhost','127.0.0.1','[::1]'].includes(new URL(req.url).hostname)))throw Error('captchaUnavailable');
 if(!isTestSecret){
  if(!r.hostname||r.hostname!==expectedHost)throw Error('captchaRequired');
  if(!r.action||r.action!=='agrilink_auth')throw Error('captchaRequired');
 }
}
