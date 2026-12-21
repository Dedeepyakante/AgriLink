'use client';
import { useEffect } from 'react';
type AppWindow=Window & {agriScripts?:Record<string,Promise<void>>;agriRemount?:()=>void;agriRelease?:string;agriTranslate?:(key:string)=>string};
function loadScript(src:string){
 const w=window as AppWindow;w.agriScripts??={};
 if(!w.agriScripts[src])w.agriScripts[src]=new Promise<void>((resolve,reject)=>{
  const script=document.createElement('script');script.src=src;
  script.onload=()=>resolve();script.onerror=()=>{script.remove();delete w.agriScripts?.[src];reject(new Error('Unable to load AgriLink'))};
  document.body.appendChild(script);
 });
 return w.agriScripts[src];
}
export default function Client(){
 useEffect(()=>{
  let cancelled=false;
  (async()=>{const w=window as AppWindow;if(w.agriRemount&&w.agriRelease!=='20261116-market-cleanup'){window.location.reload();return}await loadScript('/languages.js?v=20261116-market-cleanup');await loadScript('/required-fields.js?v=20261116-market-cleanup');await loadScript('/document-ai.js?v=20261116-market-cleanup');await loadScript('/land-verify.js?v=20261116-market-cleanup');await loadScript('/forecast/forecast.js?v=20261116-market-cleanup');await loadScript('/app.js?v=20261116-market-cleanup');if(!cancelled)(window as AppWindow).agriRemount?.()})().catch(()=>{
   if(!cancelled){const app=document.getElementById('app');if(app)app.textContent=(window as AppWindow).agriTranslate?.('Unable to load AgriLink. Please refresh the page.')||'Unable to load AgriLink. Please refresh the page.'}
  });
  // Scripts and document listeners belong to the document, not a React mount.
  return()=>{cancelled=true};
 },[]);
 return <><div id="app"><main><h1>AgriLink</h1><p role="status">…</p></main></div><dialog id="dialog"><div className="dialog-head"><h2 id="dialog-title"/><button data-action="close" id="dialog-close"/></div><div id="dialog-body"/></dialog><div id="toast" role="status" aria-live="polite"/></>;
}
