import { env } from 'cloudflare:workers';
import { database } from '../db/raw';
const source='https://www.data.gov.in/resource/current-daily-price-various-commodities-various-markets-mandi';
const clean=(s:any)=>typeof s==='string'?s.trim():'';
const lower=(s:any)=>clean(s).toLowerCase();
const aliases:Record<string,string>={tomatoes:'Tomato',onions:'Onion',potatoes:'Potato',brinjal:'Brinjal'};
export function normalize(records:any[],crop:string,state:string,market:string,variety:string,now=Date.now()){
 return records.flatMap(r=>{const parts=clean(r.arrival_date).split('/'),date=parts.length===3?`${parts[2]}-${parts[1]}-${parts[0]}`:clean(r.arrival_date),time=Date.parse(date+'T00:00:00Z'),price=Number(r.modal_price)/100;
 if(lower(r.commodity)!==lower(crop)||lower(r.state)!==lower(state)||(market&&lower(r.market)!==lower(market))||(variety&&lower(r.variety)!==lower(variety))||!Number.isFinite(time)||time>now||now-time>7*86400000||!Number.isFinite(price)||price<=0)return [];
 return [{market:clean(r.market),variety:clean(r.variety),date,price,age:(now-time)/86400000,source}];
 });
}
// k-nearest-neighbours regression on recency, with exact commodity/state/market/variety matching.
// This is a current wholesale benchmark, not a forecast or an optimal retail selling price.
export function estimate(rows:any[],asking:number){
 const unique=[...new Map(rows.map(r=>[r.market+'|'+r.variety+'|'+r.date,r])).values()];
 if(unique.length<3)return {available:false,reason:'Not enough recent matching market observations (at least 3 required).'};
 const nearest=unique.sort((a,b)=>a.age-b.age).slice(0,15),weight=(r:any)=>1/(1+r.age),total=nearest.reduce((s,r)=>s+weight(r),0),reference=Math.round(nearest.reduce((s,r)=>s+r.price*weight(r),0)/total*100)/100;
 return {available:true,reference,change:Math.round((reference-asking)*100)/100,min:Math.min(...nearest.map(r=>r.price)),max:Math.max(...nearest.map(r=>r.price)),rates:nearest,method:'Recency-weighted k-nearest-neighbours regression',sampleCount:nearest.length,notice:'Indicative wholesale benchmark in ₹/kg. Transport, grading and retail costs are not included. You choose the selling price; this model has not been validated for predictive accuracy.'};
}
export async function priceAdvice(q:URLSearchParams){
 const input=clean(q.get('crop')),crop=aliases[lower(input)]||input,state=clean(q.get('state')),market=clean(q.get('market')),variety=clean(q.get('variety')),asking=Number(q.get('price'));
 if(!crop||!state||!market||!variety||[crop,state,market,variety].some(x=>x.length>100)||!Number.isFinite(asking)||asking<=0)return {available:false,reason:'Enter crop, state, market, variety and your price to match comparable produce.'};
 const key=(env as any).DATA_GOV_IN_API_KEY;if(!key)return {available:false,reason:'Automatic market data is not configured. Add DATA_GOV_IN_API_KEY to .dev.vars.'};
 const cacheKey=JSON.stringify([crop,state,market,variety].map(lower)),db=database(),cached=await db.prepare('SELECT * FROM price_cache WHERE cache_key=?').bind(cacheKey).first<any>();let records;
 if(cached&&Date.now()-cached.fetched_at<3600000){records=JSON.parse(cached.payload)}else{
 const url=new URL('https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070');url.search=new URLSearchParams({'api-key':key,format:'json',limit:'500','filters[commodity]':crop,'filters[state]':state,'filters[market]':market,'filters[variety]':variety}).toString();
 try{const res=await fetch(url,{signal:AbortSignal.timeout(12000)});if(!res.ok)throw Error('provider');const body=await res.json() as any;if(!Array.isArray(body.records))throw Error('provider');records=[...body.records,...(cached?JSON.parse(cached.payload):[])].slice(0,3500);await db.prepare('INSERT INTO price_cache VALUES (?,?,?) ON CONFLICT(cache_key) DO UPDATE SET payload=excluded.payload,fetched_at=excluded.fetched_at').bind(cacheKey,JSON.stringify(records),Date.now()).run()}catch{return {available:false,reason:'Market data could not be retrieved. Please try again later; no price has been invented.'}}
 }
 return estimate(normalize(records,crop,state,market,variety),asking);
}
