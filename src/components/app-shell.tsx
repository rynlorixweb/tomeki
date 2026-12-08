import { Link, useLocation, useNavigate } from '@tanstack/react-router';
import { Menu, Globe, Search, Plus, BarChart3, Settings, ArrowUpRight, X, Library, BookOpen, Sun, Moon } from 'lucide-react';
import { applyTheme, getTheme, type Theme } from '@/lib/theme';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useLibrary } from './library-provider';
import { QuickSearch } from './quick-search';
import { WebsiteSuggest } from './website-suggest';
import { websiteSuggestions } from '@/lib/search-rules';
const nav=[{to:'/',label:'Library',status:''},{to:'/reading',label:'Reading',status:'reading'},{to:'/plan-to-read',label:'Plan to read',status:'plan'},{to:'/completed',label:'Completed',status:'completed'},{to:'/on-hold',label:'On hold',status:'on_hold'},{to:'/dropped',label:'Dropped',status:'dropped'}] as const;
export function AppShell({children}:{children:ReactNode}) {
 const [menu,setMenu]=useState(false);const location=useLocation();const navigate=useNavigate();
 const {titles,sources,settings,error}=useLibrary();const search=location.search as {q?:string};const [theme,setTheme]=useState<Theme>('dark');useEffect(()=>setTheme(getTheme()),[]);
 function toggleTheme(){const next:Theme=theme==='dark'?'light':'dark';applyTheme(next);setTheme(next);}
 const [query,setQuery]=useState('');const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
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
   e.preventDefault();window.open(suggestions[activeIndex].url,'_blank','noopener,noreferrer');setSuggestOpen(false);setActiveIndex(-1);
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
 const visible=titles.filter(t=>settings.showMature||(!t.mature&&!sources.find(s=>s.id===t.siteId)?.adult));
 return <div className="app-shell">
  <div className="app-top">
  <header className="app-header">
   <Link to="/" className="brand no-underline" aria-label="Tomeki home"><img src="/tomeki-mark.png" alt="" width={28} height={35} className="brand-mark"/><span>Tomeki</span></Link>
   <form ref={searchForm} className="search-field" onSubmit={e=>{e.preventDefault();clearTimeout(timer.current);setSuggestOpen(false);navigate({to:'/',search:{q:query}});}}>
    <Search size={20}/><input ref={searchInput} role="combobox" aria-expanded={suggestOpen} aria-controls="website-suggest" aria-autocomplete="list" aria-activedescendant={activeId?`website-suggest-${activeId}`:undefined} aria-label="Search library" aria-keyshortcuts="/" placeholder="Search your library" value={query} onFocus={()=>setSuggestOpen(true)} onClick={()=>setSuggestOpen(true)} onChange={e=>{setQuery(e.target.value);setActiveIndex(-1);setSuggestOpen(true);go(e.target.value);}} onKeyDown={searchKeys}/>{!query&&<kbd className="search-kbd" aria-hidden="true">/</kbd>}
    {(query||search.q)&&<Button type="button" variant="ghost" size="icon" aria-label="Clear search" onClick={()=>{setQuery('');go('',true);}}><X/></Button>}
    <QuickSearch/>
    {suggestOpen&&<WebsiteSuggest id="website-suggest" items={suggestions} query={query} activeId={activeId} onPick={()=>{setSuggestOpen(false);setActiveIndex(-1);}}/>}
   </form>
   <div className="header-actions">
    <Button variant="ghost" size="icon" className="text-brand-accent header-theme" aria-label={theme==='dark'?'Switch to light theme':'Switch to dark theme'} onClick={toggleTheme}>{theme==='dark'?<Sun/>:<Moon/>}</Button>
    <Button variant="ghost" size="icon" className="text-brand-accent header-menu" aria-label="Open menu" onClick={()=>setMenu(true)}><Menu/></Button>
    <Button asChild className="header-add"><Link to="/add" aria-current={location.pathname==='/add'?'page':undefined}><Plus/>Add title</Link></Button>
   </div>
  </header>
  <nav aria-label="Library status" className="status-nav">{nav.map(n=><Link key={n.to} to={n.to} className={location.pathname===n.to?'active':''} aria-current={location.pathname===n.to?'page':undefined}>{n.label}<span className="nav-count">{n.status?visible.filter(t=>t.status===n.status).length:visible.length}</span></Link>)}</nav>
  </div>
  {error&&<p role="alert" className="error-note">{error}</p>}
  <main className="page-content"><div key={location.pathname} className="page-enter">{children}</div></main>
  <footer className="app-footer"><span className="flex items-center gap-2"><img src="/tomeki-mark.png" alt="" width={12} height={15} className="footer-mark"/>Tomeki</span><Link to="/settings" className="flex items-center gap-1 no-underline">Settings<ArrowUpRight size={12}/></Link></footer>
  <nav className="bottom-bar" aria-label="Quick navigation">
   <Link to="/" className={location.pathname==='/'?'active':''} aria-current={location.pathname==='/'?'page':undefined}><Library size={21}/><span>Library</span></Link>
   <Link to="/reading" className={location.pathname==='/reading'?'active':''} aria-current={location.pathname==='/reading'?'page':undefined}><BookOpen size={21}/><span>Reading</span></Link>
   <Link to="/add" className="bar-add" aria-label="Add title" aria-current={location.pathname==='/add'?'page':undefined}><span className="bar-add-icon"><Plus size={22}/></span><span>Add</span></Link>
   <Link to="/statistics" className={location.pathname==='/statistics'?'active':''} aria-current={location.pathname==='/statistics'?'page':undefined}><BarChart3 size={21}/><span>Stats</span></Link>
   <button type="button" onClick={()=>setMenu(true)} aria-label="Open menu"><Menu size={21}/><span>Menu</span></button>
  </nav>
  <Dialog open={menu} onOpenChange={setMenu}><DialogContent><DialogTitle>Tomeki</DialogTitle><DialogDescription className="sr-only">Navigation and appearance</DialogDescription><nav className="menu-links" aria-label="Main menu">
   {[{to:'/add',label:'Add title',icon:Plus},{to:'/statistics',label:'Statistics',icon:BarChart3},{to:'/sources',label:'Sources',icon:Globe},{to:'/settings',label:'Settings',icon:Settings}] .map(n=><Link key={n.to} to={n.to} aria-current={location.pathname===n.to?'page':undefined} onClick={()=>setMenu(false)}><n.icon size={19}/>{n.label}</Link>)}
   <button type="button" onClick={toggleTheme}>{theme==='dark'?<Sun size={19}/>:<Moon size={19}/>}{theme==='dark'?'Light theme':'Dark theme'}</button>
  </nav></DialogContent></Dialog>
 </div>;
}
