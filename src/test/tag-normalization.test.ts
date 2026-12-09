import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { exportLibrary, importLibrary, initialize, LibraryDB, renameTag, saveTitle, snapshot, deleteTagEverywhere } from '@/lib/library-db';
import { emptyTitle, type Backup, type Title } from '@/lib/library-types';
import { alignTagsWithCatalog, matchExistingTags, normalizeTagList, normalizeTagName, uniqueCatalogTags } from '@/lib/tag-utils';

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
 it('shows only one lowercase chip for case variants and honors the backed-up catalog',()=>{
  const catalog=uniqueCatalogTags([
   {id:'old-auto',name:'big breasts'},
   {id:'tag-3',name:'Big Breasts'},
   {id:'tag-29',name:'Milf'},
   {id:'second-auto',name:'milf'},
  ]);
  expect(catalog).toEqual([{id:'tag-3',name:'big breasts'},{id:'tag-29',name:'milf'}]);
  const names=catalog.map(tag=>tag.name);
  expect(matchExistingTags(['Big Breasts','big breasts','MILF','nakadashi','glasses','big penis'],names)).toEqual(['big breasts','milf']);
  expect(alignTagsWithCatalog(['Big Breasts','big breasts','MILF','nakadashi'],names,false)).toEqual(['big breasts','milf']);
  expect(alignTagsWithCatalog(['Big Breasts','big breasts','MILF','nakadashi'],names,true)).toEqual(['big breasts','milf','nakadashi']);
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
 it('preserves old title-only tags without promoting them into the catalog',async()=>{
  const db=database();
  await db.settings.put({id:'preferences',layout:'grid',density:'comfortable',showMature:true,hideMatureCovers:true, tagsLowercase:true,tagAliasesV2:true,catalogRepairV3:true});
  await db.titles.put(title('orphan',['Rare Custom Tag']));
  await initialize(db);
  expect((await db.titles.get('orphan'))?.tags).toEqual(['rare custom tag']);
  expect(await db.tags.where('name').equals('rare custom tag').first()).toBeUndefined();
 });
 it('merges duplicate capitalized and lowercase tags even when migration flags are already set',async()=>{
  const db=database();
  await db.settings.put({id:'preferences',layout:'grid',density:'comfortable',showMature:true,hideMatureCovers:true,tagsLowercase:true,tagAliasesV2:true,catalogRepairV3:true});
  await db.tags.bulkPut([{id:'tag-3',name:'Big Breasts'},{id:'auto-duplicate',name:'big breasts'},{id:'tag-29',name:'Milf'},{id:'auto-milf',name:'milf'}]);
  const prior=title('legacy',['Big Breasts','big breasts','Milf','milf']);
  await db.titles.put({...prior,tagIds:['tag-3','auto-duplicate','tag-29','auto-milf']});
  await initialize(db);
  expect((await db.tags.toArray()).map(tag=>tag.name).sort()).toEqual(['big breasts','milf']);
  expect((await db.titles.get('legacy'))?.tags).toEqual(['big breasts','milf']);
  expect((await db.titles.get('legacy'))?.tagIds).toEqual(['tag-3','tag-29']);
  await initialize(db);
  expect((await db.tags.toArray())).toHaveLength(2);
 });
 it('never creates unknown catalog tags while saving a title, but preserves explicit backup tags',async()=>{
  const db=database();await initialize(db);
  const current=(await db.tags.toArray()).length;
  await saveTitle(title('new',['Big Breasts','nakadashi','GLASSES']),undefined,db);
  expect((await db.tags.toArray()).length).toBe(current);
  expect((await db.titles.get('new'))?.tags).toEqual(['big breasts','nakadashi','glasses']);
  expect((await db.titles.get('new'))?.tagIds).toHaveLength(1);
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
  expect((await db.settings.get('preferences'))?.['tagAliasesV2']).toBe(true);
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
 it('rejects renaming a tag to a different-cased alias of an existing tag',async()=>{
  const db=database();await initialize(db);
  const tags=await db.tags.toArray();
  const other=tags.find(t=>t.name==='elf')!;
  await expect(renameTag(other.id,'Big_Breasts',db)).rejects.toThrow('already exists');
 });
 it('removes a previously auto-created tag from all titles after confirmation and creates a restore snapshot',async()=>{
  const db=database();await initialize(db);
  const unwanted={id:'auto-extra',name:'nakadashi'};
  await db.tags.add(unwanted);
  await saveTitle(title('a',['Big Breasts','nakadashi']),undefined,db);
  await saveTitle(title('b',['nakadashi','Milf']),undefined,db);
  const affected=await deleteTagEverywhere(unwanted.id,db);
  expect(affected).toBe(2);
  expect(await db.tags.get(unwanted.id)).toBeUndefined();
  expect((await db.titles.get('a'))?.tags).toEqual(['big breasts']);
  expect((await db.titles.get('b'))?.tags).toEqual(['milf']);
  expect((await db.snapshots.count())).toBe(1);
  expect((await db.snapshots.toArray())[0]?.backup.titles).toHaveLength(2);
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
