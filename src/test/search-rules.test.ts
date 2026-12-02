import { describe, expect, it } from 'vitest';
import { emptyTitle, initialSources, type Source } from '@/lib/library-types';
import { searchLibrary, searchableSources, sourceSearch } from '@/lib/search-rules';

describe('Quick search', () => {
 it('matches title names regardless of case and whitespace', () => {
  const title = {...emptyTitle(), name:'Solo Leveling'};
  expect(searchLibrary([title], [], true, ' SOLO   leveling ')).toEqual([title]);
 });
 it('matches alternative titles and authors', () => {
  const title = {...emptyTitle(), name:'Test', altNames:['Alternative Name'], author:'Jane Lee'};
  expect(searchLibrary([title], [], true, 'alternative')).toEqual([title]);
  expect(searchLibrary([title], [], true, 'jane')).toEqual([title]);
 });
 it('hides mature titles and titles attached to mature sources', () => {
  expect(searchLibrary([{...emptyTitle(),name:'Test',mature:true},{...emptyTitle(),name:'Test',siteId:'nhentai'}],initialSources,false,'test')).toEqual([]);
 });
 it('requires all search words', () => {
  expect(searchLibrary([{...emptyTitle(),name:'Solo Leveling'}],[],true,'solo other')).toEqual([]);
 });
 it('only offers enabled, visible sources with safe links', () => {
  const base:Source={id:'a',name:'A',url:'https://example.com',category:'Custom',adult:false,enabled:true};
  expect(searchableSources([base,{...base,id:'b',enabled:false},{...base,id:'c',adult:true},{...base,id:'d',url:'javascript:alert(1)'}],false)).toEqual([base]);
 });
 it('builds encoded direct MangaFire searches', () => {
  const source=initialSources.find(source=>source.id==='mangafire');
  if (!source) throw new Error('Missing source');
  const result=sourceSearch(source,'Solo & Leveling');
  expect(result?.externalSearch).toBe(false);
  expect(result?.url).toBe('https://mangafire.to/filter?keyword=Solo+%26+Leveling');
 });
 it('uses explicit site-scoped Google search for custom sources', () => {
  expect(sourceSearch({id:'custom',name:'Custom',url:'https://www.example.com/home/',category:'Custom',adult:false,enabled:true},'Solo Leveling')).toEqual({url:'https://www.google.com/search?q=site%3Aexample.com+Solo+Leveling',externalSearch:true});
 });
 it('does not generate links for blank queries or unsafe URLs', () => {
  const source=initialSources[0];
  if(!source)throw new Error('Missing source');
  expect(sourceSearch(source,' ')).toBeUndefined();
  expect(sourceSearch({...source,url:'javascript:alert(1)'},'test')).toBeUndefined();
 });
});