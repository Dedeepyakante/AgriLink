import {createCanvas} from '@napi-rs/canvas';
import {createWorker} from 'tesseract.js';

// Detect a bordered CCRC table before reading individual cells.
export async function readCcrc(canvas, originalText, modelDir) {
 if (!/CCRC|పంట సాగు హక్కు చట్టము/i.test(originalText)) return '';
 const {width,height}=canvas;
 const pixels=canvas.getContext('2d').getImageData(0,0,width,height).data;
 const dark=(x,y)=>{const i=(y*width+x)*4;return pixels[i]+pixels[i+1]+pixels[i+2]<450;};
 const lines=[];
 for(let y=0;y<height;y++){
  let start=0;
  for(let x=0;x<=width;x++){
   if(x===width||!dark(x,y)){
    if(x-start>width*.3&&!lines.some(l=>Math.abs(l.y-y)<4))lines.push({x:start,y,width:x-start});
    start=x+1;
   }
  }
 }
 const table=lines.find((a,i)=>lines[i+2]&&Math.abs(lines[i+1].x-a.x)<5&&Math.abs(lines[i+2].x-a.x)<5&&lines[i+2].y-a.y<height*.15);
 if(!table)return '';
 const index=lines.indexOf(table),middle=lines[index+1],bottom=lines[index+2];
 const columns=[];
 for(let x=table.x;x<=table.x+table.width;x++){
  let count=0;for(let y=table.y;y<=bottom.y;y++)if(dark(x,y))count++;
  if(count/(bottom.y-table.y+1)>.8&&!columns.some(c=>Math.abs(c-x)<5))columns.push(x);
 }
 if(columns.length!==6)return '';
 const crop=(x,y,w,h,scale=2)=>{
  const out=createCanvas(Math.ceil(w*scale)+32,Math.ceil(h*scale)+32),ctx=out.getContext('2d');
  ctx.fillStyle='white';ctx.fillRect(0,0,out.width,out.height);
  ctx.drawImage(canvas,x,y,w,h,16,16,w*scale,h*scale);return out.toBuffer('image/png');
 };
 const worker=await createWorker('eng',1,{langPath:modelDir,gzip:false,cacheMethod:'none'});
 try{
  await worker.setParameters({tessedit_pageseg_mode:'6'});
  const panel=await worker.recognize(crop(table.x,0,width-table.x,table.y));
  // Corroborate the Latin name against the original pass before supplementing it.
  const matches=[...panel.data.text.matchAll(/([A-Z][A-Za-z .]+)\s+[Ss]\/[oO]\/[Dd]\/[oO]/g)];
  const name=matches.at(-1)?.[1].trim();
  const output=['CCRC'];
  if(name&&/\(సాగుదారు\)/.test(originalText)&&originalText.includes(name.split(/\s+/).slice(-2).join(' ')))output.push('Cultivator name: '+name);
  await worker.setParameters({tessedit_pageseg_mode:'7',tessedit_char_whitelist:'0123456789/.-'});
  for(const [i,label] of [[0,'LP number'],[1,'Khata number']]){
   const result=await worker.recognize(crop(columns[i]+4,middle.y+4,columns[i+1]-columns[i]-8,bottom.y-middle.y-8,3));
   const value=result.data.text.trim();
   if(/^\d[\d/.-]*$/.test(value)&&result.data.confidence>=70)output.push(label+': '+value);
  }
  return output.join('\n');
 }finally{await worker.terminate();}
}
