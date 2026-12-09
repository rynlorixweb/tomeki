import { describe,it,expect } from 'vitest';
import { convertMoeLibrary,isMoeLibrary } from '@/lib/moe-library';
import { initialSources } from '@/lib/library-types';
import { parseBackup } from '@/lib/library-rules';

const original={
 version:1,
 entries:[
  {id:'one',siteId:'toonily2',folder:1,name:'Reading title',slug:'reading-title',img:'local:1.webp',tags:[3,40],cLang:'en',score:8,
   progress:{chap:4,slug:'chapter-4',ts:100},next:{chap:5,slug:'chapter-5'},latest:{chap:9,ts:200},createTs:30,ts:300},
  {id:'paused',siteId:'toongod',folder:2,name:'Paused title',slug:'paused-title',img:'local:2.webp',tags:[3]},
  {id:'plan',siteId:'toonily2',folder:3,name:'Planned title',slug:'planned-title'},
  {id:'finished',siteId:'toongod',folder:4,name:'Completed title',slug:'completed-title'},
  {id:'dropped',siteId:'toongod',folder:5,name:'Dropped title',slug:'dropped-title'},
 ],
 imgs:{'local:1.webp':'UklGdGVzdA==','local:2.webp':'UklGdGVzdDI='},
};
describe('MoeLibrary JSON imports',()=>{
 it('detects the format without treating normal Tomeki backups as MoeLibrary',()=>{
  expect(isMoeLibrary(original)).toBe(true);
  expect(isMoeLibrary({app:'tomeki',version:1,titles:[],imgs:{}})).toBe(false);
  expect(isMoeLibrary({version:1,entries:{},imgs:{}})).toBe(false);
 });
 it('maps Paused to Dropped and Dropped to On Hold, and preserves progress and covers',()=>{
  const backup=convertMoeLibrary(original,initialSources);
  expect(backup.titles.map(t=>t.status)).toEqual(['reading','dropped','plan','completed','on_hold']);
  expect(backup.titles[0]).toMatchObject({
   name:'Reading title',siteId:'toonily2',type:'webtoon',mature:true,rating:8,
   progress:{chap:4,ts:100},latest:{chap:9,ts:200},
   moeTagIds:[3,40],coverRef:'moe:local:1.webp',
  });
  expect(backup.titles[0]?.chapterLinks).toEqual([
   {id:'moe-read-4',chap:4,url:'https://toonily.com/serie/reading-title/chapter-4',read:true,readAt:100},
   {id:'moe-next-5',chap:5,url:'https://toonily.com/serie/reading-title/chapter-5',read:false},
  ]);
  expect(backup.imgs['moe:local:1.webp']).toBe('data:image/webp;base64,UklGdGVzdA==');
  expect(Object.keys(backup.imgs)).toHaveLength(2);
  expect(backup.titles[0]?.tags).toEqual([]); // Numeric tag IDs are not label names.
  const parsed=parseBackup(JSON.stringify(backup));
  expect(parsed.rejected).toBe(0);
  expect(parsed.backup.titles).toHaveLength(5);
  expect(parsed.backup.imgs['moe:local:1.webp']).toContain('data:image/webp;base64');
 });
 it('keeps stable title IDs across imports and rejects invalid format',()=>{
  const first=convertMoeLibrary(original,initialSources);
  const again=convertMoeLibrary(original,initialSources);
  expect(first.titles.map(t=>t.id)).toEqual(again.titles.map(t=>t.id));
  expect(()=>convertMoeLibrary({entries:[],version:1,imgs:{}},initialSources)).toThrow('No titles');
  expect(()=>convertMoeLibrary({version:2,entries:[],imgs:{}},initialSources)).toThrow('Invalid MoeLibrary');
 });
});