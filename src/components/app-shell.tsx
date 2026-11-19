import { Compass, Link, useLocation, useNavigate } from '@tanstack/react-router';
import { Compass, Menu, Globe, Plus, BarChart3, CalendarDays, Settings, ArrowUpRight, ShieldCheck, X } from 'lucide-react';
import monogramAsset from '@/assets/manga-monogram.png.asset.json';
import logoAsset from '@/assets/manga-logo.png.asset.json';
import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useLibrary } from './library-provider';
const nav=[{to:'/',label:'Home',status:''},{to:'/reading',label:'Reading',status:'reading'},{to:'/plan-to-read',label:'Plan to read',status:'plan'},{to:'/completed',label:'Completed',status:'completed'},{to:'/on-hold',label:'On hold',status:'on_hold'},{to:'/dropped',label:'Dropped',status:'dropped'}] as const;
export function AppShell({children}:{children:ReactNode}) {
 const [menu,setMenu]=useState(false);const location=useLocation();const navigate=useNavigate();
 const {titles,sources,settings,error}=useLibrary();const search=location.search as {q?:string};const [query,setQuery]=useState('');
 const visible=titles.filter(t=>settings.showMature||(!t.mature&&!sources.find(s=>s.id===t.siteId)?.adult));
 return <div className="app-shell">
  <header className="app-header">
   <Link to="/" className="brand no-underline"><img src={monogramAsset.url} alt="" className="brand-mark"/><span>Manga Management</span></Link>
   <form className="search-field" onSubmit={e=>{e.preventDefault();navigate({to:'/',search:{q:query}});}}>
    <Globe size={20}/><input aria-label="Search library" placeholder="Search your library" value={query} onChange={e=>{setQuery(e.target.value);navigate({to:'/',search:{q:e.target.value},replace:true});}}/>
    {(query||search.q)&&<Button type="button" variant="ghost" size="icon" aria-label="Clear search" onClick={()=>{setQuery('');navigate({to:'/',search:{q:''},replace:true});}}><X/></Button>}
   </form>
   <span className="device-label"><span className="device-dot"/>Stored on this device</span>
   <Button variant="ghost" size="icon" className="text-brand-accent" aria-label="Open menu" onClick={()=>setMenu(true)}><Menu/></Button>
  </header>
  <nav aria-label="Library status" className="status-nav">{nav.map(n=><Link key={n.to} to={n.to} className={location.pathname===n.to?'active':''}>{n.label}<span className="nav-count">{n.status?visible.filter(t=>t.status===n.status).length:visible.length}</span></Link>)}</nav>
  {error&&<p role="alert" className="error-note">{error}</p>}
  <main className="page-content">{children}</main>
  <footer className="app-footer"><span className="flex items-center gap-2"><img src={monogramAsset.url} alt="" className="footer-mark"/>Manga Management</span><span className="flex items-center gap-2"><ShieldCheck size={13}/>Your library. Your device.</span><Link to="/settings" className="flex items-center gap-1 no-underline">Backup & settings<ArrowUpRight size={12}/></Link></footer>
  <Dialog open={menu} onOpenChange={setMenu}><DialogContent><DialogTitle>Manga Management</DialogTitle><DialogDescription>Your personal library</DialogDescription><img src={logoAsset.url} alt="Manga Management" className="menu-logo"/><nav className="menu-links" aria-label="Main menu">
   {[{to:'/add',label:'Add title',icon:Plus},{to:'/statistics',label:'Statistics',icon:BarChart3},{to:'/upcoming',label:'Upcoming',icon:CalendarDays},{to:'/browser',label:'Browser',icon:Compass},{to:'/sources',label:'Sources',icon:Globe},{to:'/settings',label:'Settings & Import',icon:Settings}] .map(n=><Link key={n.to} to={n.to} onClick={()=>setMenu(false)}><n.icon size={19}/>{n.label}</Link>)}
  </nav></DialogContent></Dialog>
 </div>;
}