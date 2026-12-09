import { describe, expect, it } from 'vitest';
import {
 chapterUrlPattern, chapterNumberFromUrl, isNhentaiGallery,
 mergeChapterDrafts, prepareChapterRange, preparePastedChapters,
} from '@/lib/chapter-bulk';
import { emptyTitle, type ChapterLink } from '@/lib/library-types';
import { parseBackup } from '@/lib/library-rules';

const asura='https://asurascans.com/comics/my-title/chapter/105';
const drake='https://drakecomic.net/series/comic/my-title/chapter/130';
const thunder='https://en-thunderscans.com/comics/my-title/chapter-77/';
const makeIds=()=>{let i=0;return ()=> 'chapter-'+(++i);};

describe('chapter bulk editor',()=>{
 it('adds thirty chapter numbers at once even without a chapter URL',()=>{
  const prepared=prepareChapterRange(1,30);
  expect(prepared.error).toBeUndefined();
  expect(prepared.linked).toBe(0);
  expect(prepared.drafts).toHaveLength(30);
  expect(prepared.drafts[0]).toEqual({chap:1});
  expect(prepared.drafts[29]).toEqual({chap:30});
  const saved=mergeChapterDrafts([],prepared.drafts,'en',makeIds());
  expect(saved.added).toBe(30);
  expect(saved.chapters).toHaveLength(30);
  expect(saved.chapters.every(link=>link.url===undefined&&link.read===undefined)).toBe(true);
 });
 it('generates explicitly numbered chapter links from a single real example',()=>{
  expect(chapterUrlPattern(asura)?.example).toBe(105);
  const r=prepareChapterRange(103,105,asura);
  expect(r.linked).toBe(3);
  expect(r.drafts.map(c=>c.url)).toEqual([
   'https://asurascans.com/comics/my-title/chapter/103',
   'https://asurascans.com/comics/my-title/chapter/104',
   'https://asurascans.com/comics/my-title/chapter/105',
  ]);
  expect(prepareChapterRange(1,2,drake).drafts.map(c=>c.url)).toEqual([
   'https://drakecomic.net/series/comic/my-title/chapter/1',
   'https://drakecomic.net/series/comic/my-title/chapter/2',
  ]);
  expect(prepareChapterRange(76,77,thunder).drafts.map(c=>c.url)).toEqual([
   'https://en-thunderscans.com/comics/my-title/chapter-76/',
   'https://en-thunderscans.com/comics/my-title/chapter-77/',
  ]);
  expect(prepareChapterRange(1,2,'https://example.com/chap-003?lang=en').drafts.map(c=>c.url)).toEqual([
   'https://example.com/chap-001?lang=en','https://example.com/chap-002?lang=en',
  ]);
 });
 it('accepts an explicit URL template or numeric chapter query parameter',()=>{
  const manual=prepareChapterRange(1,3,'https://example.com/series/story/chapter/{chapter}');
  expect(manual.drafts.map(c=>c.url)).toEqual([
   'https://example.com/series/story/chapter/1',
   'https://example.com/series/story/chapter/2',
   'https://example.com/series/story/chapter/3',
  ]);
  const query=prepareChapterRange(3,4,'https://example.com/reader?chapter=70&lang=ja');
  expect(query.drafts.map(c=>c.url)).toEqual([
   'https://example.com/reader?chapter=3&lang=ja',
   'https://example.com/reader?chapter=4&lang=ja',
  ]);
  expect(chapterNumberFromUrl('https://example.com/series/chapter/30')).toBe(30);
 });
 it('refuses to invent URLs for randomized or opaque chapter IDs',()=>{
  const mangafire='https://mangafire.to/title/abc/chapter/j435n23';
  const mangadex='https://mangadex.org/chapter/3b999f4a-0b7f-4aef-a849-cd86e31c4b57';
  expect(chapterUrlPattern(mangafire)).toBeUndefined();
  expect(chapterUrlPattern(mangadex)).toBeUndefined();
  expect(chapterUrlPattern('https://example.org/chapter/103/page/2')).toBeUndefined();
  expect(prepareChapterRange(1,30,mangafire).error).toMatch(/reusable chapter number/);
  expect(prepareChapterRange(1,30,'https://asurascans.com/comics/my-title').error).toMatch(/reusable chapter number/);
  expect(prepareChapterRange(1,30).drafts[0]?.url).toBeUndefined();
 });
 it('keeps nhentai gallery links out of bulk chapter entry',()=>{
  const gallery='https://nhentai.net/g/704026/1/';
  expect(isNhentaiGallery(gallery)).toBe(true);
  expect(chapterUrlPattern(gallery)).toBeUndefined();
  expect(prepareChapterRange(1,15,gallery).error).toMatch(/individually under Single/);
  const paste=preparePastedChapters(gallery+'\nhttps://example.com/chapter/2',1);
  expect(paste.drafts).toHaveLength(1);
  expect(paste.ignored).toBe(1);
 });
 it('parses a batch of labelled, markdown, numeric and opaque links without changing the label',()=>{
  const lines=[
   'Chapter 3 | https://example.com/series/chapter/3',
   '[Chapter 4.5](https://example.com/series/chapter/4.5)',
   'https://mangafire.to/title/abc/chapter/hash001',
   'https://mangafire.to/title/abc/chapter/hash002',
   'not a URL',
  ].join('\n');
  const result=preparePastedChapters(lines,10,'ja');
  expect(result.drafts.map(v=>v.chap)).toEqual([3,4.5,10,11]);
  expect(result.drafts[0]?.lang).toBe('ja');
  expect(result.ignored).toBe(1);
  expect(result.linked).toBe(4);
 });
 it('keeps existing read flags, bookmarks, IDs and exact URLs when filling blanks',()=>{
  const original:ChapterLink[]=[
   {id:'old-1',chap:1,read:true,bookmarked:true,readAt:12345,importedInfo:'keep this'},
   {id:'old-2',chap:2,url:'https://example.com/original/2',read:false},
  ];
  const add=prepareChapterRange(1,3,'https://example.com/chapter/10').drafts;
  const merged=mergeChapterDrafts(original,add,'en',makeIds());
  expect(merged).toMatchObject({added:1,linked:1,skipped:1});
  expect(merged.chapters[0]).toEqual({
   ...original[0],url:'https://example.com/chapter/1',
  });
  expect(merged.chapters[1]).toEqual(original[1]);
  expect(merged.chapters[2]).toMatchObject({chap:3,url:'https://example.com/chapter/3'});
  expect(mergeChapterDrafts(merged.chapters,add,'en',makeIds()).added).toBe(0);
 });
 it('deduplicates repeated links and chapter numbers, but respects different languages',()=>{
  const one:ChapterLink={id:'en-1',chap:1,url:'https://example.com/episode/1',lang:'en'};
  const same=preparePastedChapters('Chapter 1 | https://example.com/episode/1\nChapter 1 | https://example.com/episode/1',1);
  expect(mergeChapterDrafts([one],same.drafts,'en',makeIds())).toMatchObject({added:0,skipped:2});
  const multi=prepareChapterRange(1,2,'https://example.org/episode/2','ja');
  expect(mergeChapterDrafts([one],multi.drafts,'en',makeIds()).added).toBe(2);
 });
 it('refuses invalid or oversized input',()=>{
  expect(prepareChapterRange(30,1).error).toMatch(/valid/);
  expect(prepareChapterRange(1,501).error).toMatch(/500/);
  expect(preparePastedChapters('https://example.com/chapter/1',-1).error).toMatch(/valid/);
  expect(preparePastedChapters(Array.from({length:501},()=>asura).join('\n'),1).error).toMatch(/500/);
 });
 it('round-trips the resulting chapter inventory without losing unrelated title details',()=>{
  const title={...emptyTitle(),name:'Keep my details',status:'reading',rating:9,progress:{chap:13,ts:100},
   latest:{chap:30,ts:110},history:[{ts:90,chap:12,kind:'read'}]};
  const added=mergeChapterDrafts([],prepareChapterRange(1,30).drafts,'en',makeIds());
  const updated={...title,chapterLinks:added.chapters};
  const parsed=parseBackup(JSON.stringify({
   app:'tomeki',version:1,titles:[updated],sources:[],settings:{},tags:[],imgs:{},
  }));
  expect(parsed.rejected).toBe(0);
  expect(parsed.backup.titles[0]).toMatchObject({
   name:'Keep my details',status:'reading',rating:9,progress:{chap:13,ts:100},
  });
  expect(parsed.backup.titles[0]?.chapterLinks).toHaveLength(30);
  expect(parsed.backup.titles[0]?.history).toEqual(title.history);
 });
 it('accepts many links on one line and avoids chapter numbers already present in the paste',()=>{
  const links=Array.from({length:35},(_,i)=>`https://example.com/reader/opaque-${i}`);
  const input=[...links,'https://example.com/chapter/2'].join(' ');
  const {drafts}=preparePastedChapters(input,1);
  expect(drafts).toHaveLength(36);
  expect(drafts.slice(0,3).map(draft=>draft.chap)).toEqual([1,3,4]);
  expect(drafts.at(-1)).toMatchObject({chap:2,url:'https://example.com/chapter/2'});
 });
});
