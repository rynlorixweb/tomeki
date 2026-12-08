import { describe, expect, it } from 'vitest';
import { applyGalleryMetadata, nhentaiGalleryId, parseGalleryMetadata } from '@/lib/nhentai-metadata';
import { applyGuess, parseLink } from '@/lib/link-import';
import { emptyTitle, initialSources } from '@/lib/library-types';

const raw = {
  id: 704026,
  title: { english:'[Circle (Artist)] Example Doujin [English]', japanese:'Japanese title' },
  cover: { path:'/galleries/654321/cover.jpg',width:400,height:600 },
  tags: [
    {type:'artist',name:'Example Artist'},
    {type:'tag',name:'big breasts'},
    {type:'tag',name:'squirting'},
    {type:'tag',name:'big breasts'},
    {type:'language',name:'english'},
    {type:'group',name:'Circle'},
  ],
  media_id:'654321',
  num_pages:18,
};

describe('nhentai gallery metadata',()=>{
  it('accepts only genuine gallery URLs, not similar or external domains',()=>{
    expect(nhentaiGalleryId('https://nhentai.net/g/704026/')).toBe('704026');
    expect(nhentaiGalleryId('https://www.nhentai.net/g/704026/1/')).toBe('704026');
    expect(nhentaiGalleryId('https://nhentai.net.evil.test/g/704026/')).toBeUndefined();
    expect(nhentaiGalleryId('https://nhentai.net/search/?q=704026')).toBeUndefined();
    expect(nhentaiGalleryId('https://nhentai.net/g/not-a-number/')).toBeUndefined();
    expect(nhentaiGalleryId('javascript:alert(1)')).toBeUndefined();
  });
  it('parses official gallery fields without mistaking the page count for chapter count',()=>{
    const details=parseGalleryMetadata({result:raw},'704026')!;
    expect(details).toMatchObject({
      id:'704026',
      url:'https://nhentai.net/g/704026/',
      chapterUrl:'https://nhentai.net/g/704026/1/',
      name:'Example Doujin',
      author:'Example Artist',
      tags:['big breasts','squirting'],
      lang:'en',
      coverUrl:'https://t.nhentai.net/galleries/654321/cover.jpg',
    });
    const base=applyGuess(emptyTitle(),parseLink('https://nhentai.net/g/704026/',initialSources)!);
    const result=applyGalleryMetadata(base,details);
    expect(result.name).toBe('Example Doujin');
    expect(result.author).toBe('Example Artist');
    expect(result.coverUrl).toBe(details.coverUrl);
    expect(result.tags).toEqual([]); // no catalogue was supplied
    expect(applyGalleryMetadata(base,details,['Big Breasts']).tags).toEqual(['big breasts']);
    expect(applyGalleryMetadata(base,details,['BIG BREASTS','Squirting']).tags).toEqual(['big breasts','squirting']);
    expect(result.altNames).toEqual(['704026']);
    expect(result.chapterLinks).toHaveLength(1);
    expect(result.latest?.chap).toBe(1);
  });
  it('rejects absent/mismatched IDs and missing titles',()=>{
    expect(parseGalleryMetadata({...raw,id:5},'704026')).toBeUndefined();
    expect(parseGalleryMetadata({...raw,title:{}},'704026')).toBeUndefined();
    expect(parseGalleryMetadata({},'704026')).toBeUndefined();
  });
  it('does not overwrite edited form fields, duplicate tags, or attach details to a different gallery',()=>{
    const details=parseGalleryMetadata(raw,'704026')!;
    const base=applyGuess({...emptyTitle(),name:'My name',author:'My artist',tags:['Big Breasts'],coverUrl:'https://images.example/cover.jpg'},parseLink('https://nhentai.net/g/704026/',initialSources)!);
    const result=applyGalleryMetadata(base,details);
    expect(result.name).toBe('My name');
    expect(result.author).toBe('My artist');
    expect(result.tags).toEqual(['big breasts']);
    expect(result.coverUrl).toBe('https://images.example/cover.jpg');
    expect(applyGalleryMetadata(result,details).chapterLinks).toHaveLength(1);
    expect(applyGalleryMetadata(result,details).altNames).toEqual(['704026']);
    expect(applyGalleryMetadata({...base,altNames:['Another Title']},details).altNames).toEqual(['Another Title','704026']);
    const other={...base,url:'https://nhentai.net/g/700000/'};
    expect(applyGalleryMetadata(other,details)).toBe(other);
  });
});
