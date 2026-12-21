import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const script=fs.readFileSync(new URL('../public/forecast/forecast.js',import.meta.url),'utf8');
const attach=script.slice(script.indexOf('  function attach(){'),script.indexOf('\n  attach();'));
for(const depth of [0,1,3,null])test('forecast attaches once with submit depth '+depth,()=>{
  const children=[], mounts=[];
  const form={
    querySelector(selector){return selector.startsWith('.af-panel')?children.find(n=>n.className==='af-panel'):button;},
    insertBefore(host,anchor){assert.equal(anchor.parentNode,form);children.splice(children.indexOf(anchor),0,host);host.parentNode=form;},
    appendChild(host){children.push(host);host.parentNode=form;}
  };
  let button=null, anchor=null;
  if(depth!==null){
    button={parentNode:form};anchor=button;
    for(let i=0;i<depth;i++){const wrapper={parentNode:form};anchor.parentNode=wrapper;anchor=wrapper;}
    children.push(anchor);
  }
  const context=vm.createContext({
    document:{getElementById:()=>null,querySelectorAll:s=>s==='[data-rf-forecast]'?[]:[form],createElement:()=>({})},
    mount:(host,f)=>{host.className='af-panel';mounts.push(f);}
  });
  vm.runInContext(attach+'\nattach();attach();',context);
  assert.equal(mounts.length,1);
  assert.equal(mounts[0],form);
  assert.equal(children[0].className,'af-panel');
  if(anchor)assert.equal(children[1],anchor);
});
const mountCode=script.slice(script.indexOf('  async function mount('),script.indexOf('  function attach(){'));
for(const [label,data,crop,hidden] of [
 ['untrained',{available:false},null,true],
 ['stale',{available:true,series:[{id:'t',commodity:'Tomato',fresh:false}]},null,true],
 ['matching',{available:true,series:[{id:'t',commodity:'Tomato',fresh:true}]},'Tomato',false],
 ['different crop',{available:true,series:[{id:'t',commodity:'Tomato',fresh:true}]},'Rice',true]
])test('forecast visibility: '+label,async()=>{
 const host={isConnected:true,addEventListener(){}};
 const field={value:crop,addEventListener(){}};
 const form=crop?{elements:{namedItem:()=>field}}:null;
 const c=vm.createContext({host,form,results:async()=>data,normalize:s=>String(s||'').toLowerCase(),isFresh:s=>s.fresh,view:()=>'<p>Prediction</p>'});
 await vm.runInContext(mountCode+'\nmount(host,form)',c);
 assert.equal(host.hidden,hidden);assert.equal(host.innerHTML,hidden?'':'<p>Prediction</p>');
});
