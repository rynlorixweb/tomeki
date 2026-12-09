import { useEffect, useRef, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { toast } from 'sonner';
import { Button } from './ui/button';
import { Dialog,DialogContent,DialogTitle,DialogDescription } from './ui/dialog';
import { catalog,type ParserChapter,type ParserSite,type ParserTitle } from '@/lib/native-catalog';
import { browseSource } from '@/lib/android';
import { emptyTitle, safeUrl } from '@/lib/library-types';
import { getDB } from '@/lib/library-db';
import { useLibrary } from './library-provider';

export function NativeCatalog({saved}:{saved?:ParserTitle}) {
  const [open,setOpen]=useState(false);
  const [sites,setSites]=useState<ParserSite[]>([]);
  const [site,setSite]=useState<ParserSite>();
  const [manga,setManga]=useState<ParserTitle|undefined>(saved);
  const [titles,setTitles]=useState<ParserTitle[]>([]);
  const [chapters,setChapters]=useState<ParserChapter[]>([]);
  const [query,setQuery]=useState('');
  const [search,setSearch]=useState('');
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(false);
  const [retry,setRetry]=useState(0);
  const [limit,setLimit]=useState(60);
  const [offset,setOffset]=useState(0);
  const [more,setMore]=useState(false);
  const {settings}=useLibrary();
  const navigate=useNavigate();
  const trigger=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    if(!open)return;
    let active=true;
    setLoading(true);setError('');
    const task=manga?catalog.chapters({source:manga.source,manga}).then(x=>{if(active)setChapters(x.items);})
      :site?catalog.titles({source:site.id,query:search,offset}).then(x=>{if(active){setTitles(old=>offset?[...old,...x.items.filter(t=>!old.some(o=>o.id===t.id))]:x.items);setMore(x.items.length>0);}})
      :catalog.catalog().then(x=>{if(active)setSites([...x.items].sort((a,b)=>Number(a.broken)-Number(b.broken)||a.name.localeCompare(b.name)));});
    task.catch(()=>{if(active)setError('Source unavailable. Try again.');}).finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[open,site,manga,search,retry,offset]);
  function selectSite(value?:ParserSite){setSite(value);setManga(undefined);setQuery('');setSearch('');setOffset(0);setTitles([]);setLimit(60);}
  async function save() {
    if(!manga)return;
    try {
      const db=getDB();const id=`kotatsu:${manga.source}:${manga.id}`;
      await db.transaction('rw',db.titles,async()=>{
        if(!await db.titles.get(id))await db.titles.add({...emptyTitle(),id,name:manga.title,url:safeUrl(manga.publicUrl),coverUrl:safeUrl(manga.cover),mature:manga.adult||!!site?.adult,kotatsu:manga});
      });
      setOpen(false);void navigate({to:'/title/$id',params:{id}});
    }catch{toast.error('Could not save the title.');}
  }
  const filtered=sites.filter(s=>(settings.showMature||!s.adult)&&[s.id,s.name,s.language].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  return <><Button ref={trigger} variant="secondary" onClick={()=>{selectSite();setManga(saved);setOpen(true);}}>{saved?'Read chapters':'Browse Kotatsu'}</Button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent onCloseAutoFocus={e=>{e.preventDefault();trigger.current?.focus();}}>
      <DialogTitle>{manga?.title??site?.name??'Kotatsu sources'}</DialogTitle><DialogDescription className="sr-only">Browse bundled sources, titles and chapters.</DialogDescription>
      {(site||manga)&&!saved&&<Button variant="ghost" onClick={()=>manga?setManga(undefined):selectSite()}>Back</Button>}
      {!manga&&<form className="catalog-search" onSubmit={e=>{e.preventDefault();setOffset(0);setTitles([]);setSearch(query);setRetry(n=>n+1);}}>
        <input aria-label={site?'Search source titles':'Filter sources'} placeholder={site?'Search titles':'Search sources or language'} value={query} onChange={e=>{setQuery(e.target.value);setLimit(60);}}/>
        {site&&<Button type="submit">Search</Button>}
      </form>}
      {manga&&!saved&&<Button onClick={save}>Save to library</Button>}
      {loading&&<p role="status">Loading…</p>}
      {error&&<p role="alert">{error} <button onClick={()=>setRetry(n=>n+1)}>Retry</button></p>}
      {site&&<button onClick={()=>catalog.website({source:site.id}).then(r=>browseSource(r.url)).catch(()=>toast.error('Website unavailable.'))}>Open website ↗</button>}
      {!error&&!loading&&<div className="catalog-list">
        {manga?chapters.slice(0,limit).map(c=><button key={c.id} onClick={()=>catalog.read({chapter:c,manga}).catch(()=>toast.error('Reader unavailable.'))}>{c.label}</button>):
        site?titles.filter(t=>settings.showMature||!t.adult).map(t=><button key={t.id} onClick={()=>{setManga(t);setChapters([]);setLimit(60);}}>{t.title}</button>):
        filtered.slice(0,limit).map(s=><button key={s.id} onClick={()=>selectSite(s)}>{s.name} <small>{s.language}{s.broken?' · Reported broken':''}</small></button>)}
        {(manga?chapters.length===0:site?titles.length===0:filtered.length===0)&&<p>No results.</p>}
        {(manga?chapters.length>limit:!site&&filtered.length>limit)&&<Button onClick={()=>setLimit(n=>n+60)}>Show more</Button>}
        {site&&!manga&&more&&<Button onClick={()=>setOffset(titles.length)}>More titles</Button>}
      </div>}
    </DialogContent></Dialog></>;
}
