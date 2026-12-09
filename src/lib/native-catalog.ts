import { registerPlugin } from '@capacitor/core';
export interface ParserSite { id:string; name:string; language:string; broken:boolean; adult:boolean }
export interface ParserTitle { source:string; id:string; title:string; url:string; publicUrl:string; cover?:string; adult:boolean }
export interface ParserChapter { id:string; source:string; label:string; number:number; url:string }
export const catalog = registerPlugin<{
  catalog():Promise<{items:ParserSite[]}>;
  titles(options:{source:string;query:string;offset:number}):Promise<{items:ParserTitle[]}>;
  chapters(options:{source:string;manga:ParserTitle}):Promise<{items:ParserChapter[]}>;
  website(options:{source:string}):Promise<{url:string}>;
  read(options:{chapter:ParserChapter;manga:ParserTitle}):Promise<void>;
}>('TomekiCatalog');

export function parserTitle(value:unknown):ParserTitle|undefined {
  if(!value || typeof value!=='object')return;
  const row=value as Partial<ParserTitle>;
  if(typeof row.source==='string' && typeof row.id==='string' && /^-?\d+$/.test(row.id) && typeof row.url==='string' && typeof row.title==='string' && typeof row.publicUrl==='string')return row as ParserTitle;
  return undefined;
}
