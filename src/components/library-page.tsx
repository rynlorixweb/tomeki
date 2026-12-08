import { Link } from '@tanstack/react-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, SlidersHorizontal, LayoutGrid, List, Plus, Upload, BookOpen, Heart, RotateCcw, X, CheckSquare, ShieldAlert, ChevronDown, EyeOff } from 'lucide-react';
import { Button } from './ui/button';
import { Skeleton } from './ui/skeleton';
import { useLibrary } from './library-provider';
import { SourceLogo } from './source-logo';
import { TitleCard } from './title-card';
import { ContinueStrip } from './continue-strip';
import { activeFilterChips,defaultFilters,filterTitles,scopeToSources,sortLabels, type Filters } from '@/lib/library-rules';
import { setSourceFocus,snapshot } from '@/lib/library-db';
import { updateTitle,updateTitles } from '@/lib/library-updates';
import { needsBackupReminder,daysSinceBackup } from '@/lib/reading-stats';
import { changeStatus } from '@/lib/library-rules';
import { finishChapter,isFinalChapter,resumeTitles,startReading } from '@/lib/reading-flow';
import { offerUndo } from '@/lib/undo';
import { shortcutOrder } from '@/lib/search-rules';
import { safeUrl,statusLabels,types,typeLabel,withVisibleTypes,type Title } from '@/lib/library-types';
import { toast } from 'sonner';
export function LibraryPage({status,query=''}:{status?:string;query?:string}) {
 const {titles,sources,settings,updateSettings,tags,loading}=useLibrary();
 const baseFilters=useMemo<Filters>(()=>({...defaultFilters,...(status==='upcoming'?{sort:'releaseDate',descending:false}:{})}),[status]);
 const [filters,setFilters]=useState<Filters>(baseFilters);
 const [open,setOpen]=useState(false);const [limit,setLimit]=useState(48);
 const scoped=useMemo(()=>withVisibleTypes(scopeToSources(titles,sources),settings.visibleTypes),[titles,sources,settings.visibleTypes]);
 const onlySources=sources.filter(s=>s.focus===true);
 const found=useMemo(()=>filterTitles(scoped,{...filters,query},settings.showMature,status,sources),[scoped,filters,query,settings.showMature,status,sources]);
 const visibleSources=sources.filter(s=>s.enabled&&(settings.showMature||!s.adult)).sort((a,b)=>{const ai=shortcutOrder.indexOf(a.id),bi=shortcutOrder.indexOf(b.id);return (ai<0?99:ai)-(bi<0?99:bi);});
 const resumable=useMemo(()=>resumeTitles(filterTitles(scoped,{...defaultFilters,query:''},settings.showMature,'reading',sources)),[scoped,settings.showMature,sources]);
 const coverHiddenFor=useCallback((t:Title)=>!!(t.mature||sources.find(s=>s.id===t.siteId)?.adult)&&settings.hideMatureCovers,[sources,settings.hideMatureCovers]);
 const chips=useMemo(()=>activeFilterChips(filters,{baseline:baseFilters,sourceName:id=>sources.find(s=>s.id===id)?.name??id}),[filters,baseFilters,sources]);
 const filterCount=chips.filter(c=>c.id!=='sort').length;
 function update<K extends keyof Filters>(key:K,value:Filters[K]) {setFilters(f=>({...f,[key]:value}));setLimit(48);}
 function applyFilters(change:(f:Filters)=>Filters){setFilters(change);setLimit(48);}
 const hidden=titles.filter(t=>t.mature).length;
 const [selecting,setSelecting]=useState(false);const [picked,setPicked]=useState<string[]>([]);
 const togglePick=useCallback((id:string)=>setPicked(p=>p.includes(id)?p.filter(x=>x!==id):[...p,id]),[]);
 function stopSelecting(){setSelecting(false);setPicked([]);}
 async function batch(label:string,change:(t:typeof titles[number])=>typeof titles[number]){
  const chosen=titles.filter(t=>picked.includes(t.id));if(!chosen.length)return;
  try{await snapshot(`Before batch edit: ${label}`);const results=await updateTitles(chosen.map(t=>t.id),change);offerUndo(`${label} · ${chosen.length} ${chosen.length===1?'title':'titles'}`,results.map(result=>result.before));stopSelecting();}catch(e){toast.error(String(e));}
 }
 const titlesRef=useRef(titles);useEffect(()=>{titlesRef.current=titles;},[titles]);
 const pendingRead=useRef<{id:string;chap:number|null;chapterId?:string|undefined}|null>(null);
 const continueReading=useCallback((t:Title,chap:number|null,chapterId?:string)=>{
  pendingRead.current=chap===null&&!chapterId?null:{id:t.id,chap,chapterId};
  updateTitle(t.id,startReading).catch(e=>toast.error(String(e)));
 },[]);
 useEffect(()=>{
  async function markFinished(id:string,chap:number|null,chapterId?:string){
   try{const result=await updateTitle(id,current=>finishChapter(current,chap,Date.now(),chapterId));if(result)offerUndo('Chapter marked read',result.before);}catch(e){toast.error(e instanceof Error?e.message:String(e));}
  }
  function back(){
   if(document.visibilityState!=='visible'||!pendingRead.current)return;
   const {id,chap,chapterId}=pendingRead.current;pendingRead.current=null;
   const current=titlesRef.current.find(t=>t.id===id);if(!current)return;
   const final=chap!==null&&isFinalChapter(current,chap,chapterId);
   const label=chapterId?current.chapterLinks?.find(row=>row.id===chapterId)?.label:undefined;
   toast(final&&!chapterId?`Finished final chapter ${chap}?`:label?`Finished ${label}?`:`Finished chapter ${chap}?`,{duration:15000,action:{label:final?'Mark as Completed':'Mark read',onClick:()=>{void markFinished(id,chap,chapterId);}}});
  }
  document.addEventListener('visibilitychange',back);window.addEventListener('focus',back);
  return()=>{document.removeEventListener('visibilitychange',back);window.removeEventListener('focus',back);};
 },[]);
 const backupDays=daysSinceBackup(settings.lastBackupAt);
 return <>
  {!status&&!loading&&needsBackupReminder(settings.lastBackupAt,titles.length)&&<div className="backup-reminder" role="status"><ShieldAlert size={18}/><span>{backupDays===null?'No backup yet.':`Last backup: ${backupDays} days ago.`}</span><Button size="sm" asChild><Link to="/settings">Back up</Link></Button></div>}
  {!status&&!query&&!selecting&&!loading&&chips.length===0&&<ContinueStrip titles={resumable} coverHidden={coverHiddenFor} onContinue={continueReading}/>}
  <div className="library-toolbar"><div className="library-heading"><h1>{query.trim()?'Search results':status?statusLabels[status]:'Your library'}</h1><span className="entries-label">{found.length}<span className="entries-word"> {found.length===1?'title':'titles'}</span></span></div><div className="toolbar-group">
   <Button variant="secondary" onClick={()=>setOpen(!open)} aria-expanded={open}><SlidersHorizontal/><span className="btn-label">Sort & filter</span>{filterCount>0&&<span className="btn-count">{filterCount}</span>}</Button>
   <Button variant={selecting?'default':'secondary'} onClick={()=>selecting?stopSelecting():setSelecting(true)} aria-pressed={selecting}><CheckSquare/><span className={selecting?undefined:'btn-label'}>{selecting?'Done':'Select'}</span></Button>
   <div className="view-switch"><Button aria-label="Grid view" variant={settings.layout==='grid'?'secondary':'ghost'} size="icon" onClick={()=>updateSettings({layout:'grid'})}><LayoutGrid/></Button><Button aria-label="List view" variant={settings.layout==='list'?'secondary':'ghost'} size="icon" onClick={()=>updateSettings({layout:'list'})}><List/></Button></div>
  </div></div>
  {(chips.length>0||onlySources.length>0)&&<div className="filter-chips" role="group" aria-label="Active filters">{onlySources.map(s=><button type="button" key={`only:${s.id}`} className="filter-chip" aria-label={`Show all sites again, not only ${s.name}`} onClick={()=>setSourceFocus(s.id,false).catch(e=>toast.error(String(e)))}><span>Only: {s.name}</span><X size={12} aria-hidden="true"/></button>)}{chips.map(c=><button type="button" key={c.id} className="filter-chip" aria-label={`Remove filter: ${c.label}`} onClick={()=>applyFilters(c.clear)}><span>{c.label}</span><X size={12} aria-hidden="true"/></button>)}{chips.length>1&&<button type="button" className="filter-chip-clear" onClick={()=>setFilters({...baseFilters})}>Clear all</button>}</div>}
  {open&&<section className="filter-panel" aria-label="Sort and filter">
   <label className="field">Sort by<select value={filters.sort} onChange={e=>update('sort',e.target.value)}>{Object.entries(sortLabels).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
   <label className="field">Order<select value={String(filters.descending)} onChange={e=>update('descending',e.target.value==='true')}><option value="false">Ascending</option><option value="true">Descending</option></select></label>
   <label className="field">Type<select value={filters.type} onChange={e=>update('type',e.target.value)}><option value="">All types</option>{types.map(t=><option key={t} value={t}>{typeLabel(t)}</option>)}</select></label>
   <label className="field">Source<select value={filters.source} onChange={e=>update('source',e.target.value)}><option value="">All sources</option>{sources.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
   <label className="field">Reading status<select value={filters.status} onChange={e=>update('status',e.target.value)}><option value="">All statuses</option>{Object.entries(statusLabels).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
   <label className="field">Publication<select value={filters.publication} onChange={e=>update('publication',e.target.value)}><option value="">All publication statuses</option>{['ongoing','completed','hiatus','cancelled','upcoming','unknown'].map(t=><option key={t}>{t}</option>)}</select></label>
   <label className="field">Minimum rating<select value={filters.rating} onChange={e=>update('rating',Number(e.target.value))}>{Array.from({length:11},(_,i)=><option key={i} value={i}>{i===0?'Any rating':`${i}/10`}</option>)}</select></label>
   <label className="field">Classification<select value={filters.mature} onChange={e=>update('mature',e.target.value)}><option value="">All classifications</option><option value="mature">Mature</option><option value="general">General</option></select></label>
   <label className="field">Category<select value={filters.category} onChange={e=>update('category',e.target.value)}><option value="">All categories</option>{[...new Set(titles.flatMap(t=>t.categories))].map(c=><option key={c}>{c}</option>)}</select></label>
   <label className="field">Tags<select value="" onChange={e=>{if(e.target.value&&!filters.tags.includes(e.target.value))update('tags',[...filters.tags,e.target.value]);}}><option value="">All tags</option>{tags.map(t=><option key={t.id}>{t.name}</option>)}</select></label>
   <label className="toggle"><input type="checkbox" checked={filters.favorite} onChange={e=>update('favorite',e.target.checked)}/>Favorites only</label>
   <Button variant="ghost" onClick={()=>setFilters({...baseFilters})}><RotateCcw/>Reset filters</Button>
  </section>}
  {selecting&&<div className="batch-bar" role="toolbar" aria-label="Batch edit"><span>{picked.length} selected</span><Button size="sm" variant="ghost" onClick={()=>setPicked(picked.length===found.length?[]:found.map(t=>t.id))}>{picked.length===found.length?'Clear':'Select all'}</Button>
   <select aria-label="Move selected to status" disabled={!picked.length} value="" onChange={e=>{const v=e.target.value;if(v)batch(`Moved to ${statusLabels[v]}`,t=>changeStatus(t,v));}}><option value="">Move to…</option>{Object.entries(statusLabels).filter(([v])=>v!=='upcoming').map(([v,l])=><option key={v} value={v}>{l}</option>)}</select>
   <select aria-label="Add tag to selected" disabled={!picked.length} value="" onChange={e=>{const v=e.target.value;if(v)batch(`Tagged “${v}”`,t=>t.tags.includes(v)?t:{...t,tags:[...t.tags,v],updatedAt:Date.now()});}}><option value="">Add tag…</option>{tags.map(t=><option key={t.id} value={t.name}>{t.name}</option>)}</select>
   <Button size="sm" variant="ghost" disabled={!picked.length} onClick={()=>batch('Added to favorites',t=>({...t,favorite:true,updatedAt:Date.now()}))}><Heart/>Favorite</Button></div>}
  {loading?<div className="library-grid" role="status" aria-label="Opening your local library">{Array.from({length:12},(_,i)=><div key={i} className="title-card"><Skeleton className="w-full rounded-[10px]" style={{aspectRatio:0.7}}/><Skeleton className="mt-3 h-3 w-3/4"/></div>)}</div>:found.length>0?<>
   <div className={settings.layout==='list'?'library-list':'library-grid'}>{found.slice(0,limit).map(t=>{
    const mature=t.mature||sources.find(s=>s.id===t.siteId)?.adult;
    return <TitleCard key={t.id} title={t} coverHidden={!!mature&&settings.hideMatureCovers} statusCard={!!status&&status!=='upcoming'} selecting={selecting} picked={picked.includes(t.id)} onTogglePick={togglePick} onContinue={continueReading}/>;
   })}</div>
   {found.length>limit&&<div className="flex justify-center mt-8"><Button variant="secondary" onClick={()=>setLimit(l=>l+48)}>Show more<ChevronDown/></Button></div>}
  </>:<div className="empty-library"><div className="empty-symbol">{titles.length?<BookOpen size={32}/>:<img src="/tomeki-mark.png" alt="" width={30} height={37}/>}</div><h2>{titles.length?'No matching titles':'Your library is empty'}</h2>{titles.length>0&&<p>Try changing or clearing your filters.</p>}<div className="empty-actions"><Button asChild><Link to="/add"><Plus/>Add a title</Link></Button><Button variant="outline" asChild><Link to="/settings"><Upload/>Import library</Link></Button></div>{!settings.showMature&&hidden>0&&<p className="mt-5 flex items-center gap-2"><EyeOff size={14}/>{hidden} mature titles hidden</p>}</div>}
  {!status&&<section className="source-strip" aria-label="Your sources"><h2 className="source-strip-label">Your sources</h2><div className="source-strip-list">{visibleSources.slice(0,10).map(s=><a className="source-chip" key={s.id} href={safeUrl(s.url)} target="_blank" rel="noopener noreferrer" aria-label={`Open ${s.name}`}><SourceLogo id={s.id}/><span>{s.name}</span></a>)}</div><Link to="/sources" className="source-strip-all">All<ArrowUpRight size={13}/></Link></section>}
 </>;
}
