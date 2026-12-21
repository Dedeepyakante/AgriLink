import { env } from 'cloudflare:workers';
import { database } from '../db/raw';

type Row = Record<string, any>;
const MINUTE = 60000;
const json = (data: unknown, status=200) => Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const config = () => {
 const e=env as unknown as Record<string,string>;
 let origin='';try{const u=new URL(e.VOICE_PUBLIC_ORIGIN);if(u.protocol==='https:'&&!u.username&&!u.password&&u.pathname==='/'&&!u.search&&!u.hash&&!['localhost','127.0.0.1'].includes(u.hostname))origin=u.origin}catch{}
 return {enabled:e.VOICE_ENABLED==='true',account:e.TWILIO_ACCOUNT_SID||'',token:e.TWILIO_AUTH_TOKEN||'',from:e.TWILIO_FROM_NUMBER||'',secret:e.VOICE_RUNNER_SECRET||'',origin};
};
export function voiceConfigured(){const c=config();return !!(c.enabled&&/^AC[0-9a-f]{32}$/i.test(c.account)&&c.token&&/^\+[1-9]\d{7,14}$/.test(c.from)&&c.origin&&c.secret.length>=32)}
const validPhone=(p:unknown)=>typeof p==='string'&&/^\+91[6-9]\d{9}$/.test(p);
const clean=(x:unknown,max=500)=>typeof x==='string'?x.trim().slice(0,max):'';
const xmlEscape=(x:unknown)=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]!));
const xml=(body:string)=>new Response('<?xml version="1.0" encoding="UTF-8"?><Response>'+body+'</Response>',{headers:{'Content-Type':'application/xml; charset=utf-8','Cache-Control':'no-store'}});
const texts:Record<string,Row>={
 en:{voice:'Google.en-IN-Standard-A',locale:'en-IN',intro:(o:Row)=>`AgriLink. Order ${o.id.slice(-6).split('').join(' ')}. ${o.qty} kilograms of ${o.crop_name}. ${o.price/100} rupees per kilogram. Total ${o.qty*o.price/100} rupees. Pickup location ${o.location}.`,accept:'Press 1 to accept, 2 to reject, or 3 to repeat.',ready:'Is this order ready for pickup? Press 1 for ready, 2 for more time, or 3 to repeat.',saved:'Your response has been recorded. Thank you.',closed:'This request is no longer active. Thank you.'},
 hi:{voice:'Google.hi-IN-Standard-E',locale:'hi-IN',intro:(o:Row)=>`एग्रीलिंक। ऑर्डर ${o.id.slice(-6).split('').join(' ')}। ${o.crop_name}, ${o.qty} किलो। प्रति किलो ${o.price/100} रुपये। कुल ${o.qty*o.price/100} रुपये। पिकअप स्थान ${o.location}।`,accept:'स्वीकार करने के लिए 1 दबाएं। मना करने के लिए 2 दबाएं। फिर से सुनने के लिए 3 दबाएं।',ready:'क्या ऑर्डर पिकअप के लिए तैयार है? तैयार है तो 1 दबाएं। अधिक समय के लिए 2 दबाएं। फिर से सुनने के लिए 3 दबाएं।',saved:'आपका जवाब दर्ज कर लिया गया है। धन्यवाद।',closed:'यह अनुरोध अब सक्रिय नहीं है। धन्यवाद।'},
 te:{voice:'Google.te-IN-Standard-C',locale:'te-IN',intro:(o:Row)=>`అగ్రిలింక్. ఆర్డర్ ${o.id.slice(-6).split('').join(' ')}. ${o.crop_name}, ${o.qty} కిలోలు. కిలో ధర ${o.price/100} రూపాయలు. మొత్తం ${o.qty*o.price/100} రూపాయలు. పికప్ ప్రదేశం ${o.location}.`,accept:'అంగీకరించడానికి 1 నొక్కండి. తిరస్కరించడానికి 2 నొక్కండి. మళ్ళీ వినడానికి 3 నొక్కండి.',ready:'ఆర్డర్ పికప్ కోసం సిద్ధంగా ఉందా? సిద్ధంగా ఉంటే 1 నొక్కండి. మరింత సమయం కావాలంటే 2 నొక్కండి. మళ్ళీ వినడానికి 3 నొక్కండి.',saved:'మీ సమాధానం నమోదు చేయబడింది. ధన్యవాదాలు.',closed:'ఈ అభ్యర్థన ఇప్పుడు క్రియాశీలంగా లేదు. ధన్యవాదాలు.'}
};
const say=(language:string,text:string)=>{const l=texts[language]||texts.en;return `<Say voice="${l.voice}" language="${l.locale}">${xmlEscape(text)}</Say>`};
export function queueVoice(db:D1Database,orderId:string,kind='accept',due=Date.now()){
 return db.prepare("INSERT OR IGNORE INTO voice_jobs(id,order_id,kind,state,attempts,due_at,updated_at) SELECT ?,?,?,'queued',0,?,? WHERE EXISTS(SELECT 1 FROM orders o JOIN voice_preferences p ON p.user_id=o.seller_id WHERE o.id=? AND p.consent=1)").bind(crypto.randomUUID(),orderId,kind,due,Date.now(),orderId);
}
async function canAssist(userId:string,sellerId:string){return !!await database().prepare('SELECT 1 FROM voice_preferences p JOIN fpo_representatives r ON r.fpo_id=p.fpo_id JOIN approved_fpos f ON f.id=r.fpo_id WHERE p.user_id=? AND p.consent=1 AND r.user_id=? AND f.active=1').bind(sellerId,userId).first()}
export async function voiceAccess(userId:string){return !!await database().prepare('SELECT 1 FROM fpo_representatives r JOIN approved_fpos f ON f.id=r.fpo_id WHERE r.user_id=? AND f.active=1').bind(userId).first()}

// Shared transition for browser and telephone. Guard every operation in one D1 transaction.
export async function changeOrder(order:Row,status:string,actor:string,note='',attemptId?:string){
 const allowed:Record<string,string[]>={Placed:['Accepted','Rejected','Cancelled'],Accepted:['Ready'],Ready:['Delivered']};
 if(!allowed[order.status]?.includes(status))return false;
 const db=database(),now=Date.now(),guard=attemptId?' AND EXISTS(SELECT 1 FROM voice_attempts WHERE id=? AND handled=0 AND expires_at>?)':'';
 const args:unknown[]=[order.id,order.status,...(attemptId?[attemptId,now]:[])];
 const exists=`EXISTS(SELECT 1 FROM orders WHERE id=? AND status=?${guard})`;
 const ops:D1PreparedStatement[]=[];
 if(['Rejected','Cancelled'].includes(status))ops.push(db.prepare(`UPDATE crops SET stock=stock+? WHERE id=? AND ${exists}`).bind(order.qty,order.crop_id,...args));
 ops.push(db.prepare(`INSERT INTO order_events(id,order_id,actor,action,note,created_at) SELECT ?,?,?,?,?,? WHERE ${exists}`).bind(crypto.randomUUID(),order.id,actor,status,note,now,...args));
 if(status==='Accepted')ops.push(db.prepare(`INSERT OR IGNORE INTO voice_jobs(id,order_id,kind,state,attempts,due_at,updated_at) SELECT ?,?,'ready','queued',0,?,? WHERE ${exists} AND EXISTS(SELECT 1 FROM voice_preferences WHERE user_id=? AND consent=1)`).bind(crypto.randomUUID(),order.id,now+60*MINUTE,now,...args,order.seller_id));
 ops.push(db.prepare(`UPDATE orders SET status=?,updated_at=? WHERE id=? AND status=?${guard}`).bind(status,now,...args));
 const index=ops.length-1;
 ops.push(db.prepare("UPDATE voice_jobs SET state='done',last_error='',updated_at=? WHERE order_id=? AND EXISTS(SELECT 1 FROM orders WHERE id=order_id AND status=?) AND ((kind='accept' AND ?<>'Placed') OR (kind='ready' AND ? IN ('Ready','Delivered','Rejected','Cancelled')))").bind(now,order.id,status,status,status));
 if(attemptId)ops.push(db.prepare('UPDATE voice_attempts SET handled=1 WHERE id=? AND handled=0').bind(attemptId));
 const results=await db.batch(ops);return !!results[index].meta.changes;
}
export async function voiceRead(path:string,user:Row,admin:boolean){
 const db=database();
 if(path==='voice-preferences')return json({preferences:await db.prepare('SELECT phone,language,consent,fpo_id,verified FROM voice_preferences WHERE user_id=?').bind(user.userId).first(),configured:voiceConfigured()});
 if(path==='voice-console'){
  if(!admin&&!await voiceAccess(user.userId))return json({error:'forbidden'},403);
  const scope=admin?'1=1':"EXISTS(SELECT 1 FROM fpo_representatives r JOIN approved_fpos f ON f.id=r.fpo_id WHERE r.user_id=? AND f.id=p.fpo_id AND f.active=1 AND p.consent=1)";
  const rows=await db.prepare(`SELECT j.*,o.crop_name,o.qty,o.price,o.farmer_name,o.status AS order_status,p.phone,p.language,p.fpo_id,pk.picked_up_at FROM voice_jobs j JOIN orders o ON o.id=j.order_id JOIN voice_preferences p ON p.user_id=o.seller_id LEFT JOIN order_pickups pk ON pk.order_id=o.id WHERE ${scope} AND ((j.kind='accept' AND o.status='Placed') OR (j.kind='ready' AND o.status IN ('Accepted','Ready'))) ORDER BY CASE WHEN j.state='followup' THEN 0 ELSE 1 END,j.updated_at DESC LIMIT 200`).bind(...(admin?[]:[user.userId])).all();
  const preferences=admin?(await db.prepare("SELECT v.*,p.name FROM voice_preferences v JOIN profiles p ON p.user_id=v.user_id AND p.role='farmer' ORDER BY v.updated_at DESC LIMIT 200").all()).results:[];
  const representatives=admin?(await db.prepare('SELECT r.*,f.name AS fpo_name FROM fpo_representatives r JOIN approved_fpos f ON f.id=r.fpo_id').all()).results:[];
  return json({jobs:rows.results,preferences,representatives,configured:voiceConfigured()});
 }
 return json({error:'notFound'},404);
}
export async function voiceWrite(path:string,d:Row,user:Row,admin:boolean){
 const db=database(),now=Date.now();
 if(path==='voice-preferences'){
  if(!await db.prepare("SELECT 1 FROM profiles WHERE user_id=? AND role='farmer'").bind(user.userId).first())return json({error:'registerFirst'},403);
  const phone=clean(d.phone,20),language=clean(d.language,5),fpo=clean(d.fpoId,100)||null,consent=d.consent===true?1:0;
  if(!validPhone(phone)||!texts[language])return json({error:'invalid'},400);
  if(fpo&&!await db.prepare('SELECT 1 FROM approved_fpos WHERE id=? AND active=1').bind(fpo).first())return json({error:'fpoInvalid'},400);
  await db.batch([
   db.prepare(`INSERT INTO voice_preferences(user_id,phone,language,consent,fpo_id,updated_at) VALUES(?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET verified=CASE WHEN voice_preferences.phone=excluded.phone THEN voice_preferences.verified ELSE 0 END,verified_by=CASE WHEN voice_preferences.phone=excluded.phone THEN voice_preferences.verified_by ELSE NULL END,verification_note=CASE WHEN voice_preferences.phone=excluded.phone THEN voice_preferences.verification_note ELSE '' END,phone=excluded.phone,language=excluded.language,consent=excluded.consent,fpo_id=excluded.fpo_id,updated_at=excluded.updated_at`).bind(user.userId,phone,language,consent,fpo,now),
   db.prepare("UPDATE voice_jobs SET state='cancelled',last_error='consent_withdrawn',updated_at=? WHERE state IN ('queued','calling','followup') AND order_id IN (SELECT id FROM orders WHERE seller_id=?) AND ?=0").bind(now,user.userId,consent)
  ]);return json({ok:true});
 }
 if(path==='voice-verify'){
  if(!admin)return json({error:'forbidden'},403);
  const id=clean(d.userId,100),note=clean(d.note);if(note.length<10)return json({error:'invalid'},400);
  const result=await db.prepare('UPDATE voice_preferences SET verified=?,verified_by=?,verification_note=?,updated_at=? WHERE user_id=?').bind(d.verified===true?1:0,user.userId,note,now,id).run();
  if(d.verified===true)await db.prepare("UPDATE voice_jobs SET state='queued',last_error='',due_at=?,updated_at=? WHERE state='followup' AND attempts<3 AND last_error='verification_or_retry_limit' AND order_id IN (SELECT id FROM orders WHERE seller_id=?)").bind(now,now,id).run();
  return json({ok:!!result.meta.changes});
 }
 if(path==='voice-representative'){
  if(!admin)return json({error:'forbidden'},403);
  const uid=clean(d.userId,100),fid=clean(d.fpoId,100);
  if(!await db.prepare('SELECT 1 FROM profiles WHERE user_id=?').bind(uid).first()||!await db.prepare('SELECT 1 FROM approved_fpos WHERE id=? AND active=1').bind(fid).first())return json({error:'invalid'},400);
  if(d.remove===true)await db.prepare('DELETE FROM fpo_representatives WHERE user_id=? AND fpo_id=?').bind(uid,fid).run();
  else await db.prepare('INSERT OR REPLACE INTO fpo_representatives(user_id,fpo_id,granted_by) VALUES(?,?,?)').bind(uid,fid,user.userId).run();
  return json({ok:true});
 }
 const order=await db.prepare('SELECT * FROM orders WHERE id=?').bind(clean(d.id,100)).first<Row>();if(!order)return json({error:'notFound'},404);
 if(path==='voice-pickup'){
  if(order.buyer_id!==user.userId&&!admin&&!await canAssist(user.userId,order.seller_id))return json({error:'forbidden'},403);
  if(order.status!=='Ready')return json({error:'invalidAction'},409);
  const collector=clean(d.collector,120);if(collector.length<2)return json({error:'invalid'},400);
  await db.prepare("INSERT OR IGNORE INTO order_pickups(order_id,collector,confirmed_by,picked_up_at) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM orders WHERE id=? AND status='Ready')").bind(order.id,collector,user.userId,now,order.id).run();return json({ok:true});
 }
 if(path==='voice-assist'){
  if(!admin&&!await canAssist(user.userId,order.seller_id))return json({error:'forbidden'},403);
  const note=clean(d.note),status=clean(d.status,30);if(d.confirmed!==true||note.length<10||!['Accepted','Rejected','Ready'].includes(status))return json({error:'invalid'},400);
  return await changeOrder(order,status,user.userId,'Farmer confirmed by phone/in person: '+note)?json({ok:true}):json({error:'invalidAction'},409);
 }
 return json({error:'notFound'},404);
}

// Constant-time digest comparison also avoids comparing secrets of different lengths.
async function equal(a:string,b:string){const enc=new TextEncoder();const [x,y]=await Promise.all([crypto.subtle.digest('SHA-256',enc.encode(a)),crypto.subtle.digest('SHA-256',enc.encode(b))]);const xa=new Uint8Array(x),ya=new Uint8Array(y);let n=0;for(let i=0;i<xa.length;i++)n|=xa[i]^ya[i];return n===0}
export async function validSignature(url:string,params:URLSearchParams,signature:string,token:string){
 let payload=url;for(const key of [...new Set(params.keys())].sort())for(const value of [...new Set(params.getAll(key))].sort())payload+=key+value;
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(token),{name:'HMAC',hash:'SHA-1'},false,['sign']);
 const bytes=new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(payload)));
 return equal(btoa(String.fromCharCode(...bytes)),signature);
}
async function endAttempt(a:Row,reason:string,delay=5*MINUTE){
 const db=database(),now=Date.now();
 await db.batch([
  db.prepare("UPDATE voice_jobs SET state=CASE WHEN attempts>=3 THEN 'followup' ELSE 'queued' END,due_at=?,last_error=?,updated_at=? WHERE id=? AND state='calling' AND EXISTS(SELECT 1 FROM voice_attempts WHERE id=? AND handled=0)").bind(now+delay,reason,now,a.job_id,a.id),
  db.prepare('UPDATE voice_attempts SET handled=1 WHERE id=? AND handled=0').bind(a.id)
 ]);
}
function prompt(a:Row,o:Row,round:number){const l=texts[a.language]||texts.en,action=`${config().origin}/voice/answer?attempt=${encodeURIComponent(a.id)}&round=${round}`;return xml(`<Gather input="dtmf" numDigits="1" timeout="10" actionOnEmptyResult="true" method="POST" action="${xmlEscape(action)}">${say(a.language,l.intro(o)+' '+l[a.kind])}</Gather><Hangup/>`)}
export async function voiceWebhook(req:Request){
 const c=config();if(!voiceConfigured())return json({error:'voiceNotConfigured'},503);
 if(!req.headers.get('content-type')?.includes('application/x-www-form-urlencoded'))return json({error:'invalid'},400);
 const raw=await req.text();if(raw.length>16384)return json({error:'invalid'},400);
 const params=new URLSearchParams(raw),url=new URL(req.url),canonical=c.origin+url.pathname+url.search;
 if(!await validSignature(canonical,params,req.headers.get('x-twilio-signature')||'',c.token)||params.get('AccountSid')!==c.account)return json({error:'forbidden'},403);
 const id=url.searchParams.get('attempt')||'',db=database();
 const a=await db.prepare('SELECT a.*,j.kind,j.state,j.order_id FROM voice_attempts a JOIN voice_jobs j ON j.id=a.job_id WHERE a.id=?').bind(id).first<Row>();
 if(!a)return json({error:'notFound'},404);
 const sid=params.get('CallSid')||'';
 if(!/^CA[0-9a-f]{32}$/i.test(sid)||params.get('To')!==a.phone||params.get('From')!==c.from||(a.sid&&a.sid!==sid))return json({error:'forbidden'},403);
 await db.prepare('UPDATE voice_attempts SET sid=? WHERE id=? AND sid IS NULL').bind(sid,id).run();
 const bound=await db.prepare('SELECT sid FROM voice_attempts WHERE id=?').bind(id).first<Row>();if(bound?.sid!==sid)return json({error:'forbidden'},403);
 const l=texts[a.language]||texts.en,close=()=>xml(say(a.language,l.closed)+'<Hangup/>');
 if(a.handled||a.expires_at<Date.now()||a.state!=='calling')return close();
 const o=await db.prepare('SELECT * FROM orders WHERE id=?').bind(a.order_id).first<Row>();
 const p=o?await db.prepare('SELECT * FROM voice_preferences WHERE user_id=?').bind(o.seller_id).first<Row>():null;
 if(!o||!p?.consent||!p.verified||p.phone!==a.phone||o.status!==(a.kind==='accept'?'Placed':'Accepted'))return close();
 if(url.pathname==='/voice/status'){
  if(['completed','busy','failed','no-answer','canceled'].includes(params.get('CallStatus')||''))await endAttempt(a,'no_response');
  return xml('');
 }
 if(url.pathname==='/voice/prompt')return prompt(a,o,0);
 if(url.pathname!=='/voice/answer')return json({error:'notFound'},404);
 const digit=params.get('Digits'),round=Number(url.searchParams.get('round')||0);
 if(digit==='1'||digit==='2'){
  if(a.kind==='ready'&&digit==='2')await endAttempt(a,'more_time',30*MINUTE);
  else if(!await changeOrder(o,digit==='1'?(a.kind==='accept'?'Accepted':'Ready'):'Rejected','voice:'+sid,'Keypad '+digit,id))return close();
  return xml(say(a.language,l.saved)+'<Hangup/>');
 }
 if(digit==='3'&&Number.isInteger(round)&&round>=0&&round<2)return prompt(a,o,round+1);
 await endAttempt(a,'no_response');return close();
}
// One bounded batch per scheduler tick. No browser visit is needed to send calls.
export async function runVoice(req:Request){
 const c=config(),auth=req.headers.get('authorization')||'';
 if(c.secret.length<32||!await equal(auth,'Bearer '+c.secret))return json({error:'forbidden'},403);
 if(!voiceConfigured())return json({enabled:false,sent:0,reason:'voiceNotConfigured'});
 const db=database(),now=Date.now();
 await db.prepare("UPDATE voice_jobs SET state='done',updated_at=? WHERE state IN ('queued','calling','followup') AND EXISTS(SELECT 1 FROM orders o WHERE o.id=order_id AND ((kind='accept' AND o.status<>'Placed') OR (kind='ready' AND o.status<>'Accepted')))").bind(now).run();
 // Ambiguous provider timeouts are escalated, never blindly retried (prevents duplicate charged calls).
 await db.prepare("UPDATE voice_jobs SET state='followup',last_error='call_timeout_check_provider',updated_at=? WHERE state='calling' AND updated_at<?").bind(now,now-10*MINUTE).run();
 // Do not call farmers at night: 08:00–20:00 India time. Jobs remain queued.
 const hour=new Date(now+330*MINUTE).getUTCHours();if(hour<8||hour>=20)return json({sent:0,reason:'quiet_hours'});
 const rows=await db.prepare("SELECT j.*,o.seller_id,p.phone,p.language,p.consent,p.verified,f.status AS farmer_status FROM voice_jobs j JOIN orders o ON o.id=j.order_id LEFT JOIN voice_preferences p ON p.user_id=o.seller_id LEFT JOIN farmer_checks f ON f.user_id=o.seller_id WHERE j.state='queued' AND j.due_at<=? ORDER BY j.due_at LIMIT 10").bind(now).all<Row>();
 let sent=0;
 for(const j of rows.results){
  if(!j.consent){await db.prepare("UPDATE voice_jobs SET state='cancelled',last_error='consent_withdrawn',updated_at=? WHERE id=? AND state='queued'").bind(now,j.id).run();continue}
  if(!j.verified||j.farmer_status!=='approved'||!validPhone(j.phone)||j.attempts>=3){await db.prepare("UPDATE voice_jobs SET state='followup',last_error='verification_or_retry_limit',updated_at=? WHERE id=? AND state='queued'").bind(now,j.id).run();continue}
  const claim=await db.prepare("UPDATE voice_jobs SET state='calling',attempts=attempts+1,updated_at=? WHERE id=? AND state='queued' AND due_at<=?").bind(now,j.id,now).run();if(!claim.meta.changes)continue;
  const id=crypto.randomUUID();await db.prepare('INSERT INTO voice_attempts(id,job_id,phone,language,expires_at,created_at) VALUES(?,?,?,?,?,?)').bind(id,j.id,j.phone,j.language,now+10*MINUTE,now).run();
  const body=new URLSearchParams({To:j.phone,From:c.from,Url:`${c.origin}/voice/prompt?attempt=${id}`,Method:'POST',StatusCallback:`${c.origin}/voice/status?attempt=${id}`,StatusCallbackMethod:'POST',StatusCallbackEvent:'completed',Timeout:'30',TimeLimit:'180'});
  try{
   const res=await fetch(`https://api.twilio.com/2010-04-01/Accounts/${c.account}/Calls.json`,{method:'POST',headers:{Authorization:'Basic '+btoa(c.account+':'+c.token),'Content-Type':'application/x-www-form-urlencoded'},body,signal:AbortSignal.timeout(15000)});
   const data=await res.json() as Row;
   if(!res.ok||!/^CA[0-9a-f]{32}$/i.test(data.sid||''))throw Error('provider_rejected');
   await db.prepare('UPDATE voice_attempts SET sid=? WHERE id=? AND (sid IS NULL OR sid=?)').bind(data.sid,id,data.sid).run();sent++;
  }catch{
   await db.prepare("UPDATE voice_jobs SET state='followup',last_error='provider_error_check_console',updated_at=? WHERE id=? AND state='calling'").bind(Date.now(),j.id).run();
  }
 }
 return json({enabled:true,sent});
}
