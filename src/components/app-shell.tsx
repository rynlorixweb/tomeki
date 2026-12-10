import { SourceBrowser } from './source-browser';
import { browseSource } from '@/lib/android';
import { Link, useLocation, useNavigate } from '@tanstack/react-router';
import { Menu, Bell, Globe, Search, BarChart3, Settings, ArrowUpRight, X, Library, BookOpen, Sun, Moon } from 'lucide-react';
import { applyTheme, getTheme, type Theme } from '@/lib/theme';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useLibrary } from './library-provider';
import { QuickSearch } from './quick-search';
import { useContinueReading } from '@/hooks/use-continue-reading';
import { catalog, parserTitle, type ParserChapter } from '@/lib/native-catalog';
import { isAndroidApp } from '@/lib/android';
import { isChapterRead } from '@/lib/chapter-rules';
import { toast } from 'sonner';
import { sortChapterLinks } from '@/lib/library-types';
import { resumeTitles, readingTarget } from '@/lib/reading-flow';
import { withVisibleTypes } from '@/lib/library-types';
import { scopeToSources } from '@/lib/library-rules';
import { WebsiteSuggest } from './website-suggest';
import { websiteSuggestions } from '@/lib/search-rules';
const nav=[{to:'/',label:'Library'},{to:'/reading',label:'Reading'},{to:'/plan-to-read',label:'Plan to read'},{to:'/completed',label:'Completed'},{to:'/on-hold',label:'On hold'},{to:'/dropped',label:'Dropped'}] as const;
export function AppShell({children}:{children:ReactNode}) {
 const [menu,setMenu]=useState(false);const location=useLocation();const navigate=useNavigate();
 const {titles,sources,settings,error}=useLibrary();const search=location.search as {q?:string};const [theme,setTheme]=useState<Theme>('dark');useEffect(()=>setTheme(getTheme()),[]);
 const recent=useMemo(()=>resumeTitles(withVisibleTypes(scopeToSources(titles,sources),settings.visibleTypes)
   .filter(t=>t.status==='reading'&&(settings.showMature||!(t.mature||sources.some(s=>s.id===t.siteId&&s.adult)))),1)[0],[titles,sources,settings]);
 const resume=recent && readingTarget(recent);
 const markReading = useContinueReading(titles);
 const nativeTitle = recent && isAndroidApp() && parserTitle(recent['kotatsu']);
 const nextChapter = nativeTitle && recent && sortChapterLinks(recent.chapterLinks ?? []).find(row=>row['kotatsuChapter'] && !isChapterRead(recent,row));
 const continueAction=nativeTitle && nextChapter && recent ? <button type="button" className="resume-action" aria-label={`Continue reading ${recent.name}`} onClick={()=>{
   void catalog.read({manga:nativeTitle,chapter:nextChapter['kotatsuChapter'] as ParserChapter}).then(()=>markReading(recent,nextChapter.label?null:nextChapter.chap,nextChapter.id)).catch(()=>toast.error('Reader unavailable.'));
 }}><BookOpen size={21}/><span>Continue</span></button> : recent&&resume?.url ? <a className="resume-action" href={resume.url} onClick={()=>markReading(recent,resume.chap,resume.chapterId)} target="_blank" rel="noopener noreferrer" aria-label={`Continue reading ${recent.name}`}><BookOpen size={21}/><span>Continue</span></a> : null;
 function toggleTheme(){const next:Theme=theme==='light'?'dark':'light';applyTheme(next);setTheme(next);}
 const [query,setQuery]=useState(search.q??'');const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
 useEffect(()=>{
  const addPage=(event:Event)=>{
   const page=(event as CustomEvent<{url:string;title?:string}>).detail;
   if (page && /^https?:\/\//i.test(page.url)) void navigate({to:'/add',search:{url:page.url,...(page.title?{title:page.title}:{})}});
  };
  window.addEventListener('tomeki:add-page',addPage);
  return ()=>window.removeEventListener('tomeki:add-page',addPage);
 },[navigate]);
 const searchInput=useRef<HTMLInputElement>(null);
 const searchForm=useRef<HTMLFormElement>(null);
 const [suggestOpen,setSuggestOpen]=useState(false);const [activeIndex,setActiveIndex]=useState(-1);
 const suggestions=useMemo(()=>websiteSuggestions(sources,settings.showMature,query),[sources,settings.showMature,query]);
 const activeId=activeIndex>=0?suggestions[activeIndex]?.id:undefined;
 // Tapping or clicking anywhere outside the search bar closes the website list.
 useEffect(()=>{
  if(!suggestOpen)return;
  const outside=(e:Event)=>{if(!(e.target instanceof Node)||!searchForm.current?.contains(e.target))setSuggestOpen(false);};
  document.addEventListener('pointerdown',outside);return()=>document.removeEventListener('pointerdown',outside);
 },[suggestOpen]);
 function searchKeys(e:React.KeyboardEvent<HTMLInputElement>){
  if(e.key==='Escape'){if(suggestOpen){setSuggestOpen(false);setActiveIndex(-1);}else e.currentTarget.blur();return;}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
   e.preventDefault();if(!suggestOpen){setSuggestOpen(true);return;}
   const n=suggestions.length;if(!n)return;
   setActiveIndex(i=>e.key==='ArrowDown'?(i+1)%n:(i<=0?n-1:i-1));return;
  }
  if(e.key==='Enter'&&suggestOpen&&activeIndex>=0&&suggestions[activeIndex]){
   e.preventDefault();clearTimeout(timer.current);browseSource(suggestions[activeIndex].url);setSuggestOpen(false);setActiveIndex(-1);
  }
 }
 // "/" jumps to the search box, unless the person is already typing somewhere or a dialog is open.
 useEffect(()=>{
  function key(e:KeyboardEvent){
   if(e.key!=='/'||e.ctrlKey||e.metaKey||e.altKey||e.isComposing||e.defaultPrevented)return;
   const el=e.target instanceof HTMLElement?e.target:null;
   if(el?.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="combobox"], [role="dialog"]'))return;
   e.preventDefault();searchInput.current?.focus();searchInput.current?.select();
  }
  window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
 },[]);
 useEffect(()=>()=>clearTimeout(timer.current),[]);
 function go(q:string,immediate=false){clearTimeout(timer.current);if(immediate){navigate({to:'/',search:{q},replace:true});return;}timer.current=setTimeout(()=>navigate({to:'/',search:{q},replace:true}),200);}
 return <div className="app-shell">
  <SourceBrowser/>
  <div className="app-top">
  <header className="app-header">
   <Link to="/" className="brand no-underline" aria-label="Tomeki home"><img src="/tomeki-mark.png" alt="" width={28} height={35} className="brand-mark"/><span>Tomeki</span></Link>
   <form onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setSuggestOpen(false);}} ref={searchForm} className="search-field" onSubmit={e=>{e.preventDefault();clearTimeout(timer.current);setSuggestOpen(false);navigate({to:'/',search:{q:query}});}}>
    <Search size={20}/><input ref={searchInput} role="combobox" aria-expanded={suggestOpen} aria-controls="website-suggest" aria-autocomplete="list" aria-activedescendant={activeId?`website-suggest-${activeId}`:undefined} aria-label="Search library" aria-keyshortcuts="/" placeholder="Search your library" value={query} onFocus={()=>setSuggestOpen(true)} onClick={()=>setSuggestOpen(true)} onChange={e=>{setQuery(e.target.value);setActiveIndex(-1);setSuggestOpen(true);go(e.target.value);}} onKeyDown={searchKeys}/>{!query&&<kbd className="search-kbd" aria-hidden="true">/</kbd>}
    {(query||search.q)&&<Button type="button" variant="ghost" size="icon" aria-label="Clear search" onClick={()=>{setQuery('');go('',true);}}><X/></Button>}
    <QuickSearch/>
    {suggestOpen&&<WebsiteSuggest id="website-suggest" items={suggestions} query={query} activeId={activeId} onPick={()=>{clearTimeout(timer.current);setSuggestOpen(false);setActiveIndex(-1);}}/>}
   </form>
   <div className="header-actions">
    <Button variant="ghost" size="icon" className="text-brand-accent header-theme" aria-label={theme!=='light'?'Switch to light theme':'Switch to dark theme'} onClick={toggleTheme}>{theme!=='light'?<Sun/>:<Moon/>}</Button>
    <Button variant="ghost" size="icon" className="text-brand-accent header-menu" aria-label="Open menu" onClick={()=>setMenu(true)}><Menu/></Button>
    {continueAction}
   </div>
  </header>
  <nav aria-label="Library status" className="status-nav">{nav.map(n=><Link key={n.to} to={n.to} className={location.pathname===n.to?'active':''} aria-current={location.pathname===n.to?'page':undefined}>{n.label}</Link>)}</nav>
  </div>
  {error&&<p role="alert" className="error-note">{error}</p>}
  <main className="page-content"><div key={location.pathname} className="page-enter">{children}</div></main>
  <footer className="app-footer"><span className="flex items-center gap-2"><img src="/tomeki-mark.png" alt="" width={12} height={15} className="footer-mark"/>Tomeki</span><Link to="/settings" className="flex items-center gap-1 no-underline">Settings<ArrowUpRight size={12}/></Link></footer>
  <nav className="bottom-bar" aria-label="Quick navigation">
   <Link to="/" className={location.pathname==='/'?'active':''} aria-current={location.pathname==='/'?'page':undefined}><Library size={21}/><span>Library</span></Link>
   <Link to="/reading" className={location.pathname==='/reading'?'active':''} aria-current={location.pathname==='/reading'?'page':undefined}><BookOpen size={21}/><span>Reading</span></Link>
   {continueAction ?? <Link to="/sources"><Globe size={21}/><span>Sources</span></Link>}
   <Link to="/statistics" className={location.pathname==='/statistics'?'active':''} aria-current={location.pathname==='/statistics'?'page':undefined}><BarChart3 size={21}/><span>Stats</span></Link>
   <button type="button" onClick={()=>setMenu(true)} aria-label="Open menu"><Menu size={21}/><span>Menu</span></button>
  </nav>
  <Dialog open={menu} onOpenChange={setMenu}><DialogContent><DialogTitle>Tomeki</DialogTitle><DialogDescription className="sr-only">Navigation and appearance</DialogDescription><nav className="menu-links" aria-label="Main menu">
   {[{to:'/statistics',label:'Statistics',icon:BarChart3},{to:'/sources',label:'Sources',icon:Globe},{to:'/updates',label:'Updates',icon:Bell},{to:'/settings',label:'Settings',icon:Settings}] .map(n=><Link key={n.to} to={n.to} aria-current={location.pathname===n.to?'page':undefined} onClick={()=>setMenu(false)}><n.icon size={19}/>{n.label}</Link>)}
   <button type="button" onClick={toggleTheme}>{theme!=='light'?<Sun size={19}/>:<Moon size={19}/>}{theme!=='light'?'Light theme':'Dark theme'}</button>
   <button type="button" aria-pressed={theme==='amoled'} onClick={()=>{const next=theme==='amoled'?'dark':'amoled';applyTheme(next);setTheme(next);}}><Moon size={19}/>AMOLED black</button>
  </nav></DialogContent></Dialog>
 </div>;
}
