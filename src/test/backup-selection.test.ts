import 'fake-indexeddb/auto';
import { describe,it,expect } from 'vitest';
import { selectBackupTypes } from '@/lib/backup-selection';
import { exportLibrary, exportLibraryForTypes, LibraryDB } from '@/lib/library-db';
import { emptyTitle, type Backup, type Title } from '@/lib/library-types';
import { parseBackup } from '@/lib/library-rules';

const title=(id:string,type:string,coverRef:string,tags:string[],siteId:string):Title=>({
 ...emptyTitle(),id,name:id,type,coverRef,tags,siteId,
});
const base:Backup={
 app:'tomeki',version:1,settings:{layout:'grid'},exportedAt:'2026-12-09',
 titles:[
  title('manga','manga','cover-manga',['action'],'mangafire'),
  title('manhua','manhua','cover-manhua',['fantasy'],'asura'),
  title('adult','webtoon','cover-adult',['mature'],'toongod'),
 ],
 tags:[{id:'action',name:'action'},{id:'fantasy',name:'fantasy'},{id:'mature',name:'mature'}],
 sources:[
  {id:'mangafire',name:'MangaFire',url:'https://mangafire.to',category:'A',enabled:true,adult:false},
  {id:'asura',name:'Asura',url:'https://asurascans.com',category:'A',enabled:true,adult:false},
  {id:'toongod',name:'ToonGod',url:'https://toongod.org',category:'A',enabled:true,adult:true},
 ],
 imgs:{'cover-manga':'data:image/png;base64,YQ==','cover-manhua':'data:image/png;base64,Yg==','cover-adult':'data:image/png;base64,Yw=='},
 originalUnknown:{notForSubset:true},
};

describe('selective library backups',()=>{
 it('exports only checked types plus their covers, source records and tags',()=>{
  const selected=selectBackupTypes(base,['manga','manhua']);
  expect(selected.titles.map(t=>t.type)).toEqual(['manga','manhua']);
  expect(Object.keys(selected.imgs)).toEqual(['cover-manga','cover-manhua']);
  expect(selected.sources.map(s=>s.id)).toEqual(['mangafire','asura']);
  expect(selected.tags?.map(t=>t.name)).toEqual(['action','fantasy']);
  expect(selected['originalUnknown']).toBeUndefined();
  expect(parseBackup(JSON.stringify(selected)).backup.titles).toHaveLength(2);
  expect(base.titles).toHaveLength(3);
  expect(Object.keys(base.imgs)).toHaveLength(3);
 });
 it('reads only selected covers from the database and omits unused images',async()=>{
  const db=new LibraryDB('selective-backup-'+crypto.randomUUID());
  try{
   await db.titles.bulkPut(base.titles);
   await db.sources.bulkPut(base.sources);
   await db.tags.bulkPut(base.tags??[]);
   await db.images.bulkPut([
    ...Object.entries(base.imgs).map(([ref,data])=>({ref,data})),
    {ref:'unused-old-cover',data:'data:image/png;base64,Zg=='},
   ]);
   const partial=await exportLibraryForTypes(['manga','manhua'],db);
   expect(partial.titles).toHaveLength(2);
   expect(Object.keys(partial.imgs).sort()).toEqual(['cover-manga','cover-manhua']);
   expect(partial.sources.map(source=>source.id).sort()).toEqual(['asura','mangafire']);
   expect(partial.tags?.map(tag=>tag.name)).toEqual(['action','fantasy']);
   const all=await exportLibrary(db);
   expect(Object.keys(all.imgs).sort()).toEqual(['cover-adult','cover-manga','cover-manhua']);
   expect((await db.images.toArray())).toHaveLength(4); // An export never deletes the original data.
  }finally{await db.delete();}
 });
 it('recognizes Adult Manhwa by its stable webtoon type',()=>{
  expect(selectBackupTypes(base,['webtoon']).titles.map(t=>t.id)).toEqual(['adult']);
  expect(selectBackupTypes(base,[]).titles).toEqual([]);
 });
});