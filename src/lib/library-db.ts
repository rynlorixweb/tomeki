import Dexie, { type Table } from 'dexie';
import { initialSources, initialTags, type Backup, type Settings, type Source, type Tag, type Title } from './library-types';
import { resolveTitles, type DuplicatePolicy } from './library-rules';
import { normalizeTagList, normalizeTagName } from './tag-utils';
export interface ImageRecord { ref: string; data: string }
export interface Snapshot { id?: number; label: string; createdAt: number; backup: Backup }
export class LibraryDB extends Dexie {
 titles!: Table<Title,string>; sources!: Table<Source,string>; tags!: Table<Tag,string>;
 images!: Table<ImageRecord,string>; settings!: Table<Settings,string>; snapshots!: Table<Snapshot,number>; metadata!: Table<{id:string;value:Record<string,unknown>},string>;
 constructor(name='manga-management') { // Keep this IndexedDB name: renaming it would hide every existing local library.
  super(name);
  this.version(1).stores({titles:'id,name,status,type,siteId,updatedAt,*tags,*tagIds',sources:'id,name,url',tags:'id,&name',images:'ref',settings:'id',snapshots:'++id,createdAt',metadata:'id'});
 }
}
let instance: LibraryDB | undefined;
export function getDB() { instance??=new LibraryDB(); return instance; }
/** One-time, atomic migration of older capitalized tags and their 400+ title associations. */
async function normalizeStoredTags(db: LibraryDB) {
 const stored=await db.tags.toArray();
 const titles=await db.titles.toArray();
 const catalog=new Map<string,Tag>();
 for (const tag of stored) {
  const name=normalizeTagName(tag.name);
  if (!name) continue;
  const existing=catalog.get(name);
  // Prefer the ID of a tag already spelled in lowercase when duplicates exist.
  if (!existing || (tag.name===name && existing.id!==tag.id)) catalog.set(name,{id:tag.id,name});
 }
 const updated:Title[]=[];
 for (const title of titles) {
  const tags=normalizeTagList(title.tags);
  for (const name of tags) if (!catalog.has(name)) catalog.set(name,{id:crypto.randomUUID(),name});
  const tagIds=tags.map(name=>catalog.get(name)!.id);
  if (tags.length!==title.tags.length || tags.some((name,i)=>title.tags[i]!==name)
    || tagIds.length!==(title.tagIds?.length??0) || tagIds.some((id,i)=>title.tagIds?.[i]!==id)) {
   updated.push({...title,tags,tagIds});
  }
 }
 const desired=[...catalog.values()];
 if (stored.length!==desired.length || stored.some(tag=>catalog.get(normalizeTagName(tag.name))?.id!==tag.id || normalizeTagName(tag.name)!==tag.name)) {
  await db.tags.clear();
  if (desired.length) await db.tags.bulkPut(desired);
 }
 if (updated.length) await db.titles.bulkPut(updated);
}
export async function initialize(db=getDB()) {
 await db.transaction('rw',db.settings,db.sources,db.tags, async()=>{
  if(!await db.settings.get('preferences')) {
   await db.settings.put({id:'preferences',layout:'grid',density:'comfortable',showMature:true,hideMatureCovers:true});
   await db.sources.bulkPut(initialSources);
   await db.tags.bulkPut(initialTags.map((name,i)=>({id:`tag-${i}`,name})));
  }
 });
 // Run once per browser library, serially across tabs. All title links remain intact.
 const preferences=await db.settings.get('preferences');
 if (!preferences?.tagsLowercase || !preferences?.tagAliasesV2) {
  await db.transaction('rw',db.settings,db.tags,db.titles, async()=>{
   const current=await db.settings.get('preferences');
   if (current?.tagsLowercase && current?.tagAliasesV2)return;
   await normalizeStoredTags(db);
   await db.settings.update('preferences',{tagsLowercase:true,tagAliasesV2:true});
  });
 }
}
export async function exportLibrary(db=getDB()): Promise<Backup> {
 const [titles,sources,images,settings,tags,metadata]=await Promise.all([db.titles.toArray(),db.sources.toArray(),db.images.toArray(),db.settings.get('preferences'),db.tags.toArray(),db.metadata.get('backup-extra')]);
 return {...metadata?.value,app:'tomeki',version:1,exportedAt:new Date().toISOString(),titles,sources,settings:{...settings},tags,imgs:Object.fromEntries(images.map(i=>[i.ref,i.data]))};
}
/** Keep only the three most recent local recovery backups to limit storage use. */
export async function snapshot(label:string,db=getDB()) {
 const id=await db.snapshots.add({label,createdAt:Date.now(),backup:await exportLibrary(db)});
 await pruneSnapshots(3,db);
 return id;
}
export async function syncTags(titles:Title[],db=getDB()) {
 const tags=await db.tags.toArray();
 const byName=new Map(tags.map(tag=>[normalizeTagName(tag.name),tag]));
 for (const title of titles) {
  title.tags=normalizeTagList(title.tags);
  title.tagIds=[];
  for (const name of title.tags) {
   let tag=byName.get(name);
   if(!tag) {
    tag={id:crypto.randomUUID(),name};
    await db.tags.add(tag);
    byName.set(name,tag);
   }
   title.tagIds.push(tag.id);
  }
 }
}
function prepareImportCovers(backup:Backup,existingTitles:Title[],existingImages:ImageRecord[]) {
 const stored=new Map(existingImages.map(image=>[image.ref,image.data]));
 const existingRefs=new Set(existingTitles.map(t=>t.coverRef));
 const occupied=new Set([...stored.keys(),...Object.keys(backup.imgs),...existingRefs,...backup.titles.map(t=>t.coverRef)]);
 const remapped=new Map<string,string>();
 const images=Object.entries(backup.imgs).map(([ref,data])=>{
  if((stored.has(ref)||existingRefs.has(ref))&&stored.get(ref)!==data) {
   const originalRef=ref;let suffix=1;
   while(occupied.has(ref))ref=`${originalRef}:import:${suffix++}`;
   occupied.add(ref);remapped.set(originalRef,ref);
  }
  return {ref,data};
 });
 const titles=backup.titles.map(t=>({...t,...(t.coverRef&&remapped.has(t.coverRef)?{coverRef:remapped.get(t.coverRef)}:{})}));
 return {titles,images,remappedRefs:new Set(remapped.values())};
}
export async function importLibrary(backup:Backup,policy:DuplicatePolicy,replace=false,db=getDB()) {
 return db.transaction('rw',[db.titles,db.sources,db.images,db.settings,db.tags,db.snapshots,db.metadata],async()=>{
  await snapshot(replace?'Before replacement':'Before import',db);
  const existing=replace?[]:await db.titles.toArray();
  const incoming=prepareImportCovers(backup,existing,replace?[]:await db.images.toArray());
  const result=resolveTitles(incoming.titles,existing,policy);
  const usedCovers=new Set(result.titles.map(t=>t.coverRef));
  if(replace){await db.titles.clear();await db.images.clear();await db.sources.clear();await db.tags.clear();}
  for (const tag of backup.tags??[]) {
   const name=normalizeTagName(tag.name);
   if(!name || await db.tags.where('name').equals(name).first())continue;
   const occupied=await db.tags.get(tag.id);
   await db.tags.put({id:occupied?crypto.randomUUID():tag.id,name});
  }
  await syncTags(result.titles,db);
  await db.titles.bulkPut(result.titles);
  await db.sources.bulkPut(backup.sources);
  // Keep original blobs for other titles and Undo; only save remapped collisions that were accepted.
  await db.images.bulkPut(incoming.images.filter(image=>!incoming.remappedRefs.has(image.ref)||usedCovers.has(image.ref)));
  const old=await db.settings.get('preferences');
  await db.settings.put({layout:'grid',density:'comfortable',showMature:true,hideMatureCovers:true,...old,...backup.settings,id:'preferences',tagsLowercase:true,tagAliasesV2:true,lastImportAt:Date.now()});
  const {titles,sources,settings,imgs,tags,app,version,exportedAt,...extra}=backup;
  const previous=await db.metadata.get('backup-extra');await db.metadata.put({id:'backup-extra',value:{...previous?.value,...extra}});
  return {added:result.added,updated:result.updated,skipped:result.skipped};
 });
}
export async function saveTitle(title:Title, image?: string, db=getDB()) {
 await db.transaction('rw',[db.titles,db.images,db.tags],async()=>{
  await syncTags([title],db);
  if(image) { title.coverRef=`custom:${title.id}:${Date.now()}`;await db.images.put({ref:title.coverRef,data:image}); }
  await db.titles.put(title);
 });
}
export async function deleteTitle(id:string,db=getDB()) {
 await db.transaction('rw',[db.titles,db.images,db.sources,db.tags,db.settings,db.snapshots,db.metadata],async()=>{await snapshot('Before deleting title',db);await db.titles.delete(id);});
}
/** Puts previously saved versions of titles back exactly as they were (used by Undo). Covers are kept in the images table, so they come back too. */
export async function restoreTitles(titles:Title[],db=getDB()) {
 const copies=titles.map(t=>structuredClone(t));
 await db.transaction('rw',[db.titles,db.tags],async()=>{await syncTags(copies,db);await db.titles.bulkPut(copies);});
}
export async function setSourceFocus(id:string,focus:boolean,db=getDB()) {
 if(!await db.sources.get(id)) throw new Error('Source not found.');
 await db.sources.update(id,{focus});
}
export async function resetLibrary(db=getDB()) {
 await db.transaction('rw',[db.titles,db.images,db.sources,db.tags,db.settings,db.snapshots,db.metadata],async()=>{await snapshot('Before library reset',db);await db.titles.clear();await db.images.clear();});
}
export async function renameTag(id:string,name:string,db=getDB()) {
 const nextName=normalizeTagName(name);
 if(!nextName)throw new Error('Enter a tag name.');
 await db.transaction('rw',[db.tags,db.titles],async()=>{
  const old=await db.tags.get(id);if(!old)return;
  const duplicate=await db.tags.where('name').equals(nextName).first();
  if(duplicate && duplicate.id!==id)throw new Error('A tag with this name already exists.');
  await db.tags.put({id,name:nextName});
  const original=normalizeTagName(old.name);
  const updated=(await db.titles.toArray()).filter(title=>title.tags.some(tag=>normalizeTagName(tag)===original))
   .map(title=>({...title,tags:normalizeTagList(title.tags.map(tag=>normalizeTagName(tag)===original?nextName:tag))}));
  if(updated.length) {
   await syncTags(updated,db);
   await db.titles.bulkPut(updated);
  }
 });
}
export async function optimizeCovers(compress:(data:string)=>Promise<string>,db=getDB()) {
 await snapshot('Before optimizing covers',db);
 const used=new Set((await db.titles.toArray()).map(t=>t.coverRef).filter(Boolean));
 let before=0,after=0,removed=0;
 for(const img of await db.images.toArray()){
  before+=img.data.length;
  if(!used.has(img.ref)){await db.images.delete(img.ref);removed++;continue;}
  let data=img.data;try{data=await compress(img.data);}catch{/* keep original if it cannot be decoded */}
  if(data!==img.data)await db.images.put({ref:img.ref,data});
  after+=data.length;
 }
 return {before,after,removed};
}
export async function pruneSnapshots(keep=3,db=getDB()) { const ids=(await db.snapshots.orderBy('createdAt').reverse().primaryKeys()).slice(keep);await db.snapshots.bulkDelete(ids as number[]);return ids.length; }
export function downloadBackup(backup:Backup) {
 const url=URL.createObjectURL(new Blob([JSON.stringify(backup)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download=`Tomeki-${new Date().toISOString().slice(0,10)}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
