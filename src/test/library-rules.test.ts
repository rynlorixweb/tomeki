import 'fake-indexeddb/auto';
import { describe,it,expect,afterEach } from 'vitest';
import { LibraryDB,initialize,importLibrary,exportLibrary,deleteTitle } from '@/lib/library-db';
import { parseBackup,resolveTitles,changeProgress,filterTitles,defaultFilters } from '@/lib/library-rules';
import { emptyTitle,initialTags,safeUrl,type Backup } from '@/lib/library-types';
const databases:LibraryDB[]=[];
afterEach(async()=>{for(const db of databases)await db.delete();databases.length=0;});
function backup():Backup{return {app:'mangashelf',version:1,titles:[{...emptyTitle(),id:'original',name:'Test manga',mature:true,progress:{chap:10.5,ts:50},coverRef:'image:1',unknownMetadata:{keep:true}}],sources:[],settings:{},imgs:{'image:1':'/9j/AA=='}};}
describe('Library data protection',()=>{
 it('preserves decimal chapters and adds reading history',()=>{const t=changeProgress(emptyTitle(),10.5,100);expect(t.progress).toEqual({chap:10.5,ts:100});expect(t.history).toEqual([{ts:100,chap:10.5,kind:'read'}]);});
 it('decreasing chapters records an adjustment',()=>{const t=changeProgress({...emptyTitle(),progress:{chap:10.5,ts:0}},2,100);expect(t.history[0]?.kind).toBe('adjust');expect(t.progress?.chap).toBe(2);});
 it('rejects negative chapter progress',()=>expect(()=>changeProgress(emptyTitle(),-1)).toThrow());
 it('skip duplicates leaves the existing title untouched',()=>{const t=backup().titles.at(0);if(!t)throw new Error("Missing fixture");const result=resolveTitles([{...t,name:'Changed'}],[t],'skip');expect(result.skipped).toBe(1);expect(result.titles[0]?.name).toBe('Test manga');});
 it('updates original-ID matches while preserving unrelated fields',()=>{const t=backup().titles.at(0);if(!t)throw new Error("Missing fixture");const result=resolveTitles([{...t,name:'Changed'}],[{...t,otherField:42}],'update');expect(result.updated).toBe(1);expect(result.titles[0]?.['otherField']).toBe(42);});
 it('separate duplicates receive unique IDs',()=>{const t=backup().titles.at(0);if(!t)throw new Error("Missing fixture");const result=resolveTitles([t],[t],'separate');expect(result.titles).toHaveLength(2);expect(result.titles[1]?.id).not.toBe(t.id);});
 it('does not merge unrelated titles with identical names',()=>{const t=backup().titles.at(0);if(!t)throw new Error("Missing fixture");expect(resolveTitles([{...t,id:'other'}],[t],'skip').added).toBe(1);});
 it('invalid JSON cannot be imported',()=>expect(()=>parseBackup('{broken')).toThrow('not valid JSON'));
 it('malformed title records remain recoverable in exported metadata',()=>{const b=backup();const raw={...b,titles:[...b.titles,{id:'missing-name',extra:42}]};const result=parseBackup(JSON.stringify(raw));expect(result.rejected).toBe(1);expect(result.backup['rejectedImportRecords']).toEqual([{id:'missing-name',extra:42}]);});
 it('mature sources remain hidden even when a title flag is unset',()=>{const t={...emptyTitle(),siteId:'adult',mature:false};expect(filterTitles([t],defaultFilters,false,undefined,[{id:'adult',name:'Adult source',url:'https://example.com',enabled:true,adult:true,category:'Custom'}])).toHaveLength(0);});
 it('preserves unknown backup and title metadata',()=>{const b={...backup(),custom:{nested:true}};const p=parseBackup(JSON.stringify(b));expect(p.backup['custom']).toEqual({nested:true});expect(p.backup.titles[0]?.['unknownMetadata']).toEqual({keep:true});});
 it('mature titles are excluded when visibility is disabled',()=>expect(filterTitles(backup().titles,defaultFilters,false)).toHaveLength(0));
 it('combined filters require every selected tag',()=>{const original=backup().titles.at(0);if(!original)throw new Error('Missing fixture');const t={...original,tags:['Elf','Magic']};expect(filterTitles([t],{...defaultFilters,tags:['Elf','Magic'],type:'manga'},true)).toHaveLength(1);expect(filterTitles([t],{...defaultFilters,tags:['Elf','Horror']},true)).toHaveLength(0);});
 it('initial tags use normalized catalogue spellings',()=>{expect(initialTags).toContain('monster');expect(initialTags).toContain('publicuse');expect(initialTags).toContain('martial art');});
 it('external URLs cannot use executable protocols',()=>expect(safeUrl('javascript:alert(1)')).toBeUndefined());
 it('same site and same link counts as the same title whatever the URL spelling',()=>{
  const t={...emptyTitle(),id:'a',name:'Same manga',siteId:'nhentai',url:'https://nhentai.net/g/497386/'};
  for(const url of ['https://nhentai.net/g/497386','http://www.nhentai.net/g/497386/','https://nhentai.net/g/497386/#comments','https://nhentai.net/g/497386/?utm_source=share']) {
   expect(resolveTitles([{...t,id:'b',name:'Renamed',url}],[t],'skip').skipped).toBe(1);
  }
 });
 it('identical paths on different sites stay separate titles',()=>{
  const t={...emptyTitle(),id:'a',url:'https://nhentai.net/g/1'};
  const result=resolveTitles([{...t,id:'b',url:'https://toonily.com/g/1'}],[t],'skip');
  expect(result.skipped).toBe(0);expect(result.added).toBe(1);
 });
 it('import and export round-trip all records and create recovery snapshots',async()=>{
  const db=new LibraryDB(`test-${crypto.randomUUID()}`);databases.push(db);await initialize(db);const input=backup();await importLibrary(input,'skip',false,db);const output=await exportLibrary(db);expect(output.titles[0]?.id).toBe('original');expect(output.titles[0]?.progress?.chap).toBe(10.5);expect(output.titles[0]?.['unknownMetadata']).toEqual({keep:true});expect(output.imgs).toEqual(input.imgs);expect(await db.snapshots.count()).toBe(1);
  await deleteTitle('original',db);expect(await db.titles.count()).toBe(0);expect(await db.snapshots.count()).toBe(2);const snap=await db.snapshots.orderBy('createdAt').last();expect(snap?.backup.titles).toHaveLength(1);
 });
});

describe('backup app names', () => {
  it('accepts Tomeki, Manga Management and MangaShelf backups', () => {
    for (const app of ['tomeki', 'manga-management', 'mangashelf']) {
      expect(() => parseBackup(JSON.stringify({ ...backup(), app }))).not.toThrow();
    }
    expect(() => parseBackup(JSON.stringify({ ...backup(), app: 'other' }))).toThrow(/Unsupported backup/);
  });
});
