import { emptyTitle, initialSources, safeUrl, type Backup, type ChapterLink, type Source, type Title } from './library-types';

const record = (value:unknown): value is Record<string,unknown> =>
  value!==null&&typeof value==='object'&&!Array.isArray(value);
const string = (value:unknown):string => typeof value==='string'?value.trim():'';
const nonnegative = (value:unknown):number|undefined =>
  typeof value==='number'&&Number.isFinite(value)&&value>=0?value:undefined;
const timestamp = (value:unknown):number|undefined => {
  const n=nonnegative(value);
  return n!==undefined&&n<=8.64e15?n:undefined;
};

/** MoeLibrary v1 uses entries, numbered folders, and embedded images rather than Tomeki titles. */
export function isMoeLibrary(value:unknown):boolean {
  return record(value)&&value['version']===1&&Array.isArray(value['entries'])&&record(value['imgs'])&& !('app' in value);
}

const statuses:Record<number,string> = {
  1:'reading', 2:'dropped', 3:'plan', 4:'completed', 5:'on_hold',
};
// Requested status mapping: MoeLibrary Paused -> Dropped, Dropped -> On Hold.
function siteOf(entry:Record<string,unknown>):string {
  return string(entry['siteId']).toLowerCase();
}
const additionalSources: Source[] = [
  { id:'mangadex', name:'MangaDex', url:'https://mangadex.org/', category:'Manga aggregator', enabled:true, adult:false },
  { id:'webtoonscan.com', name:'WebtoonScan', url:'https://webtoonscan.com/', category:'Webtoons', enabled:true, adult:false },
];
const seriesPaths: Record<string,string> = {
  mangafire:'manga/', mangadex:'title/', asura:'comics/', drake:'series/comic/',
  toongod:'webtoon/', toonily2:'serie/', 'webtoonscan.com':'',
};
function titleUrl(entry:Record<string,unknown>,source?:Source):string|undefined {
  const slug=string(entry['slug']);
  const absolute=safeUrl(string(entry['url']))??safeUrl(slug);
  if(absolute)return absolute;
  if(!source||!slug||slug.startsWith('//'))return undefined;
  const prefix=seriesPaths[source.id];
  if(slug.startsWith('/'))return safeUrl(new URL(slug,source.url).href);
  if(prefix===undefined||!/^[a-zA-Z0-9._-]+$/.test(slug))return undefined;
  return safeUrl(new URL('/'+prefix+slug+'/',source.url).href);
}
function linkFor(entry:Record<string,unknown>,base:string|undefined,source:Source|undefined,point:Record<string,unknown>):string|undefined {
  const path=string(point['url'])||string(point['slug']);
  const absolute=safeUrl(path);
  if(absolute)return absolute;
  const origin=source?.url??base;
  if(!origin||!path||path.startsWith('//'))return undefined;
  if(path.startsWith('/'))return safeUrl(new URL(path,origin).href);
  const slug=string(entry['slug']);
  const site=source?.id;
  if(site==='mangadex'&&/^[a-f\d-]{36}$/i.test(path))return safeUrl(new URL('/chapter/'+path,origin).href);
  if(site==='mangafire'&&/^[a-z\d._-]+$/i.test(slug)&&/^(?:chapter-)?\d+(?:\.\d+)?$/i.test(path)){
    const lang=string(point['lang'])||string(entry['cLang'])||'en';
    const chapter=/^chapter-/i.test(path)?path:'chapter-'+path;
    return safeUrl(new URL('/read/'+slug+'/'+encodeURIComponent(lang.toLowerCase())+'/'+chapter,origin).href);
  }
  if(site==='asura'&&base&&/^\d+(?:\.\d+)?$/.test(path))return safeUrl(new URL('chapter/'+path,base).href);
  if(base&&(site==='toonily2'||site==='toongod'||site==='webtoonscan.com')&&/^[a-z\d._/-]+$/i.test(path))
    return safeUrl(new URL(path,base).href);
  return undefined;
}
function chapterFor(entry:Record<string,unknown>,base:string|undefined,source:Source|undefined,point:unknown,read:boolean,kind:string):ChapterLink|undefined {
  if(!record(point))return undefined;
  const chap=nonnegative(point['chap']);
  const url=linkFor(entry,base,source,point);
  if(chap===undefined||!url)return undefined;
  const link:ChapterLink={id:'moe-'+kind+'-'+String(chap),chap,url,read};
  const ts=timestamp(point['ts']);
  if(ts&&read)link.readAt=ts;
  return link;
}
function localImage(entry:Record<string,unknown>,images:Record<string,unknown>,result:Record<string,string>):string|undefined {
  const key=string(entry['img']);
  const value=images[key];
  if(!key||typeof value!=='string'||!value||value.length>15_000_000)return undefined;
  const ext=key.toLowerCase().match(/\.(webp|png|jpg|jpeg)$/)?.[1];
  const mime=ext==='png'?'image/png':ext==='jpg'||ext==='jpeg'?'image/jpeg':'image/webp';
  const data=value.startsWith('data:image/')?value:/^[A-Za-z0-9+/]+={0,2}$/.test(value)?'data:'+mime+';base64,'+value:undefined;
  if(!data)return undefined;
  const ref='moe:'+key;
  result[ref]=data;
  return ref;
}
/** Converts an uploaded MoeLibrary file; never changes or uploads the source file. */
export function convertMoeLibrary(value:unknown,sources:Source[]):Backup {
  if(!isMoeLibrary(value)||!record(value))throw new Error('Invalid MoeLibrary backup.');
  const rawEntries=value['entries'] as unknown[];
  const rawImages=value['imgs'] as Record<string,unknown>;
  const titles:Title[]=[];
  const imgs:Record<string,string>={};
  const seen=new Set<string>();
  const sourceById=new Map([...initialSources,...additionalSources,...sources].filter(source=>safeUrl(source.url)).map(source=>[source.id,source]));
  for(const [index,item] of rawEntries.entries()){
    if(!record(item))continue;
    const name=string(item['name']);
    if(!name)continue;
    const site=siteOf(item);
    const unique=string(item['id'])||string(item['titleId'])||String(index);
    const id='moe:'+site+':'+unique;
    if(seen.has(id))continue;
    seen.add(id);
    const source=sourceById.get(site);
    const base=titleUrl(item,source);
    const now=Date.now();
    const createdAt=timestamp(item['createTs'])??now;
    const updatedAt=timestamp(item['ts'])??createdAt;
    const savedType=site==='toongod'||site==='toonily2'?'webtoon':site==='mangafire'||site==='mangadex'?'manga':'manhwa';
    const status=statuses[Number(item['folder'])]??'plan';
    const originalIds=[string(item['titleId']),string(item['rawId'])].filter(Boolean);
    const altNames=[...new Set(originalIds)];
    const t:Title={
      ...emptyTitle(),id,name,type:savedType,status,pubStatus:'ongoing',
      siteId:site||undefined,
      altNames,
      mature:site==='toongod'||site==='toonily2',
      createdAt,updatedAt,
      notes:string(item['note']),
      lang:string(item['cLang'])||string(item['lang'])||undefined,
      history:[],
      rating:nonnegative(item['score']),
      tags:[],
      categories:[],
      moeTagIds:Array.isArray(item['tags'])?item['tags'].filter(n=>typeof n==='number'&&Number.isInteger(n)):[],
      moeOriginalFolder:item['folder'],
      moeOriginalRecord:item,
    };
    if(base)t.url=base;
    const cover=localImage(item,rawImages,imgs);
    if(cover)t.coverRef=cover;
    const progress=record(item['progress'])?item['progress']:undefined;
    const latest=record(item['latest'])?item['latest']:undefined;
    const progressChapter=progress?nonnegative(progress['chap']):undefined;
    const latestChapter=latest?nonnegative(latest['chap']):undefined;
    if(progressChapter!==undefined)t.progress={chap:progressChapter,ts:timestamp(progress?.['ts'])??updatedAt};
    if(latestChapter!==undefined)t.latest={chap:latestChapter,ts:timestamp(latest?.['ts'])??updatedAt};
    const lastRead=progress?timestamp(progress['ts']):undefined;
    if(lastRead)t.lastReadAt=lastRead;
    const start=timestamp(item['startTs']),end=timestamp(item['endTs']);
    if(start)t.startedAt=start;
    if(end)t.completedAt=end;
    const chapterLinks=[
      chapterFor(item,base,source,progress,true,'read'),
      chapterFor(item,base,source,item['next'],false,'next'),
      chapterFor(item,base,source,latest,false,'latest'),
    ].filter((chapter):chapter is ChapterLink=>!!chapter);
    t.chapterLinks=chapterLinks.filter((chapter,index)=>chapterLinks.findIndex(other=>other.url===chapter.url)===index);
    titles.push(t);
  }
  if(!titles.length)throw new Error('No titles found in this MoeLibrary file.');
  const usedSources=new Set(titles.map(title=>title.siteId));
  return {
    app:'tomeki',version:1,exportedAt:new Date().toISOString(),
    titles,sources:[...sourceById.values()].filter(source=>!additionalSources.some(extra=>extra.id===source.id)||usedSources.has(source.id)||sources.some(saved=>saved.id===source.id)),settings:{},tags:[],imgs,importedFrom:'MoeLibrary',
  };
}
