import {createCanvas} from '../scripts/local-ocr/node_modules/@napi-rs/canvas/index.js';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const c=createCanvas(1500,700),x=c.getContext('2d');x.fillStyle='white';x.fillRect(0,0,1500,700);x.fillStyle='black';x.font='36px sans-serif';
['Land record','Owner name: Sample Farmer','Survey number: 123/4','Season: Rabi 2026','Crop: Rice'].forEach((s,i)=>x.fillText(s,60,90+i*95));
const cases=[['printed image','image/png',c.toBuffer('image/png')]];
if(process.argv[2])cases.push(['text PDF','application/pdf',readFileSync(process.argv[2])]);
for(const [name,mime,bytes] of cases){
 const p=spawnSync(process.execPath,['scripts/local-ocr/engine.mjs'],{input:JSON.stringify({mime,file:bytes.toString('base64')}),encoding:'utf8',timeout:70000});
 assert.equal(p.status,0,p.stdout+p.stderr);const v=JSON.parse(p.stdout);assert.ok(v.extraction.owner_names.includes('Sample Farmer'),JSON.stringify(v.extraction));assert.ok(v.extraction.plot_references.includes('123/4'));console.log('PASS:',name,'name and plot extracted');
}
