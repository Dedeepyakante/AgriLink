import { database, bucket } from '../db/raw';
const text=(v:any,n=2)=>{if(typeof v!=='string'||v.trim().length<n||v.length>500)throw Error('invalid');return v.trim()};
export async function saveCultivation(data:any,userId:string){
 const db=database(),type=data.cultivationType,route=data.verificationRoute;
 if(!['owner','tenant'].includes(type)||!['document','field'].includes(route))throw Error('invalid');
 const plot=text(data.plot),season=text(data.season),key=data.documentKey||'';
 if(route==='document'||key){const doc=await bucket().head(key);if(!key.startsWith('docs/')||doc?.customMetadata?.owner!==userId)throw Error('invalid')}
 let fpo=null;if(route==='field'){fpo=text(data.fpoId);if(!await db.prepare('SELECT id FROM approved_fpos WHERE id=? AND active=1').bind(fpo).first())throw Error('invalid')}
 await db.batch([db.prepare("INSERT INTO farmer_checks(user_id,document_key,status,note,updated_at,cultivation_type,verification_route,plot,season,fpo_id) VALUES (?,?,'pending','',?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET document_key=excluded.document_key,status='pending',note='',reviewer=NULL,updated_at=excluded.updated_at,cultivation_type=excluded.cultivation_type,verification_route=excluded.verification_route,plot=excluded.plot,season=excluded.season,fpo_id=excluded.fpo_id,field_report='',field_reviewer=NULL").bind(userId,key,Date.now(),type,route,plot,season,fpo),db.prepare("UPDATE crop_checks SET status='pending',note='Cultivation evidence changed; review required',reviewer=NULL WHERE crop_id IN (SELECT id FROM crops WHERE owner_id=?)").bind(userId)]);
}
export async function fieldRead(userId:string){return (await database().prepare("SELECT f.user_id,f.plot,f.season,f.field_report,p.name FROM farmer_checks f JOIN profiles p ON p.user_id=f.user_id AND p.role='farmer' JOIN fpo_representatives r ON r.fpo_id=f.fpo_id JOIN approved_fpos a ON a.id=f.fpo_id AND a.active=1 WHERE r.user_id=? AND f.verification_route='field' AND f.status='pending'").bind(userId).all()).results}
export async function fieldWrite(data:any,userId:string){const id=text(data.id),report=text(data.report,30);if(!data.visited)throw Error('invalid');const r=await database().prepare("UPDATE farmer_checks SET field_report=?,field_reviewer=?,updated_at=? WHERE user_id=? AND status='pending' AND verification_route='field' AND fpo_id IN (SELECT r.fpo_id FROM fpo_representatives r JOIN approved_fpos a ON a.id=r.fpo_id AND a.active=1 WHERE r.user_id=?)").bind(report,userId,Date.now(),id,userId).run();return !!r.meta.changes}
export async function cropEvidence(data:any,userId:string){const plot=text(data.plot),season=text(data.season),harvest=text(data.harvest),key=text(data.evidenceKey),area=Number(data.area);if(!Number.isFinite(area)||area<=0||area>100000||!/^\d{4}-\d{2}-\d{2}$/.test(harvest)||!Number.isFinite(Date.parse(harvest)))throw Error('invalid');const doc=await bucket().head(key);if(!key.startsWith('docs/')||doc?.customMetadata?.owner!==userId)throw Error('invalid');const f=await database().prepare("SELECT plot,season FROM farmer_checks WHERE user_id=? AND status='approved'").bind(userId).first<any>();if(!f||f.plot!==plot||f.season!==season)throw Error('invalid');return {plot,season,harvest,key,area}}
export async function reviewCheck(kind:string,id:string,status:string){if(status!=='approved')return true;const db=database();if(kind==='farmer'){const f=await db.prepare('SELECT * FROM farmer_checks WHERE user_id=?').bind(id).first<any>();return !!(f&&f.plot&&f.season&&(f.verification_route==='field'?f.field_report&&f.field_reviewer:f.document_key))}return !!await db.prepare("SELECT e.crop_id FROM crop_evidence e JOIN crops c ON c.id=e.crop_id JOIN farmer_checks f ON f.user_id=c.owner_id WHERE e.crop_id=? AND f.status='approved' AND e.plot=f.plot AND e.season=f.season").bind(id).first()}

// A farmer's field-visit assignment is the consent boundary for FPO evidence access.
export async function assignedRepresentative(representative:string,farmer:string){
 return !!await database().prepare("SELECT 1 FROM farmer_checks f JOIN fpo_representatives r ON r.fpo_id=f.fpo_id JOIN approved_fpos a ON a.id=r.fpo_id AND a.active=1 WHERE f.user_id=? AND f.verification_route='field' AND r.user_id=?").bind(farmer,representative).first();
}
export async function fpoDetails(userId:string){
 const db=database();
 const organizations=(await db.prepare('SELECT a.id,a.name,a.registration,a.location FROM approved_fpos a JOIN fpo_representatives r ON r.fpo_id=a.id WHERE r.user_id=? AND a.active=1').bind(userId).all()).results;
 const farmers=(await db.prepare("SELECT f.user_id,f.plot,f.season,f.status,f.field_report,f.document_key,p.name,p.phone,p.location FROM farmer_checks f JOIN profiles p ON p.user_id=f.user_id AND p.role='farmer' WHERE f.verification_route='field' AND f.fpo_id IN (SELECT r.fpo_id FROM fpo_representatives r JOIN approved_fpos a ON a.id=r.fpo_id AND a.active=1 WHERE r.user_id=?)").bind(userId).all()).results;
 const crops=(await db.prepare("SELECT c.id,c.name,c.farmer_name,c.stock,c.price,e.plot,e.season,e.area,f.field_report FROM crops c JOIN crop_evidence e ON e.crop_id=c.id JOIN farmer_checks f ON f.user_id=c.owner_id WHERE f.verification_route='field' AND f.fpo_id IN (SELECT r.fpo_id FROM fpo_representatives r JOIN approved_fpos a ON a.id=r.fpo_id AND a.active=1 WHERE r.user_id=?)").bind(userId).all()).results;
 return {organizations,farmers,crops};
}

export async function representativeDocument(representative:string,farmer:string,key:string){
 if(!await assignedRepresentative(representative,farmer))return false;
 return !!await database().prepare("SELECT 1 FROM farmer_checks WHERE user_id=? AND document_key=? UNION ALL SELECT 1 FROM crop_evidence e JOIN crops c ON c.id=e.crop_id WHERE c.owner_id=? AND e.document_key=? LIMIT 1").bind(farmer,key,farmer,key).first();
}
