import { runVoice, voiceWebhook } from '../../voice';
export const dynamic='force-dynamic';
export async function POST(req:Request){
 try{return new URL(req.url).pathname==='/voice/run'?await runVoice(req):await voiceWebhook(req)}
 catch{return Response.json({error:'unavailable'},{status:503})}
}
