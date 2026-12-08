import { describe,it,expect } from 'vitest';
import {isTypeVisible,withVisibleTypes,emptyTitle} from '@/lib/library-types';
describe('library type switches',()=>{
 it('shows all types in existing libraries without type settings',()=>{
  for(const type of ['manga','manhwa','manhua','webtoon','doujinshi','other'])expect(isTypeVisible(type)).toBe(true);
 });
 it('hides only disabled types without removing titles or mutating data',()=>{
  const manga={...emptyTitle(),id:'a',type:'manga'};
  const adult={...emptyTitle(),id:'b',type:'webtoon'};
  const mystery={...emptyTitle(),id:'c',type:'custom'};
  const titles=[manga,adult,mystery];
  expect(withVisibleTypes(titles,{manga:false,webtoon:false}).map(t=>t.id)).toEqual(['c']);
  expect(titles).toHaveLength(3);
  expect(isTypeVisible('MANGA',{manga:false})).toBe(false);
  expect(isTypeVisible('unknown',{manga:false})).toBe(true);
 });
 it('supports disabling all known types and turning each back on',()=>{
  const hidden=Object.fromEntries(['manga','manhwa','manhua','webtoon','doujinshi','other'].map(t=>[t,false]));
  expect(withVisibleTypes([{type:'manga'},{type:'manhwa'}],hidden)).toEqual([]);
  expect(withVisibleTypes([{type:'manga'},{type:'manhwa'}],{...hidden,manhwa:true})).toEqual([{type:'manhwa'}]);
 });
});
