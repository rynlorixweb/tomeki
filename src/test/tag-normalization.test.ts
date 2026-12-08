import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { exportLibrary, importLibrary, initialize, LibraryDB, renameTag, saveTitle, snapshot } from '@/lib/library-db';
import { emptyTitle, type Backup, type Title } from '@/lib/library-types';
import { matchExistingTags, normalizeTagList, normalizeTagName } from '@/lib/tag-utils';

const databases: LibraryDB[] = [];
function database() {
 const db=new LibraryDB(`tag-normalization-${crypto.randomUUID()}`);
 databases.push(db);
 return db;
}
function title(id:string,tags:string[]):Title {
 return {...emptyTitle(),id,name:id,tags,notes:'keep existing notes',history:[{ts:500,chap:2,kind:'read'}]};
}
afterEach(async()=>{for(const db of databases)await db.delete();databases.length=0;});

describe('tag normalization and matching',()=>{
 it('lowercases, trims, deduplicates, and matches only catalogue entries',()=>{
  expect(normalizeTagName('  BIG   Breasts ')).toBe('big breasts');
  expect(normalizeTagList(['Big Breasts','big breasts','  ELF  ','elf',''])).toEqual(['big breasts','elf']);
  expect(matchExistingTags(['Big Breasts','DARK SKIN','elf','nonexistent','big_breasts','Unknown'],['Big Breasts','Dark-Skin','Elf'])).toEqual(['big breasts','dark-skin','elf']);
  expect(matchExistingTags(['anything'],[])).toEqual([]);
 });
 it('migrates an existing library of 400 titles, merging mixed-case tags without losing IDs or history',async()=>{
  const db=database();
  await db.settings.put({id:'preferences',layout:'grid',density:'comfortable',showMature:true,hideMatureCovers:true});
  await db.tags.bulkPut([{id:'elf-id',name:'Elf'},{id:'capital-id',name:'Big Breasts'},{id:'lower-id',name:'big breasts'},{id:'skin-id',name:'Dark Skin'}]);
  const existing=Array.from({length:400},(_,i)=>title(`book-${i}`,i%2===0?['Elf','Big Breasts','big breasts']:['ELF','Dark Skin']));
  await db.titles.bulkPut(existing);
  await initialize(db);
  const actual=await db.titles.toArray();
  expect(actual).toHaveLength(400);
  for(const item of actual) {
   expect(item.notes).toBe('keep existing notes');
   expect(item.history).toEqual([{ts:500,chap:2,kind:'read'}]);
   expect(item.tags[0]).toBe('elf');
   expect(item.tags).toHaveLength(2);
   expect(item.tagIds?.[0]).toBe('elf-id');
   if(item.tags[1]==='big breasts')expect(item.tagIds?.[1]).toBe('lower-id');
  }
  const catalog=await db.tags.toArray();
  expect(catalog.map(t=>t.name).sort()).toEqual(['big breasts','dark skin','elf']);
  expect(await db.settings.get('preferences')).toMatchObject({tagsLowercase:true});
  const before=await db.titles.toArray();
  await initialize(db);
  expect(await db.titles.toArray()).toEqual(before);
 });
 it('preserves a title-only tag even when its catalogue entry was missing',async()=>{
  const db=database();
  await db.settings.put({id:'preferences',layout:'grid',density:'comfortable',showMature:true,hideMatureCovers:true});
  await db.titles.put(title('orphan',['Rare Custom Tag']));
  await initialize(db);
  const restored=await db.titles.get('orphan');
  expect(restored?.tags).toEqual(['rare custom tag']);
  const linked=await db.tags.where('name').equals('rare custom tag').first();
  expect(linked).toBeDefined();
  expect(restored?.tagIds).toEqual([linked?.id]);
 });
 it('keeps new and imported tags lowercase, including legacy backup tags',async()=>{
  const db=database();
  await initialize(db);
  const saved=title('new',['Elf','  BIG Breasts ','elf']);
  await saveTitle(saved,undefined,db);
  expect((await db.titles.get('new'))?.tags).toEqual(['elf','big breasts']);
  const backup:Backup={app:'tomeki',version:1,titles:[title('imported',['CUSTOM','Elf','custom'])],sources:[],imgs:{},settings:{},tags:[{id:'custom-id',name:'Custom'},{id:'custom-copy',name:'CUSTOM'}]};
  await importLibrary(backup,'skip',false,db);
  const imported=await db.titles.get('imported');
  expect(imported?.tags).toEqual(['custom','elf']);
  expect(imported?.tagIds?.length).toBe(2);
  expect((await db.tags.toArray()).filter(tag=>tag.name==='custom')).toHaveLength(1);
  expect((await exportLibrary(db)).titles.find(t=>t.id==='imported')?.tags).toEqual(['custom','elf']);
 });
 it('merges the legacy monters typo into monster, even after lowercase migration',async()=>{
  const db=database();
  await db.settings.put({id:'preferences',layout:'grid',density:'comfortable',showMature:true,hideMatureCovers:true,tagsLowercase:true});
  await db.tags.bulkPut([{id:'misspelled',name:'monters'},{id:'correct',name:'monster'}]);
  const original=title('old',['Monters','Monster']);
  await db.titles.put({...original,tagIds:['misspelled','correct']});
  await initialize(db);
  expect((await db.titles.get('old'))?.tags).toEqual(['monster']);
  expect((await db.titles.get('old'))?.tagIds).toEqual(['correct']);
  expect(await db.tags.toArray()).toEqual([{id:'correct',name:'monster'}]);
  expect((await db.settings.get('preferences'))?.tagAliasesV2).toBe(true);
  expect(normalizeTagName('  MONTERS  ')).toBe('monster');
 });
 it('keeps the last three recovery snapshots instead of filling browser storage',async()=>{
  const db=database();await initialize(db);
  for(let i=1;i<=5;i++) {
   await snapshot(`Before edit ${i}`,db);
   // Distinct timestamp order is not required for this check; primary keys break ties.
  }
  const saved=await db.snapshots.toArray();
  expect(saved).toHaveLength(3);
  expect(saved.map(s=>s.label).sort()).toEqual(['Before edit 3','Before edit 4','Before edit 5']);
 });
 it('lowercases renamed tags and preserves linked titles',async()=>{
  const db=database();await initialize(db);
  const original=title('renamed',['Elf','Magic']);
  await saveTitle(original,undefined,db);
  const elf=(await db.tags.where('name').equals('elf').first())!;
  await renameTag(elf.id,'  Fantasy Adventure ',db);
  const stored=await db.titles.get('renamed');
  expect(stored?.tags).toEqual(['fantasy adventure','magic']);
  expect(stored?.tagIds).toContain(elf.id);
  expect((await db.tags.get(elf.id))?.name).toBe('fantasy adventure');
 });
});
