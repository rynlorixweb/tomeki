import { sourceDomain } from '@/lib/search-rules';
import { DiscoveryCatalog } from './discovery-catalog';
import { isAndroidApp } from '@/lib/android';
import { useState } from 'react';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useLibrary } from './library-provider';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './ui/dialog';
import { SourceRow } from './source-row';
import { safeUrl,type Source } from '@/lib/library-types';
import { getDB } from '@/lib/library-db';
export function SourcesPage() {
 const {sources,titles}=useLibrary();const [editing,setEditing]=useState<Source>();const [deleting,setDeleting]=useState<Source>();const [error,setError]=useState('');
 const linkedIds=new Set(titles.map(t=>t.siteId));
 const shownSources=[...sources].sort((a,b)=>Number(linkedIds.has(b.id))-Number(linkedIds.has(a.id)) || a.name.localeCompare(b.name));
 async function save(){if(!editing)return;if(!editing.name.trim()||!safeUrl(editing.url)){setError('Enter a source name and valid http(s) URL.');return;}if(sources.some(s=>s.id!==editing.id&&(safeUrl(s.url)===safeUrl(editing.url)||s.name.toLowerCase()===editing.name.toLowerCase()))){setError('This source already exists.');return;}try{await getDB().sources.put({...editing,name:editing.name.trim()});setEditing(undefined);toast.success('Source saved');}catch(e){setError(String(e));}}
 return <section className="sources-page"><div className="page-heading"><h1>Sources</h1></div><div className="source-page-actions"><DiscoveryCatalog native={isAndroidApp()}/><Button variant="secondary" onClick={()=>{setError('');setEditing({id:crypto.randomUUID(),name:'',url:'',category:'Custom',enabled:true,adult:false,builtin:false});}}><Plus/>Add source</Button></div>{sources.some(s=>s.focus===true)&&<p className="section-note" role="status">Library filter: {sources.filter(s=>s.focus===true).map(s=>s.name).join(', ')}.</p>}<div className="managed-sources">{shownSources.map(s=><div className="managed-source" key={s.id}>
    <SourceRow source={s} href={safeUrl(s.url)} hint={sourceDomain(s,sources)} aria-label={`Open ${s.name}`}/>
    <Button variant="ghost" size="icon" aria-label={`Edit ${s.name}`} onClick={()=>{setEditing({...s});setError('');}}><Pencil/></Button>
  </div>)}</div>
  <Dialog open={!!editing} onOpenChange={open=>!open&&setEditing(undefined)}><DialogContent><DialogTitle>{sources.some(s=>s.id===editing?.id)?'Edit source':'Add source'}</DialogTitle><DialogDescription className="sr-only">Source name and website.</DialogDescription><form onSubmit={e=>{e.preventDefault();save();}} className="grid gap-4"><label className="field">Name<input required value={editing?.name??''} onChange={e=>setEditing(s=>s?{...s,name:e.target.value}:s)}/></label><label className="field">Website URL<input required type="url" value={editing?.url??''} onChange={e=>setEditing(s=>s?{...s,url:e.target.value}:s)}/></label><label className="field">Category<input value={editing?.category??''} onChange={e=>setEditing(s=>s?{...s,category:e.target.value}:s)}/></label><label className="toggle"><input type="checkbox" checked={editing?.adult??false} onChange={e=>setEditing(s=>s?{...s,adult:e.target.checked}:s)}/>Mature source</label><label className="toggle"><input type="checkbox" checked={editing?.enabled??true} onChange={e=>setEditing(s=>s?{...s,enabled:e.target.checked}:s)}/>Show shortcut</label><label className="toggle"><input type="checkbox" checked={editing?.focus===true} onChange={e=>setEditing(s=>s?{...s,focus:e.target.checked}:s)}/>Only this source in library</label>
  {editing&&!editing.builtin&&sources.some(s=>s.id===editing.id)&&<Button variant="ghost" type="button" onClick={()=>{setDeleting(editing);setEditing(undefined);}}><Trash2/>Delete source</Button>}{error&&<p role="alert" className="error-note">{error}</p>}<Button type="submit">Save source</Button></form></DialogContent></Dialog>
  <Dialog open={!!deleting} onOpenChange={open=>!open&&setDeleting(undefined)}><DialogContent><DialogTitle>Delete {deleting?.name}?</DialogTitle><DialogDescription>Move linked titles to another source before deleting.</DialogDescription><div className="dialog-actions"><Button variant="ghost" onClick={()=>setDeleting(undefined)}>Cancel</Button><Button variant="destructive" onClick={async()=>{if(!deleting)return;if(titles.some(t=>t.siteId===deleting.id)){toast.error('Change linked titles to another source first.');return;}await getDB().sources.delete(deleting.id);setDeleting(undefined);}}>Delete source</Button></div></DialogContent></Dialog>
 </section>;
}