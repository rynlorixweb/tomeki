import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './ui/dialog';
import { Link } from '@tanstack/react-router';
import { safeUrl } from '@/lib/library-types';
export function SourceBrowser() {
  const [url,setUrl]=useState('');
  useEffect(()=>{
    function open(event:Event){const link=safeUrl((event as CustomEvent<string>).detail);if(link)setUrl(link);}
    window.addEventListener('tomeki:browse',open);
    return ()=>window.removeEventListener('tomeki:browse',open);
  },[]);
  return <Dialog open={!!url} onOpenChange={open=>!open&&setUrl('')}><DialogContent className="source-browser">
    <header><DialogTitle>{url?new URL(url).host:''}</DialogTitle><Link to="/add" onClick={()=>setUrl('')}>Add to library</Link><a href={url} target="_blank" rel="noopener noreferrer">Open externally ↗</a></header>
    <DialogDescription className="sr-only">Open externally if this site prevents embedding.</DialogDescription>
    {url&&<iframe key={url} title="Source website" src={url} sandbox="allow-forms allow-scripts allow-presentation" referrerPolicy="no-referrer"/>}
  </DialogContent></Dialog>;
}
