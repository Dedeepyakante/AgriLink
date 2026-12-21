import { createWorker } from 'tesseract.js';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { fileURLToPath } from 'node:url';
import { extractFields } from './extract.mjs';
import { readCcrc } from './ccrc.mjs';
const modelDir=fileURLToPath(new URL('./models',import.meta.url));
let worker;
try {
 let raw='';for await(const chunk of process.stdin){raw+=chunk;if(raw.length>7200000)throw Error('invalid_file');}
 const {file,mime}=JSON.parse(raw),bytes=Buffer.from(file,'base64');
 if(bytes.length<12||bytes.length>5*1024*1024)throw Error('invalid_file');
 if(!['application/pdf','image/jpeg','image/png'].includes(mime))throw Error('unsupported_file');
 const texts=[],scores=[];
 const read=async canvas=>{
  worker??=await createWorker(['eng','tel','hin'],1,{langPath:modelDir,gzip:false,cacheMethod:'none',logger:()=>{},errorHandler:()=>{}});
  await worker.setParameters({tessedit_pageseg_mode:'3'});
  let {data}=await worker.recognize(canvas.toBuffer('image/png'),{rotateAuto:true});
  if(data.confidence<55||data.text.trim().length<20){
   await worker.setParameters({tessedit_pageseg_mode:'6'});
   const retry=await worker.recognize(canvas.toBuffer('image/png'),{rotateAuto:true});
   if(retry.data.confidence>data.confidence&&retry.data.text.trim().length>=20)data=retry.data;
  }
  texts.push(data.text);scores.push(data.confidence);
  const supplemental=await readCcrc(canvas,data.text,modelDir);
  if(supplemental)texts.push(supplemental);

 };
 if(mime==='application/pdf'){
  if(bytes.subarray(0,5).toString()!=='%PDF-')throw Error('invalid_file');
  const pdfjs=await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task=pdfjs.getDocument({data:new Uint8Array(bytes),isEvalSupported:false,useSystemFonts:true,disableFontFace:true});
  try{
   const pdf=await task.promise;if(pdf.numPages>4)throw Error('local_ocr_too_many_pages');
   for(let n=1;n<=pdf.numPages;n++){
    const page=await pdf.getPage(n);
    const content=await page.getTextContent();
    let embedded='',lastY=null;
    for(const item of content.items){
     if(!('str' in item))continue;
     const y=item.transform[5];
     if(lastY!==null&&Math.abs(y-lastY)>3)embedded+='\n';
     embedded+=item.str+(item.hasEOL?'\n':' ');lastY=y;
    }
    const letters=(embedded.match(/[\p{L}\p{N}]/gu)||[]).length;
    if(letters>=40&&!embedded.includes('\uFFFD')){texts.push(embedded);scores.push(100);page.cleanup();continue;}
    const base=page.getViewport({scale:1}),scale=Math.min(3,3200/Math.max(base.width,base.height));
    const viewport=page.getViewport({scale}),canvas=createCanvas(Math.ceil(viewport.width),Math.ceil(viewport.height));
    await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
    await read(canvas);page.cleanup();
   }
  }finally{await task.destroy();}
 }else{
  if(mime==='image/png'&&bytes.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')throw Error('invalid_file');
  if(mime==='image/jpeg'&&bytes.subarray(0,2).toString('hex')!=='ffd8')throw Error('invalid_file');
  const img=await loadImage(bytes);if(img.width*img.height>24000000)throw Error('local_ocr_image_large');
  const scale=Math.min(2,2400/Math.max(img.width,img.height));
  const canvas=createCanvas(Math.ceil(img.width*scale),Math.ceil(img.height*scale)),ctx=canvas.getContext('2d');
  ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);await read(canvas);
 }
 const text=texts.join('\n\n').slice(0,16000);
 process.stdout.write(JSON.stringify({extraction:extractFields(text,Math.min(...scores)),text}));
}catch(e){const allowed=['invalid_file','unsupported_file','local_ocr_too_many_pages','local_ocr_image_large'];process.stdout.write(JSON.stringify({error:allowed.includes(e.message)?e.message:'local_ocr_unreadable'}));process.exitCode=1;}
finally{await worker?.terminate();}
