import type { Check, Release } from './releases/store';
import Dexie, { type Table } from 'dexie';
import { normalizeUrl, initialSources, initialTags, type Backup, type Settings, type Source, type Tag, type Title } from './library-types';
import { resolveTitles, type DuplicatePolicy } from './library-rules';
import { alignTagsWithCatalog, normalizeTagList, normalizeTagName, tagMatchKey } from './tag-utils';
import { selectBackupTypes } from './backup-selection';
export interface ImageRecord { ref: string; data: string }
export interface Snapshot { id?: number; label: string; createdAt: number; backup: Backup }
export class LibraryDB extends Dexie {
 releaseChecks!: Table<Check,string>; releases!: Table<Release,[string,string,string]>;
 titles!: Table<Title,string>; sources!: Table<Source,string>; tags!: Table<Tag,string>;
 images!: Table<ImageRecord,string>; settings!: Table<Settings,string>; snapshots!: Table<Snapshot,number>; metadata!: Table<{id:string;value:Record<string,unknown>},string>;
 constructor(name='manga-management') { // Keep this IndexedDB name: renaming it would hide every existing local library.
  super(name);
  this.version(1).stores({titles:'id,name,status,type,siteId,updatedAt,*tags,*tagIds',sources:'id,name,url',tags:'id,&name',images:'ref',settings:'id',snapshots:'++id,createdAt',metadata:'id'});
  this.version(2).stores({releaseChecks:'titleId',releases:'[titleId+source+id],titleId,foundAt'});
 }
}
let instance: LibraryDB | undefined;
export function getDB() { instance??=new LibraryDB(); return instance; }
/** Repairs stale/mixed-case catalogs even when an earlier migration was already marked complete. */
export async function normalizeStoredTags(db: LibraryDB) {
 const [stored,titles]=await Promise.all([db.tags.toArray(),db.titles.toArray()]);
 const references=new Map<string,number>();
 for(const title of titles)for(const id of title.tagIds??[])references.set(id,(references.get(id)??0)+1);
 const catalog=new Map<string,Tag>();
 function score(tag:Tag):number {
  // Preserve the IDs currently referenced by the most titles, then legacy built-in IDs.
  return (references.get(tag.id)??0)*1000 + (/^tag-\d+$/.test(tag.id)?10:0) + (tag.name===normalizeTagName(tag.name)?1:0);
 }
 for(const old of stored){
  const name=normalizeTagName(old.name),key=tagMatchKey(name);
  if(!key)continue;
  const preferred=catalog.get(key),candidate={id:old.id,name};
  if(!preferred || score(old)>score({...preferred,name:stored.find(t=>t.id===preferred.id)?.name??preferred.name})){
   catalog.set(key,candidate);
  }
 }
 const saved=[...catalog.values()];
 const names=saved.map(tag=>tag.name);
 const updated:Title[]=[];
 for(const title of titles){
  // Legacy title tags are kept, even if they are not in the catalog.
  // Do not silently promote them into new selectable tags.
  const tags=alignTagsWithCatalog(title.tags,names,true);
  const tagIds=tags.map(name=>catalog.get(tagMatchKey(name))?.id).filter((id):id is string=>!!id);
  const originalIds=title.tagIds??[];
  if(tags.length!==title.tags.length || tags.some((name,i)=>title.tags[i]!==name)
     || originalIds.length!==tagIds.length || tagIds.some((id,i)=>originalIds[i]!==id)){
    updated.push({...title,tags,tagIds});
  }
 }
 const needsCatalogRepair=stored.length!==saved.length || stored.some(tag=>{
  const canonical=catalog.get(tagMatchKey(tag.name));
  return !canonical||canonical.id!==tag.id||canonical.name!==tag.name;
 });
 if(needsCatalogRepair){
  await db.tags.clear();
  if(saved.length)await db.tags.bulkPut(saved);
 }
 if(updated.length)await db.titles.bulkPut(updated);
}
export async function initialize(db=getDB()) {
 await db.transaction('rw',db.settings,db.sources,db.tags, async()=>{
  if(!await db.settings.get('preferences')) {
   await db.settings.put({id:'preferences',layout:'grid',density:'comfortable',showMature:true,hideMatureCovers:true});
   const existingSources=new Set(await db.sources.toCollection().primaryKeys());
   await db.sources.bulkPut(initialSources.filter(s=>!existingSources.has(s.id)));
   const tags=await db.tags.toArray();
   await db.tags.bulkPut(initialTags.map((name,i)=>({id:`tag-${i}`,name})).filter(t=>!tags.some(old=>old.id===t.id||tagMatchKey(old.name)===tagMatchKey(t.name))));
  }
 });
 // Always check stored tag spelling and duplicates. Old import flags cannot hide them.
 await db.transaction('rw',db.settings,db.tags,db.titles, async()=>{
  await normalizeStoredTags(db);
  const pref=await db.settings.get('preferences');
  if(!pref?.['tagsLowercase']||!pref?.['tagAliasesV2']||!pref?.['catalogRepairV3'])
   await db.settings.update('preferences',{tagsLowercase:true,tagAliasesV2:true,catalogRepairV3:true});
 });
}
export async function exportLibrary(db=getDB()): Promise<Backup> {
 return db.transaction('r',[db.titles,db.sources,db.images,db.settings,db.tags,db.metadata],async()=>{
 const [titles,sources,images,settings,tags,metadata]=await Promise.all([db.titles.toArray(),db.sources.toArray(),db.images.toArray(),db.settings.get('preferences'),db.tags.toArray(),db.metadata.get('backup-extra')]);
 const inUse=new Set(titles.map(title=>title.coverRef).filter((ref):ref is string=>!!ref));
 return {...metadata?.value,app:'tomeki',version:1,exportedAt:new Date().toISOString(),titles,sources,settings:{...settings},tags,imgs:Object.fromEntries(images.filter(image=>inUse.has(image.ref)).map(i=>[i.ref,i.data]))};
 });
}
/** Partial exports load only referenced cover blobs, not every image in IndexedDB. */
export async function exportLibraryForTypes(selected:readonly string[]|null,db=getDB()):Promise<Backup> {
 if(selected===null)return exportLibrary(db);
 return db.transaction('r',[db.titles,db.sources,db.settings,db.tags,db.images],async()=>{
 const [allTitles,sources,settings,tags]=await Promise.all([
  db.titles.toArray(),db.sources.toArray(),db.settings.get('preferences'),db.tags.toArray(),
 ]);
 const allowed=new Set(selected);
 const titles=allTitles.filter(title=>allowed.has(title.type));
 const refs=[...new Set(titles.map(t=>t.coverRef).filter((ref):ref is string=>!!ref))];
 const images=await db.images.bulkGet(refs);
 const draft:Backup={
  app:'tomeki',version:1,exportedAt:new Date().toISOString(),titles,sources,
  settings:{...settings},tags,
  imgs:Object.fromEntries(images.filter((img):img is ImageRecord=>!!img).map(img=>[img.ref,img.data])),
 };
 return selectBackupTypes(draft,selected);
 });
}
/** Keep only the three most recent local recovery backups to limit storage use. */
export async function snapshot(label:string,db=getDB()) {
 const id=await db.snapshots.add({label,createdAt:Date.now(),backup:await exportLibrary(db)});
 await pruneSnapshots(3,db);
 return id;
}
/** Only explicit backup/restore import may register unknown tags. Normal saves use existing tags. */
export async function syncTags(titles:Title[],db=getDB(),allowNewTags=true) {
 const tags=await db.tags.toArray();
 const byKey=new Map(tags.map(tag=>[tagMatchKey(tag.name),tag]));
 for(const title of titles){
  const normalized=normalizeTagList(title.tags);
  const nextTags:string[]=[],nextIds:string[]=[];
  for(const raw of normalized){
   const key=tagMatchKey(raw);
   let tag=byKey.get(key);
   if(!tag&&allowNewTags){
    tag={id:crypto.randomUUID(),name:normalizeTagName(raw)};
    await db.tags.add(tag);
    byKey.set(key,tag);
   }
   // An unknown existing label remains on the title, but is NOT made a new catalog entry.
   nextTags.push(tag?.name??normalizeTagName(raw));
   if(tag)nextIds.push(tag.id);
  }
  title.tags=nextTags;
  title.tagIds=nextIds;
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
   while(occupied.has(ref) && (ref===originalRef || stored.get(ref)!==data || ref in backup.imgs))ref=`${originalRef}:import:${suffix++}`;
   occupied.add(ref);remapped.set(originalRef,ref);
  }
  return {ref,data};
 });
 const titles=backup.titles.map(t=>({...t,...(t.coverRef&&remapped.has(t.coverRef)?{coverRef:remapped.get(t.coverRef)}:{})}));
 return {titles,images,remappedRefs:new Set(remapped.values())};
}
function prepareImportSources(backup:Backup,stored:Source[]) {
 const sources=new Map(stored.map(s=>[s.id,s]));
 const reserved=new Set(backup.sources.map(s=>s.id));
 const replacements=new Map<string,string>();
 for(const source of backup.sources) {
  let id=source.id;
  const existing=sources.get(id);
  const url=normalizeUrl(source.url)??source.url;
  if(existing && (normalizeUrl(existing.url)??existing.url)!==url){
   let index=1;
   do { id=`${source.id}:import:${index++}`; }
   while(reserved.has(id) || (sources.has(id) && (normalizeUrl(sources.get(id)!.url)??sources.get(id)!.url)!==url));
   replacements.set(source.id,id);
  }
  if(!sources.has(id))sources.set(id,{...source,id});
 }
 return {...backup,sources:[...sources.values()],titles:backup.titles.map(t=>t.siteId&&replacements.has(t.siteId)?{...t,siteId:replacements.get(t.siteId)!}:t)};
}
export async function importLibrary(backup:Backup,policy:DuplicatePolicy,replace=false,db=getDB()) {
 return db.transaction('rw',[db.titles,db.sources,db.images,db.settings,db.tags,db.snapshots,db.metadata,db.releaseChecks,db.releases],async()=>{
  await snapshot(replace?'Before replacement':'Before import',db);
  const existing=replace?[]:await db.titles.toArray();
  const mapped=replace?backup:prepareImportSources(backup,await db.sources.toArray());
  const incoming=prepareImportCovers(mapped,existing,replace?[]:await db.images.toArray());
  const result=resolveTitles(incoming.titles,existing,policy);
  const usedCovers=new Set(result.titles.map(t=>t.coverRef));
  if(replace){await db.releaseChecks.clear();await db.releases.clear();await db.titles.clear();await db.images.clear();await db.sources.clear();await db.tags.clear();}
  for (const tag of backup.tags??[]) {
   const name=normalizeTagName(tag.name);
   if(!name || await db.tags.where('name').equals(name).first())continue;
   const occupied=await db.tags.get(tag.id);
   await db.tags.put({id:occupied?crypto.randomUUID():tag.id,name});
  }
  await syncTags(result.titles,db);
  await db.titles.bulkPut(result.titles);
  await normalizeStoredTags(db);
  await db.sources.bulkPut(mapped.sources);
  // Keep original blobs for other titles and Undo; only save remapped collisions that were accepted.
  await db.images.bulkPut(incoming.images.filter(image=>!incoming.remappedRefs.has(image.ref)||usedCovers.has(image.ref)));
  const old=await db.settings.get('preferences');
  await db.settings.put({layout:'grid',density:'comfortable',showMature:true,hideMatureCovers:true,...old,...backup.settings,id:'preferences',tagsLowercase:true,tagAliasesV2:true,lastImportAt:Date.now()});
  const {titles,sources,settings,imgs,tags,app,version,exportedAt,...extra}=backup;
  const previous=await db.metadata.get('backup-extra');await db.metadata.put({id:'backup-extra',value:{...previous?.value,...extra}});
  return {added:result.added,updated:result.updated,skipped:result.skipped};
 });
}
/** Merge only fields changed in this editor, against the latest committed record. */
export async function saveTitle(draft:Title, image?:string, db=getDB(), original?:Title) {
 return db.transaction('rw',[db.titles,db.images,db.tags],async()=>{
  const current=await db.titles.get(draft.id);
  const title=structuredClone(draft);
  if(original) {
   if(!current) throw new Error('This title was deleted while you were editing.');
   for(const key of new Set([...Object.keys(current),...Object.keys(original),...Object.keys(title)])) {
    if(key==='updatedAt')continue;
    const changed=JSON.stringify(original[key])!==JSON.stringify(draft[key]) || (key==='coverRef' && !!image);
    if(!changed) {
     if(key in current)title[key]=current[key];
     else delete title[key];
    } else if(JSON.stringify(current[key])!==JSON.stringify(original[key]) && JSON.stringify(current[key])!==JSON.stringify(draft[key])) {
     throw new Error('This title changed in another window. Reopen the editor to use the latest version.');
    }
   }
  }
  await syncTags([title],db,false);
  if(image) { title.coverRef=`custom:${title.id}:${crypto.randomUUID()}`;await db.images.put({ref:title.coverRef,data:image}); }
  await db.titles.put(title);
  return current;
 });
}
export async function deleteTitle(id:string,db=getDB()) {
 await db.transaction('rw',[db.titles,db.images,db.sources,db.tags,db.settings,db.snapshots,db.metadata,db.releaseChecks,db.releases],async()=>{await snapshot('Before deleting title',db);await db.titles.delete(id);await db.releaseChecks.delete(id);await db.releases.where('titleId').equals(id).delete();});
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
 await db.transaction('rw',[db.titles,db.images,db.sources,db.tags,db.settings,db.snapshots,db.metadata,db.releaseChecks,db.releases],async()=>{await snapshot('Before library reset',db);await db.releaseChecks.clear();await db.releases.clear();await db.titles.clear();await db.images.clear();});
}
export async function renameTag(id:string,name:string,db=getDB()) {
 const nextName=normalizeTagName(name);
 if(!nextName)throw new Error('Enter a tag name.');
 await db.transaction('rw',[db.tags,db.titles],async()=>{
  const old=await db.tags.get(id);if(!old)return;
  const duplicate=(await db.tags.toArray()).find(tag=>tag.id!==id&&tagMatchKey(tag.name)===tagMatchKey(nextName));
  if(duplicate)throw new Error('A tag with this name already exists.');
  await db.tags.put({id,name:nextName});
  const original=normalizeTagName(old.name);
  const updated=(await db.titles.toArray()).filter(title=>title.tags.some(tag=>tagMatchKey(tag)===tagMatchKey(original)))
   .map(title=>({...title,tags:normalizeTagList(title.tags.map(tag=>tagMatchKey(tag)===tagMatchKey(original)?nextName:tag))}));
  if(updated.length) {
   await syncTags(updated,db);
   await db.titles.bulkPut(updated);
  }
 });
}
/** Explicit, confirmed cleanup for unwanted old import tags. Undo via recovery snapshots. */
export async function deleteTagEverywhere(id:string,db=getDB()):Promise<number> {
 const target=await db.tags.get(id);
 if(!target)return 0;
 const key=tagMatchKey(target.name);
 return db.transaction('rw',[db.tags,db.titles,db.images,db.sources,db.settings,db.snapshots,db.metadata],async()=>{
  await snapshot('Before deleting tag '+target.name,db);
  const ids=(await db.tags.toArray()).filter(tag=>tagMatchKey(tag.name)===key).map(tag=>tag.id);
  await db.tags.bulkDelete(ids);
  const changed=(await db.titles.toArray())
   .filter(title=>title.tags.some(name=>tagMatchKey(name)===key))
   .map(title=>({...title,tags:title.tags.filter(name=>tagMatchKey(name)!==key)}));
  if(changed.length){
   await syncTags(changed,db,false);
   await db.titles.bulkPut(changed);
  }
  return changed.length;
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
