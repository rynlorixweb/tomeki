import { Link } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { ArrowUpRight, ArrowDownWideNarrow, SlidersHorizontal, LayoutGrid, List, Plus, Upload, BookOpen, Heart, RotateCcw, X, CheckSquare, Check, ShieldAlert, ChevronDown, EyeOff } from 'lucide-react';
import { Button } from './ui/button';
import { useLibrary } from './library-provider';
import { SourceLogo } from './source-logo';
import { Cover } from './cover';
import { defaultFilters,filterTitles,changeProgress, type Filters } from '@/lib/library-rules';
import { saveTitle,snapshot } from '@/lib/library-db';
import { needsBackupReminder,daysSinceBackup } from '@/lib/reading-stats';
import { changeStatus } from '@/lib/library-rules';
import { safeUrl,statusLabels,types,langFlags } from '@/lib/library-types';
import { toast } from 'sonner';
export function LibraryPage({status,query=''}:{status?:string;query?:string}) {
 const {titles,sources,settings,updateSettings,tags,loading}=useLibrary();
 const [filters,setFilters]=useState<Filters>({...defaultFilters,...(status==='upcoming'?{sort:'releaseDate',descending:false}:{})});
 const [open,setOpen]=useState(false);const [limit,setLimit]=useState(48);
 const found=useMemo(()=>filterTitles(titles,{...filters,query},settings.showMature,status,sources),[titles,filters,query,settings.showMature,status,sources]);
 const shortcutOrder=['mangafire','asura','hivetoons','thunder','drake','toongod','toonily2','nhentai','rolia','stonescape'];
 const visibleSources=sources.filter(s=>s.enabled&&(settings.showMature||!s.adult)).sort((a,b)=>{const ai=shortcutOrder.indexOf(a.id),bi=shortcutOrder.indexOf(b.id);return (ai<0?99:ai)-(bi<0?99:bi);});
 const filterCount=Object.entries(filters).filter(([key,value])=>!['sort','descending','query'].includes(key)&&(Array.isArray(value)?value.length:!!value)).length;
 function update<K extends keyof Filters>(key:K,value:Filters[K]) {setFilters(f=>({...f,[key]:value}));setLimit(48);}
 const hidden=titles.filter(t=>t.mature).length;
 const [selecting,setSelecting]=useState(false);const [picked,setPicked]=useState<string[]>([]);
 function togglePick(id:string){setPicked(p=>p.includes(id)?p.filter(x=>x!==id):[...p,id]);}
 function stopSelecting(){setSelecting(false);setPicked([]);}
 async function batch(label:string,change:(t:typeof titles[number])=>typeof titles[number]){
  const chosen=titles.filter(t=>picked.includes(t.id));if(!chosen.length)return;
  try{await snapshot(`Before batch edit: ${label}`);for(const t of chosen)await saveTitle(change(t));toast.success(`${label} · ${chosen.length} ${chosen.length===1?'title':'titles'}`);stopSelecting();}catch(e){toast.error(String(e));}
 }
 const backupDays=daysSinceBackup(settings.lastBackupAt);
 return <>
  {!status&&<section className="source-section"><div className="section-label"><span>Source</span><Link to="/sources">All sources<ArrowUpRight size={13}/></Link></div><div className="source-shortcuts">{visibleSources.slice(0,10).map(s=><a className="source-shortcut" key={s.id} href={safeUrl(s.url)} target="_blank" rel="noopener noreferrer" aria-label={`Open ${s.name}`}><SourceLogo id={s.id}/><span>{s.name}</span></a>)}</div></section>}
  {!status&&!loading&&needsBackupReminder(settings.lastBackupAt,titles.length)&&<div className="backup-reminder" role="status"><ShieldAlert size={18}/><span>{backupDays===null?'You haven’t saved a backup yet.':`Last backup saved ${backupDays} days ago.`} Your library lives only on this device.</span><Button size="sm" asChild><Link to="/settings">Back up now</Link></Button></div>}
  <div className="library-toolbar"><div className="flex items-center gap-4"><h1>{status?statusLabels[status]:'Library'}</h1><span className="entries-label"><ArrowDownWideNarrow size={14}/>{found.length} {found.length===1?'entry':'entries'}</span></div><div className="toolbar-group">
   <Button variant="secondary" onClick={()=>setOpen(!open)} aria-expanded={open}><SlidersHorizontal/>Sort & filter{filterCount>0&&` (${filterCount})`}</Button>
   <Button variant={selecting?'default':'secondary'} onClick={()=>selecting?stopSelecting():setSelecting(true)} aria-pressed={selecting}><CheckSquare/>{selecting?'Done':'Select'}</Button>
   <div className="view-switch"><Button aria-label="Grid view" variant={settings.layout==='grid'?'secondary':'ghost'} size="icon" onClick={()=>updateSettings({layout:'grid'})}><LayoutGrid/></Button><Button aria-label="List view" variant={settings.layout==='list'?'secondary':'ghost'} size="icon" onClick={()=>updateSettings({layout:'list'})}><List/></Button></div>
   <Button asChild size="icon" aria-label="Add title"><Link to="/add"><Plus/></Link></Button>
  </div></div>
  {open&&<section className="filter-panel" aria-label="Sort and filter">
   <label className="field">Sort by<select value={filters.sort} onChange={e=>update('sort',e.target.value)}>{[['name','Title A–Z'],['createdAt','Recently added'],['updatedAt','Recently updated'],['lastReadAt','Recently read'],['rating','Rating'],['progress','Reading progress'],['latest','Latest chapter'],['releaseDate','Release date']].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
   <label className="field">Order<select value={String(filters.descending)} onChange={e=>update('descending',e.target.value==='true')}><option value="false">Ascending</option><option value="true">Descending</option></select></label>
   <label className="field">Type<select value={filters.type} onChange={e=>update('type',e.target.value)}><option value="">All types</option>{types.map(t=><option key={t} value={t}>{t}</option>)}</select></label>
   <label className="field">Source<select value={filters.source} onChange={e=>update('source',e.target.value)}><option value="">All sources</option>{sources.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
   <label className="field">Reading status<select value={filters.status} onChange={e=>update('status',e.target.value)}><option value="">All statuses</option>{Object.entries(statusLabels).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
   <label className="field">Publication<select value={filters.publication} onChange={e=>update('publication',e.target.value)}><option value="">All publication statuses</option>{['ongoing','completed','hiatus','cancelled','upcoming','unknown'].map(t=><option key={t}>{t}</option>)}</select></label>
   <label className="field">Minimum rating<select value={filters.rating} onChange={e=>update('rating',Number(e.target.value))}>{Array.from({length:11},(_,i)=><option key={i} value={i}>{i===0?'Any rating':`${i}/10`}</option>)}</select></label>
   <label className="field">Classification<select value={filters.mature} onChange={e=>update('mature',e.target.value)}><option value="">All classifications</option><option value="mature">Mature</option><option value="general">General</option></select></label>
   <label className="field">Category<select value={filters.category} onChange={e=>update('category',e.target.value)}><option value="">All categories</option>{[...new Set(titles.flatMap(t=>t.categories))].map(c=><option key={c}>{c}</option>)}</select></label>
   <label className="field">Add tag filter<select value="" onChange={e=>{if(e.target.value&&!filters.tags.includes(e.target.value))update('tags',[...filters.tags,e.target.value]);}}><option value="">All tags</option>{tags.map(t=><option key={t.id}>{t.name}</option>)}</select></label>
   <label className="toggle"><input type="checkbox" checked={filters.favorite} onChange={e=>update('favorite',e.target.checked)}/>Favorites only</label>
   <Button variant="ghost" onClick={()=>setFilters({...defaultFilters})}><RotateCcw/>Reset filters</Button>
   {filters.tags.length>0&&<div className="tags-row field-wide">{filters.tags.map(t=><Button key={t} size="sm" variant="secondary" onClick={()=>update('tags',filters.tags.filter(x=>x!==t))}>{t}<X size={12}/></Button>)}</div>}
  </section>}
  {selecting&&<div className="batch-bar" role="toolbar" aria-label="Batch edit"><span>{picked.length} selected</span><Button size="sm" variant="ghost" onClick={()=>setPicked(picked.length===found.length?[]:found.map(t=>t.id))}>{picked.length===found.length?'Clear':'Select all'}</Button>
   <select aria-label="Move selected to status" disabled={!picked.length} value="" onChange={e=>{const v=e.target.value;if(v)batch(`Moved to ${statusLabels[v]}`,t=>changeStatus(t,v));}}><option value="">Move to…</option>{Object.entries(statusLabels).filter(([v])=>v!=='upcoming').map(([v,l])=><option key={v} value={v}>{l}</option>)}</select>
   <select aria-label="Add tag to selected" disabled={!picked.length} value="" onChange={e=>{const v=e.target.value;if(v)batch(`Tagged “${v}”`,t=>t.tags.includes(v)?t:{...t,tags:[...t.tags,v],updatedAt:Date.now()});}}><option value="">Add tag…</option>{tags.map(t=><option key={t.id} value={t.name}>{t.name}</option>)}</select>
   <Button size="sm" variant="ghost" disabled={!picked.length} onClick={()=>batch('Added to favorites',t=>({...t,favorite:true,updatedAt:Date.now()}))}><Heart/>Favorite</Button></div>}
  {loading?<p className="section-note">Opening your local library…</p>:found.length>0?<>
   <div className={settings.layout==='list'?'library-list':'library-grid'}>{found.slice(0,limit).map(t=>{
    const mature=t.mature||sources.find(s=>s.id===t.siteId)?.adult;
    const latestChap=t.latest?.chap??0;
    const readChap=t.progress?.chap??0;
    const caughtUp=latestChap>0&&readChap>=latestChap;
    const statusCard=!!status&&status!=='upcoming';
    const cardFlags=[...new Set([t.lang??'en',...(t.chapterLinks??[]).map(l=>l.lang??'en')])].slice(0,2).map(l=>langFlags[l]).join('');
    const isPicked=picked.includes(t.id);
    return <article className={isPicked?'title-card is-picked':'title-card'} key={t.id}>
     {selecting&&<button type="button" className="card-select" aria-pressed={isPicked} aria-label={`Select ${t.name}`} onClick={()=>togglePick(t.id)}><span className="card-select-box">{isPicked&&<Check size={14}/>}</span></button>}
     <Link to="/title/$id" params={{id:t.id}} className="cover-wrap"><Cover refId={t.coverRef} name={t.name} hidden={!!mature&&settings.hideMatureCovers}/><span className="type-badge" data-type={(t.type??'').trim().toLowerCase()}><span className="type-dot"/>{t.type}</span></Link>
     <div><div className="title-meta"><span className="meta-left">{statusCard?<span className={caughtUp?'card-chapter is-latest':'card-chapter is-next'}>{cardFlags} Ch. {caughtUp?latestChap:readChap+1}</span>:<span>{cardFlags} Ch. {readChap} / {t.latest?.chap??'—'}</span>}<button type="button" className="card-plus" aria-label={`Mark chapter ${readChap+1} read for ${t.name}`} onClick={()=>saveTitle(changeProgress(t,readChap+1)).then(()=>toast.success(`Chapter ${readChap+1} marked read`,{action:{label:'Undo',onClick:()=>{saveTitle(changeProgress({...t,progress:{chap:readChap+1,ts:Date.now()}},readChap)).catch(()=>{});}}})).catch(e=>toast.error(String(e)))}>+1</button></span><span>{t.updatedAt?new Date(t.updatedAt).toLocaleDateString(undefined,{month:'short',day:'numeric'}):'—'}</span></div><Link to="/title/$id" params={{id:t.id}} className="title-name">{t.name}</Link>
       {status==='upcoming'&&<div className="card-progress"><span>{t.releaseDate??'Release date unknown'}</span><Button variant="ghost" size="sm" aria-label={`Advance chapter for ${t.name}`} onClick={()=>saveTitle(changeProgress(t,(t.progress?.chap??0)+1)).then(()=>toast.success('Reading progress saved')).catch(e=>toast.error(String(e)))}><Plus size={12}/></Button></div>}
     </div>
     <div className="card-actions"><Button variant="ghost" size="icon" aria-label={`${t.favorite?'Remove':'Add'} favorite ${t.name}`} onClick={()=>saveTitle({...t,favorite:!t.favorite}).catch(e=>toast.error(String(e)))}><Heart className={t.favorite?'fill-brand-accent text-brand-accent':''}/></Button></div>
    </article>;
   })}</div>
   {found.length>limit&&<div className="flex justify-center mt-8"><Button variant="secondary" onClick={()=>setLimit(l=>l+48)}>Show more<ChevronDown/></Button></div>}
  </>:<div className="empty-library"><div className="empty-symbol">{titles.length?<BookOpen size={32}/>:<BookOpen size={34}/>}</div><h2>{titles.length?'No matching titles':'A new chapter starts here'}</h2><p>{titles.length?'No titles match this view. Try another status or clear your filters.':'Your personal collection is ready for its first title.'}</p><div className="empty-actions"><Button asChild><Link to="/add"><Plus/>Add a title</Link></Button><Button variant="outline" asChild><Link to="/settings"><Upload/>Import library</Link></Button></div>{!settings.showMature&&hidden>0&&<p className="mt-5 flex items-center gap-2"><EyeOff size={14}/>{hidden} mature titles hidden</p>}</div>}
 </>;
}