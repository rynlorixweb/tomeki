import { isAndroidApp, saveAndroidBackup } from './android';
import type { Backup } from './library-types';
import { compressCover } from './image-tools';

/** Optimize only the exported copy, never silently alter browser-local cover images. */
export async function compactBackupCovers(
 backup:Backup,onProgress?:((done:number,total:number)=>void),
 transform:(image:string)=>Promise<string>=compressCover,
):Promise<Backup> {
 const items=Object.entries(backup.imgs);
 const imgs:Record<string,string>={};
 for(let i=0;i<items.length;i++){
  const [ref,data]=items[i]!;
  try{
   const optimized=await transform(data);
   imgs[ref]=optimized.length<data.length?optimized:data;
  }catch{imgs[ref]=data;} // Damaged and unsupported images remain safely restorable.
  if((i+1)%10===0||i===items.length-1)onProgress?.(i+1,items.length);
 }
 return {...backup,imgs};
}

/** Standard gzip, with an ordinary JSON fallback for older browsers. */
export async function backupDownloadBlob(backup:Backup):Promise<{blob:Blob;extension:string}> {
 const json=JSON.stringify(backup);
 if(typeof CompressionStream==='undefined')
  return {blob:new Blob([json],{type:'application/json'}),extension:'.json'};
 try{
  const stream=new Blob([json],{type:'application/json'}).stream().pipeThrough(new CompressionStream('gzip'));
  return {blob:await new Response(stream).blob(),extension:'.json.gz'};
 }catch{
  return {blob:new Blob([json],{type:'application/json'}),extension:'.json'};
 }
}
export async function downloadBackupFile(blob:Blob,extension:string):Promise<boolean> {
 const name='Tomeki-'+new Date().toISOString().slice(0,10)+extension;
 if(isAndroidApp())return saveAndroidBackup(blob,name);
 const url=URL.createObjectURL(blob);
 const a=document.createElement('a');
 a.href=url;
 a.download=name;
 document.body.append(a);
 a.click();
 a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),30_000);
 return true;
}
