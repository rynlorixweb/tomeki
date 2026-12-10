import { ReleaseTracking } from './release-tracking';
import { DiscoveryCatalog } from './discovery-catalog';
import { TitleActionBar } from './title-action-bar';
import { isChapterRead } from '@/lib/chapter-rules';
import { firstSourceChapter, type DiscoveredChapter } from '@/lib/source-discovery';
import { catalog, parserTitle } from '@/lib/native-catalog';
import { isAndroidApp } from '@/lib/android';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { ArrowLeft, ArrowUpRight, Pencil, Trash2, Heart, Eye, Star, Play, Check } from 'lucide-react';
import { toast } from 'sonner';
import { useLibrary } from './library-provider';
import { Cover } from './cover';
import { ChapterPanel } from './chapter-panel';
import { ReadingHistory } from './reading-history';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './ui/dialog';
import { deleteTitle } from '@/lib/library-db';
import { updateTitle } from '@/lib/library-updates';
import { knownChapterLimit } from '@/lib/library-rules';
import { readingTarget,isFinalChapter,finishChapter,startReading } from '@/lib/reading-flow';
import { offerUndo } from '@/lib/undo';
import { safeUrl,sortChapterLinks,statusLabels,typeLabel,type Title } from '@/lib/library-types';
import { TitleLanguageFlags } from './language-flag';
export function TitleDetail({title}:{title:Title}) {
 const {settings,sources}=useLibrary();const navigate=useNavigate();const [deleting,setDeleting]=useState(false);const [reveal,setReveal]=useState(false);const [error,setError]=useState('');
 const mature=title.mature||sources.find(s=>s.id===title.siteId)?.adult;
 const sourceName=sources.find(s=>s.id===title.siteId)?.name;
 const nativeTitle=parserTitle(title['kotatsu']);
 const currentChapter=title.progress?.chap??0;
 const readingLabel=currentChapter>0?'Continue Reading':'Start Reading';
 const target=readingTarget(title);
 const limit=knownChapterLimit(title);
 const pending=useRef<{chap:number|null;chapterId?:string|undefined}|null>(null);
 useEffect(()=>{
  function back(){if(document.visibilityState!=='visible'||pending.current===null)return;const {chap:n,chapterId}=pending.current;pending.current=null;
   const final=n!==null&&isFinalChapter(title,n,chapterId);
   const label=chapterId?title.chapterLinks?.find(row=>row.id===chapterId)?.label:undefined;
   toast(final&&!chapterId?`Finished final chapter ${n}?`:label?`Finished ${label}?`:`Finished chapter ${n}?`,{duration:15000,action:{label:final?'Mark as Completed':'Mark read',onClick:()=>{void finish(n,chapterId);}}});}
  document.addEventListener('visibilitychange',back);window.addEventListener('focus',back);
  return()=>{document.removeEventListener('visibilitychange',back);window.removeEventListener('focus',back);};
 });
 const catalogOnly=title.id.startsWith('myanimelist:') && !title.chapterLinks?.some(chapter=>safeUrl(chapter.url));
 const readingUrl=catalogOnly?undefined:target.url;
 const firstLink=sortChapterLinks(title.chapterLinks??[]).find(chapter=>safeUrl(chapter.url));
 const nativeReader=isAndroidApp() ? nativeTitle : undefined;
 const nextNative=nativeReader && currentChapter>0 && sortChapterLinks(title.chapterLinks??[]).find(row=>row['kotatsuChapter'] && !isChapterRead(title,row));
 const [openingFirst,setOpeningFirst]=useState(false);
 async function readFirstNative(chapter?:DiscoveredChapter){
  if(!nativeReader||openingFirst)return;
  setOpeningFirst(true);
  try {
   if(chapter){
    await catalog.read({chapter,manga:nativeReader});
    return;
   }
   const stored=(title.chapterLinks??[]).flatMap(chapter=>{
    const descriptor=chapter['kotatsuChapter'] as DiscoveredChapter|undefined;
    return descriptor?.source===nativeReader.source && typeof descriptor.url==='string' && typeof descriptor.number==='number' ? [descriptor] : [];
   });
   const first=firstSourceChapter(stored.length?stored:(await catalog.chapters({source:nativeReader.source,manga:nativeReader})).items,true);
   if(!first){toast.error('No readable chapters found.');return;}
   await catalog.read({chapter:first,manga:nativeReader});
  }catch{toast.error('Reader unavailable.');}finally{setOpeningFirst(false);}
 }

 function markReading(value:number|null=target.chap,chapterId:string|undefined=target.chapterId){pending.current=value===null&&!chapterId?null:{chap:value,chapterId};updateTitle(title.id,startReading).catch(e=>toast.error(String(e)));}
 async function finish(value:number|null,chapterId?:string){try{const result=await updateTitle(title.id,current=>finishChapter(current,value,Date.now(),chapterId));if(result){setError('');offerUndo('Chapter marked read',result.before);}}catch(e){setError(e instanceof Error?e.message:String(e));}}
 return <><div className="page-heading"><Button variant="ghost" asChild><Link to="/"><ArrowLeft/>Back to library</Link></Button><Button variant="ghost" size="icon" aria-label="Toggle favorite" onClick={()=>updateTitle(title.id,current=>({...current,favorite:!current.favorite})).catch(e=>toast.error(String(e)))}><Heart className={title.favorite?'fill-brand-accent text-brand-accent':''}/></Button></div><div className="detail-layout detail-redesign"><aside><div className="detail-cover"><Cover refId={title.coverRef} url={title.coverUrl} name={title.name} hidden={!!mature&&settings.hideMatureCovers&&!reveal}/></div>{mature&&settings.hideMatureCovers&&<Button className="mt-3" variant="secondary" onClick={()=>setReveal(!reveal)}><Eye/>{reveal?'Hide cover':'Show cover'}</Button>}</aside><section><div className="detail-identity"><span className="detail-pill"><TitleLanguageFlags title={title} /> {typeLabel(title.type)}</span><span className="detail-pill">{statusLabels[title.status]??title.status}</span>{sourceName&&<span className="detail-pill">{sourceName}</span>}{mature&&<span className="detail-pill">Mature</span>}</div><h1 className="detail-title">{title.name}</h1><TitleActionBar>
 <Button type="button" variant="secondary" aria-disabled="true" disabled><Check/>Added to library</Button>
 {nativeReader?<Button disabled={openingFirst} onClick={()=>readFirstNative()}><Play/>{openingFirst?'Opening…':'Read first'}</Button>
 :firstLink?<Button asChild><a href={safeUrl(firstLink.url)} target="_blank" rel="noopener noreferrer" onClick={()=>markReading(firstLink.label?null:firstLink.chap,firstLink.id)}><Play/>Read first</a></Button>
 :<Button disabled><Play/>Read first</Button>}
{nextNative&&<Button disabled={openingFirst} onClick={()=>readFirstNative(nextNative['kotatsuChapter'] as DiscoveredChapter)}><Play/>Continue reading</Button>}{readingUrl&&(!firstLink||currentChapter>0||target.chapterId!==firstLink.id)&&!nativeReader?<Button asChild><a href={readingUrl} target="_blank" rel="noopener noreferrer" onClick={()=>markReading()}><Play/>{readingLabel}</a></Button>:null}{safeUrl(title.url)&&<Button variant="secondary" asChild><a href={safeUrl(title.url)} target="_blank" rel="noopener noreferrer">Open source<ArrowUpRight/></a></Button>} </TitleActionBar>{title.altNames.length>0&&<p className="section-note">{title.altNames.join(' · ')}</p>}{title.author&&<p className="section-note">By {title.author}</p>}<div className="detail-stats"><span><strong>{limit??'—'}</strong> Chapters</span>{title.rating!==undefined&&<span><Star size={14}/><strong>{title.rating}/10</strong></span>}</div><div className="detail-actions">{nativeReader&&<DiscoveryCatalog native saved={nativeReader}/>}<Button variant="secondary" asChild><Link to="/title/$id/edit" params={{id:title.id}}><Pencil/>Edit</Link></Button><Button variant="ghost" onClick={()=>setDeleting(true)}><Trash2/>Delete</Button></div><ReleaseTracking title={title}/>{error&&<p role="alert" className="error-note">{error}</p>}<ChapterPanel title={title} hideCovers={!!mature&&settings.hideMatureCovers&&!reveal} onOpen={row=>markReading(row.label?null:row.chap,row.id)}/>{title.categories.length>0&&<section className="detail-taxonomy"><h2>Genres</h2><div className="tags-row">{title.categories.map(c=><span className="tag-chip" key={c}>{c}</span>)}</div></section>}{title.tags.length>0&&<section className="detail-taxonomy"><h2>Tags</h2><div className="tags-row">{title.tags.map(t=><span className="tag-chip" key={t}>{t}</span>)}</div></section>}{title.releaseDate&&<p className="section-note">Expected release: {title.releaseDate}</p>}{title.completedAt&&<p className="section-note detail-date">Completed: {new Date(title.completedAt).toLocaleDateString()}</p>}{title.notes&&<section className="detail-taxonomy"><h2>Notes</h2><p className="section-note whitespace-pre-wrap">{title.notes}</p></section>}<ReadingHistory title={title}/></section></div><Dialog open={deleting} onOpenChange={setDeleting}><DialogContent><DialogTitle>Delete this title?</DialogTitle><DialogDescription>“{title.name}” will be removed from your library.</DialogDescription><div className="dialog-actions"><Button variant="ghost" onClick={()=>setDeleting(false)}>Cancel</Button><Button variant="destructive" onClick={async()=>{try{const before=structuredClone(title);await deleteTitle(title.id);offerUndo(`Deleted “${before.name}”`,before);navigate({to:'/'});}catch(e){toast.error(String(e));}}}>Delete title</Button></div></DialogContent></Dialog></>;
}
