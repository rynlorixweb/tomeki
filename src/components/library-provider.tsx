import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { liveQuery } from 'dexie';
import { getDB, initialize } from '@/lib/library-db';
import { initialSources, type Settings, type Source, type Tag, type Title } from '@/lib/library-types';
interface LibraryState { titles:Title[]; sources:Source[]; tags:Tag[]; settings:Settings; loading:boolean; error:string; draftName:string; setDraftName:(name:string)=>void; updateSettings:(patch:Partial<Settings>)=>Promise<void> }
const defaults: Settings={id:'preferences',layout:'grid',density:'comfortable',showMature:true,hideMatureCovers:true};
const LibraryContext=createContext<LibraryState>({titles:[],sources:initialSources,tags:[],settings:defaults,loading:true,error:'',draftName:'',setDraftName:()=>{},updateSettings:async()=>{}});
export function LibraryProvider({children}:{children:ReactNode}) {
 const [draftName,setDraftName]=useState('');
 const [state,setState]=useState<Omit<LibraryState,'updateSettings'|'draftName'|'setDraftName'>>({titles:[],sources:initialSources,tags:[],settings:defaults,loading:true,error:''});
 useEffect(()=>{
  let active=true;let sub:{unsubscribe:()=>void}|undefined;
  initialize().then(()=>{
   if(!active)return;
   sub=liveQuery(async()=>{
    const db=getDB();const [titles,sources,tags,settings]=await Promise.all([db.titles.toArray(),db.sources.toArray(),db.tags.toArray(),db.settings.get('preferences')]);
    return {titles,sources,tags,settings:settings??defaults,loading:false,error:''};
   }).subscribe({next:s=>setState(s),error:e=>setState(s=>({...s,loading:false,error:String(e)}))});
  }).catch(e=>setState(s=>({...s,loading:false,error:`Device storage is unavailable: ${String(e)}`})));
  return()=>{active=false;sub?.unsubscribe();};
 },[]);
 async function updateSettings(patch:Partial<Settings>) { await getDB().settings.put({...state.settings,...patch,id:'preferences'}); }
 return <LibraryContext.Provider value={{...state,draftName,setDraftName,updateSettings}}>{children}</LibraryContext.Provider>;
}
export function useLibrary(){return useContext(LibraryContext);}