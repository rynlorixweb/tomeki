import { emptyTitle, safeUrl, type Backup, type ChapterLink, type Source, type Title } from './library-types';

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
function titleUrl(entry:Record<string,unknown>):string|undefined {
  const given=safeUrl(string(entry['url']));
  if(given)return given;
  const site=siteOf(entry);
  const slug=string(entry['slug']).replace(/^\/+|\/+$/g,'');
  if(!slug || !/^[a-zA-Z0-9/._-]+$/.test(slug))return undefined;
  if(site==='toongod')return safeUrl('https://www.toongod.org/webtoon/'+slug+'/');
  if(site==='toonily2')return safeUrl('https://toonily.com/serie/'+slug+'/');
  if(site==='webtoonscan.com')return safeUrl('https://webtoonscan.com/'+slug+'/');
  return undefined;
}
function linkFor(base:string|undefined,point:unknown):string|undefined {
  if(!base||!record(point))return undefined;
  const path=string(point['slug']);
  if(!path)return undefined;
  try{return safeUrl(new URL(path,base).href);}catch{return undefined;}
}
function chapterFor(base:string|undefined,point:unknown,read:boolean,kind:string):ChapterLink|undefined {
  if(!record(point))return undefined;
  const chap=nonnegative(point['chap']);
  const url=linkFor(base,point);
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
function addMissingSources(sources:Source[],titles:Title[]):Source[] {
  const copy=[...sources];
  if(titles.some(t=>t.siteId==='webtoonscan.com')&&!copy.some(s=>s.id==='webtoonscan.com'))
    copy.push({id:'webtoonscan.com',name:'WebtoonScan',url:'https://webtoonscan.com/',category:'Webtoons',enabled:true,adult:false});
  return copy;
}

/** Converts an uploaded MoeLibrary file; never changes or uploads the source file. */
export function convertMoeLibrary(value:unknown,sources:Source[]):Backup {
  if(!isMoeLibrary(value)||!record(value))throw new Error('Invalid MoeLibrary backup.');
  const rawEntries=value['entries'] as unknown[];
  const rawImages=value['imgs'] as Record<string,unknown>;
  const titles:Title[]=[];
  const imgs:Record<string,string>={};
  const seen=new Set<string>();
  for(const [index,item] of rawEntries.entries()){
    if(!record(item))continue;
    const name=string(item['name']);
    if(!name)continue;
    const site=siteOf(item);
    const unique=string(item['id'])||string(item['titleId'])||String(index);
    const id='moe:'+site+':'+unique;
    if(seen.has(id))continue;
    seen.add(id);
    const base=titleUrl(item);
    const now=Date.now();
    const createdAt=timestamp(item['createTs'])??now;
    const updatedAt=timestamp(item['ts'])??createdAt;
    const savedType=(site==='toongod'||site==='toonily2')?'webtoon':'manhwa';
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
      lang:string(item['cLang'])||undefined,
      history:[],
      rating:nonnegative(item['score']),
      tags:[],
      categories:[],
      moeTagIds:Array.isArray(item['tags'])?item['tags'].filter(n=>typeof n==='number'&&Number.isInteger(n)):[],
      moeOriginalFolder:item['folder'],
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
      chapterFor(base,progress,true,'read'),
      chapterFor(base,item['next'],false,'next'),
    ].filter((chapter):chapter is ChapterLink=>!!chapter);
    t.chapterLinks=chapterLinks.filter((chapter,index)=>chapterLinks.findIndex(other=>other.url===chapter.url)===index);
    titles.push(t);
  }
  if(!titles.length)throw new Error('No titles found in this MoeLibrary file.');
  return {
    app:'tomeki',version:1,exportedAt:new Date().toISOString(),
    titles,sources:addMissingSources(sources,titles),settings:{},tags:[],imgs,importedFrom:'MoeLibrary',
  };
}
