import { useState } from 'react';
import { ArrowLeft, ArrowRight, RotateCw, ArrowUpRight, Globe } from 'lucide-react';
import { useLibrary } from './library-provider';
import { Button } from './ui/button';
import { SourceLogo } from './source-logo';
import { safeUrl } from '@/lib/library-types';

function toUrl(input:string){const v=input.trim();if(!v)return '';if(/^https?:\/\//i.test(v))return safeUrl(v)??'';if(/^[\w-]+(\.[\w-]+)+(\/.*)?$/.test(v))return safeUrl('https://'+v)??'';return 'https://www.google.com/search?igu=1&q='+encodeURIComponent(v+' manga');}

export function BrowserPage(){
 const {sources,settings}=useLibrary();
 const shown=sources.filter(s=>s.enabled&&(settings.showMature||!s.adult));
 const [history,setHistory]=useState<string[]>([]);const [pos,setPos]=useState(-1);const [address,setAddress]=useState('');const [reload,setReload]=useState(0);
 const current=history[pos]??'';
 function go(input:string){const url=toUrl(input);if(!url)return;const next=[...history.slice(0,pos+1),url];setHistory(next);setPos(next.length-1);setAddress(url);}
 function step(d:number){const p=pos+d;if(p<0||p>=history.length)return;setPos(p);setAddress(history[p]??'');}
 return <div className="browser-page">
  <div className="browser-bar">
   <Button variant="ghost" size="icon" aria-label="Back" disabled={pos<=0} onClick={()=>step(-1)}><ArrowLeft/></Button>
   <Button variant="ghost" size="icon" aria-label="Forward" disabled={pos>=history.length-1} onClick={()=>step(1)}><ArrowRight/></Button>
   <Button variant="ghost" size="icon" aria-label="Reload" disabled={!current} onClick={()=>setReload(r=>r+1)}><RotateCw/></Button>
   <form className="browser-address" onSubmit={e=>{e.preventDefault();go(address);}}><Globe size={18}/><input aria-label="Address" placeholder="Type a website or search" value={address} onChange={e=>setAddress(e.target.value)}/></form>
   <Button variant="secondary" asChild={!!current} disabled={!current}>{current?<a href={current} target="_blank" rel="noopener noreferrer">Open<ArrowUpRight/></a>:<span>Open<ArrowUpRight/></span>}</Button>
  </div>
  <div className="browser-sources">{shown.map(s=><button key={s.id} type="button" className={'browser-source'+(current.startsWith(safeUrl(s.url)??'#')?' is-on':'')} onClick={()=>go(s.url)}><SourceLogo id={s.id}/>{s.name}</button>)}</div>
  {current?<div className="browser-view">
   <p className="browser-note">Page blank or "refused to connect"? That site blocks being shown inside apps — <a href={current} target="_blank" rel="noopener noreferrer">open it in a new tab</a>.</p>
   <iframe key={current+reload} src={current} title="Browser" referrerPolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-forms allow-popups"/>
  </div>:<div className="browser-empty"><Globe size={40}/><h1>Browser</h1><p>Pick a source above or type a website to start browsing.</p></div>}
 </div>;
}
