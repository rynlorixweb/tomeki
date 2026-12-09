import { safeUrl, sortChapterLinks, type ChapterLink } from './library-types';

/** The import affects chapter inventory only, never a title's reading history or progress. */
export type ChapterDraft = Pick<ChapterLink, 'chap' | 'label' | 'url' | 'lang'>;
export interface PreparedChapters {
 drafts: ChapterDraft[];
 linked: number;
 error?: string;
 ignored?: number;
}
export interface MergeChaptersResult {
 chapters: ChapterLink[];
 added: number;
 linked: number;
 skipped: number;
}
export const MAX_BULK_CHAPTERS = 500;
const NUMBER = /\d+(?:\.\d+)?/.source;
const NAMED_PART = new RegExp('(?:^|/)(?:chap(?:ter)?s?|ch|episodes?|ep)/('+NUMBER+')(?=/?$)', 'i');
const INLINE_PART = new RegExp('(?:^|[-_/])(?:chap(?:ter)?s?|ch|episodes?|ep)[-_.]?('+NUMBER+')(?=/?$)', 'i');
const WORD_NUMBER = /\b(?:chapter|chap|ch|episode|ep)\s*[.#:_ -]*\s*(\d+(?:\.\d+)?)/i;

export function isNhentaiGallery(value?:string):boolean {
 const safe=safeUrl(value);
 if(!safe)return false;
 const url=new URL(safe);
 return url.hostname.replace(/^www\./i,'').toLowerCase()==='nhentai.net'
  && /^\/g\/\d+(?:\/\d+)?\/?$/.test(url.pathname);
}
type ChapterPattern = {example?:number;urlFor:(n:number)=>string};
function matchedPart(path:string):RegExpExecArray|null {
 return NAMED_PART.exec(path)??INLINE_PART.exec(path);
}
/** Never guess links from IDs without an explicit chapter number in the URL. */
export function chapterUrlPattern(raw:string):ChapterPattern|undefined {
 const input=raw.trim();
 if(!input)return undefined;
 if(input.includes('{chapter}')){
  const sample=safeUrl(input.replaceAll('{chapter}','1'));
  if(!sample||isNhentaiGallery(sample))return undefined;
  const hostEnd=input.indexOf('/',input.indexOf('://')+3);
  if(hostEnd<0||input.indexOf('{chapter}')<hostEnd)return undefined;
  return {urlFor:n=>input.replaceAll('{chapter}',String(n))};
 }
 const safe=safeUrl(input);
 if(!safe||isNhentaiGallery(safe))return undefined;
 const original=new URL(safe);
 const path=original.pathname;
 const match=matchedPart(path);
 if(match?.[1]){
  const value=match[1];
  const offset=match.index+match[0].lastIndexOf(value);
  const before=path.slice(0,offset),after=path.slice(offset+value.length);
  const pad=/^0\d+$/.test(value)?value.length:0;
  return {example:Number(value),urlFor(n:number){
   const url=new URL(original.href);
   url.pathname=before+String(n).padStart(pad,'0')+after;
   return url.href;
  }};
 }
 for(const param of ['chapter','chap','ch','episode','ep']){
  const value=original.searchParams.get(param);
  if(value&&new RegExp('^'+NUMBER+'$').test(value)){
   return {example:Number(value),urlFor(n:number){
    const url=new URL(original.href);
    url.searchParams.set(param,String(n));
    return url.href;
   }};
  }
 }
 return undefined;
}
export function chapterNumberFromUrl(value:string):number|undefined {
 return chapterUrlPattern(value)?.example;
}

export function prepareChapterRange(
 start:number,end:number,sampleUrl='',lang?:string,
):PreparedChapters {
 if(!Number.isSafeInteger(start)||start<0||!Number.isSafeInteger(end)||end<start)
  return {drafts:[],linked:0,error:'Enter a valid chapter range.'};
 if(end-start+1>MAX_BULK_CHAPTERS)
  return {drafts:[],linked:0,error:'Add up to 500 chapters at a time.'};
 if(sampleUrl.trim()&&isNhentaiGallery(sampleUrl))
  return {drafts:[],linked:0,error:'Add nhentai gallery links individually under Single.'};
 const pattern=chapterUrlPattern(sampleUrl);
 if(sampleUrl.trim()&&!pattern)
  return {drafts:[],linked:0,error:'That link has no reusable chapter number. Clear it to add numbers only, or paste a list of real chapter links.'};
 const drafts:ChapterDraft[]=[];
 for(let n=start;n<=end;n++){
  const url=pattern?.urlFor(n);
  drafts.push({chap:n,...(url?{url}:{}),...(lang?{lang}:{})});
 }
 return {drafts,linked:pattern?drafts.length:0};
}

function explicitChapter(text:string):number|undefined {
 const word=WORD_NUMBER.exec(text);
 if(word?.[1])return Number(word[1]);
 const plain=/^\s*#?(\d+(?:\.\d+)?)(?=\s|$|[|:–—-])/.exec(text);
 return plain?.[1]?Number(plain[1]):undefined;
}

/** Pasted links may carry chapter numbers or a "Chapter 5 | URL" caption. */
export function preparePastedChapters(
 input:string,start:number,lang?:string,
):PreparedChapters {
 if(!Number.isSafeInteger(start)||start<0)return {drafts:[],linked:0,error:'Enter a valid starting chapter.'};
 if(input.length>300_000)return {drafts:[],linked:0,error:'Paste 500 links or fewer at a time.'};
 const lines=input.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
 if(lines.length>MAX_BULK_CHAPTERS)
  return {drafts:[],linked:0,error:'Paste 500 links or fewer at a time.'};
 const drafts:ChapterDraft[]=[];
 let ignored=0;
 for(const line of lines){
  const markdown=[...line.matchAll(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/gi)];
  const links=markdown.length
   ?markdown.map(match=>({raw:match[2]!,caption:match[1]!}))
   :[...line.matchAll(/https?:\/\/[^\s<>"']+/gi)].map(match=>({raw:match[0],caption:''}));
  if(links.length===0){ignored++;continue;}
  if(markdown.length===0&&links.length===1){
   links[0]!.caption=line.replace(links[0]!.raw,'').replace(/^[\s|:–—-]+|[\s|:–—-]+$/g,'').trim();
  }
  for(const link of links){
   const url=safeUrl(link.raw.replace(/[),;]+$/g,''));
   if(!url||isNhentaiGallery(url)){ignored++;continue;}
   const chap=explicitChapter(link.caption)??chapterNumberFromUrl(url)??-1;
   drafts.push({chap,url,...(lang?{lang}:{})});
   if(drafts.length>MAX_BULK_CHAPTERS)return {drafts:[],linked:0,error:'Paste 500 links or fewer at a time.'};
  }
 }
 const numbered=new Set(drafts.map(draft=>draft.chap));
 let next=start;
 for(const draft of drafts){
  if(draft.chap!==-1)continue;
  while(numbered.has(next))next++;
  if(!Number.isSafeInteger(next))return {drafts:[],linked:0,error:'Enter a lower starting chapter.'};
  draft.chap=next++;
 }
 return {drafts,linked:drafts.length,ignored};
}

function chapterKey(chapter:ChapterDraft,defaultLang='en'):string {
 const locale=(chapter.lang||defaultLang).trim().toLowerCase();
 return (chapter.label?'special:'+chapter.label.trim().toLowerCase():'number:'+chapter.chap)+'|'+locale;
}
/** Never replace a user's existing chapter URL, name, read flags or metadata. */
export function mergeChapterDrafts(
 previous:readonly ChapterLink[],drafts:readonly ChapterDraft[],
 defaultLang='en',idFactory:()=>string=()=>crypto.randomUUID(),
):MergeChaptersResult {
 const chapters=[...previous];
 const byChapter=new Map<string,number>();
 chapters.forEach((chapter,index)=>{
  const key=chapterKey(chapter,defaultLang);
  const previous=byChapter.get(key);
  if(previous===undefined||!chapter.url)byChapter.set(key,index);
 });
 const seenUrls=new Set(chapters.map(chapter=>chapter.url?safeUrl(chapter.url):undefined).filter(Boolean));
 let added=0,linked=0,skipped=0;
 for(const draft of drafts){
  const url=draft.url?safeUrl(draft.url):undefined;
  if(draft.url&&!url){skipped++;continue;}
  const key=chapterKey(draft,defaultLang);
  const match=byChapter.get(key);
  if(url&&seenUrls.has(url)){skipped++;continue;}
  if(match!==undefined){
   const existing=chapters[match]!;
   if(!existing.url&&url){
    chapters[match]={...existing,url};
    linked++;
    seenUrls.add(url);
   }else skipped++;
   continue;
  }
  chapters.push({id:idFactory(),...draft,...(url?{url}:{})});
  byChapter.set(key,chapters.length-1);
  if(url)seenUrls.add(url);
  added++;
 }
 return {chapters:sortChapterLinks(chapters),added,linked,skipped};
}
