import { useEffect, useState, type ClipboardEvent, type FormEvent } from 'react';
import { useNavigate, Link } from '@tanstack/react-router';
import { ArrowLeft, ImagePlus, Save, Plus, X, Clipboard, Pencil } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from './ui/button';
import { useLibrary } from './library-provider';
import { Cover } from './cover';
import { SourceSearch } from './source-search';
import { emptyTitle, safeUrl, statusLabels, types, langFlags, langNames, chapterName, parseChapterInput, sortChapterLinks, type Title } from '@/lib/library-types';
import { changeProgress, changeStatus } from '@/lib/library-rules';
import { saveTitle } from '@/lib/library-db';
import { compressCover } from '@/lib/image-tools';
import { offerUndo } from '@/lib/undo';
export function TitleForm({existing}:{existing?:Title}) {
 const {sources,tags,draftName,setDraftName}=useLibrary();const navigate=useNavigate();
 const [title,setTitle]=useState<Title>(()=>existing?structuredClone(existing):{...emptyTitle(),name:draftName});
 useEffect(()=>{if(!existing)setDraftName('');},[existing,setDraftName]);
 const [image,setImage]=useState<string>();const [tagInput,setTagInput]=useState('');
  const [chapter,setChapter]=useState('');const [chapterUrl,setChapterUrl]=useState('');const [chapterLang,setChapterLang]=useState('en');const [editingLinkId,setEditingLinkId]=useState<string>();const [error,setError]=useState('');const [saving,setSaving]=useState(false);const [readingClipboard,setReadingClipboard]=useState(false);
 function patch(p:Partial<Title>){setTitle(t=>({...t,...p}));}
 async function upload(file?:File) {
  if(!file)return;if(!file.type.startsWith('image/')){setError('Choose an image file.');return;}if(file.size>15*1024*1024){setError('Choose a cover smaller than 15 MB.');return;}
  setError('');const reader=new FileReader();reader.onload=async()=>{if(typeof reader.result!=='string')return;try{setImage(await compressCover(reader.result));}catch{setImage(reader.result);}};reader.onerror=()=>setError('Could not read that image. Try another file.');reader.readAsDataURL(file);
 }
 function clipboardImage(data:DataTransfer){return Array.from(data.items).find(item=>item.kind==='file'&&item.type.startsWith('image/'))?.getAsFile()??Array.from(data.files).find(file=>file.type.startsWith('image/'));}
 async function pasteImage(e:ClipboardEvent<HTMLElement>) {const file=clipboardImage(e.clipboardData);if(!file)return;e.preventDefault();await upload(file);}
 async function pasteArea(e:ClipboardEvent<HTMLDivElement>) {e.preventDefault();e.stopPropagation();const file=clipboardImage(e.clipboardData);if(file)await upload(file);else setError('The clipboard does not contain an image. Copy an image, then try again.');}
 async function pasteFromClipboard() {
  setError('');if(!navigator.clipboard?.read){setError('Direct clipboard access is unavailable here. Long-press the paste box and choose Paste, or use the cover file picker.');return;}
  setReadingClipboard(true);
  try {
   const items=await navigator.clipboard.read();let pasted=false;
   for(const item of items){const type=item.types.find(value=>value.startsWith('image/'));if(!type)continue;const blob=await item.getType(type);await upload(new File([blob],`pasted-cover.${type.split('/')[1]??'png'}`,{type}));pasted=true;break;}
   if(!pasted)setError('The clipboard does not contain an image. Copy an image, then try again.');
  } catch {setError('Clipboard access was blocked. Allow clipboard access, or long-press the paste box and choose Paste.');} finally {setReadingClipboard(false);}
 }
 async function submit(e:FormEvent) {
  e.preventDefault();setError('');
  if(!title.name.trim()){setError('A title is required.');return;}
  if(title.url&&!safeUrl(title.url)){setError('The original URL must start with https:// or http://.');return;}
  if(!Number.isFinite(title.progress?.chap??0)||(title.progress?.chap??0)<0||(title.latest?.chap??0)<0){setError('Chapter numbers must be zero or greater.');return;}
  if(title.rating!==undefined&&(title.rating<0||title.rating>10)){setError('Rating must be between 0 and 10.');return;}
  setSaving(true);
  try {
   let next={...title,name:title.name.trim(),categories:title.categories.filter(Boolean),altNames:title.altNames.filter(Boolean),updatedAt:Date.now()};
   if(existing&&existing.progress?.chap!==title.progress?.chap)next=changeProgress({...next,progress:existing.progress},title.progress?.chap??0);
   if(existing&&existing.status!==next.status)next=changeStatus(next,next.status);
   if(!existing&&next.status==='completed')next=changeStatus(next,'completed');
   await saveTitle(next,image);if(existing)offerUndo('Title updated',existing);else toast.success('Title added');navigate({to:'/title/$id',params:{id:next.id}});
  }catch(e){setError(String(e));}finally{setSaving(false);}
 }
 function addTag(){const value=tagInput.trim();if(value&&!title.tags.includes(value))patch({tags:[...title.tags,value]});setTagInput('');}
  function sortLinks(links:Title['chapterLinks']){return sortChapterLinks(links??[]);}
  function saveLink(){
   const parsed=parseChapterInput(chapter);if(!parsed||!safeUrl(chapterUrl)){setError('Enter a chapter number or name (e.g. Special Edition) and an http(s) chapter URL.');return;}
   const links=editingLinkId
    ?(title.chapterLinks??[]).map(l=>l.id===editingLinkId?{...l,chap:parsed.chap,label:parsed.label,url:chapterUrl,lang:chapterLang}:l)
    :[...(title.chapterLinks??[]),{id:crypto.randomUUID(),chap:parsed.chap,label:parsed.label,url:chapterUrl,lang:chapterLang}];
   patch({chapterLinks:sortLinks(links)});setChapter('');setChapterUrl('');setChapterLang('en');setEditingLinkId(undefined);setError('');
  }
  function editLink(id:string){const link=title.chapterLinks?.find(l=>l.id===id);if(!link)return;setChapter(chapterName(link));setChapterUrl(link.url);setChapterLang(link.lang??'en');setEditingLinkId(id);setError('');}
  function cancelEditLink(){setChapter('');setChapterUrl('');setChapterLang('en');setEditingLinkId(undefined);}
 return <div className="title-form"><div className="page-heading"><div><div className="eyebrow">Your collection</div><h1>{existing?'Edit title':'Add title'}</h1></div><Button variant="ghost" asChild><Link to="/"><ArrowLeft/>Back</Link></Button></div>
  <form onSubmit={submit} onPaste={pasteImage}>
   <div className="form-cover"><div className="w-24 h-36 shrink-0 overflow-hidden rounded-lg">{image?<img src={image} alt="New cover" className="w-full h-full object-cover"/>:<Cover refId={title.coverRef} name={title.name} hidden={title.mature}/>}</div><div className="cover-inputs"><label className="field"><span className="flex items-center gap-2"><ImagePlus size={17}/>{existing?'Replace cover':'Upload cover'}</span><input type="file" accept="image/*" aria-label="Cover image" onChange={e=>upload(e.target.files?.[0])}/><span className="section-note">JPG, PNG or WebP · up to 15 MB</span></label><Button type="button" variant="secondary" onClick={pasteFromClipboard} disabled={readingClipboard}><Clipboard/>{readingClipboard?'Reading clipboard…':'Paste image'}</Button><div className="cover-paste" contentEditable suppressContentEditableWarning role="textbox" aria-label="Paste cover image area" onPaste={pasteArea} onKeyDown={e=>{if(e.key.length===1||e.key==='Backspace'||e.key==='Delete')e.preventDefault();}}><span>Or paste into this box</span><small>Mobile: long-press here, then Paste · PC: Ctrl/⌘ + V</small></div>{image&&<span className="success-note">Cover ready — save the title to keep it.</span>}</div></div>
   <div className="form-grid">
    <label className="field field-wide">Title *<input required aria-label="Title" value={title.name} onChange={e=>patch({name:e.target.value})}/></label>
    <div className="field-wide"><SourceSearch query={title.name}/></div>
    <label className="field field-wide">Alternative titles<textarea value={title.altNames.join('\n')} onChange={e=>patch({altNames:e.target.value.split('\n')})}/></label>
    <label className="field">Author / Artist<input value={title.author??''} onChange={e=>patch({author:e.target.value})}/></label>
    <label className="field">Type<select value={title.type} onChange={e=>patch({type:e.target.value})}>{[...new Set([...types,title.type])].map(t=><option key={t} value={t}>{t}</option>)}</select></label>
     <label className="field">Source<select value={title.siteId??''} onChange={e=>{const source=sources.find(s=>s.id===e.target.value);const previous=sources.find(s=>s.id===title.siteId)?.url;const p:Partial<Title>={siteId:e.target.value};if(source&&(!title.url||title.url===previous))p.url=source.url;patch(p);}}><option value="">No source</option>{sources.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
    <label className="field">Publication status<select value={title.pubStatus} onChange={e=>patch({pubStatus:e.target.value})}>{[...new Set(['ongoing','completed','hiatus','cancelled','upcoming','unknown',title.pubStatus])].map(t=><option key={t}>{t}</option>)}</select></label>
    <label className="field">Translation<select value={title.lang??'en'} onChange={e=>patch({lang:e.target.value})}>{Object.entries(langNames).map(([v,l])=><option key={v} value={v}>{langFlags[v]} {l}</option>)}</select></label>
    <label className="field">Reading status<select value={title.status} onChange={e=>patch({status:e.target.value})}>{Object.entries(statusLabels).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
    <label className="field">Current chapter<input type="number" min="0" step="any" value={title.progress?.chap??0} onChange={e=>patch({progress:{...title.progress,chap:Number(e.target.value),ts:title.progress?.ts??Date.now()}})}/></label>
    <label className="field">Latest chapter<input type="number" min="0" step="any" value={title.latest?.chap??0} onChange={e=>patch({latest:{...title.latest,chap:Number(e.target.value),ts:Date.now()}})}/></label>
    <label className="field">Rating / 10<input type="number" min="0" max="10" step="0.5" value={title.rating??''} onChange={e=>patch({rating:e.target.value===''?undefined:Number(e.target.value)})}/></label>
    <label className="toggle"><input type="checkbox" checked={title.favorite} onChange={e=>patch({favorite:e.target.checked})}/>Favorite</label>
    <label className="toggle"><input type="checkbox" checked={title.mature} onChange={e=>patch({mature:e.target.checked})}/>Mature content</label>
    <label className="field field-wide">Categories (comma separated)<input value={title.categories.join(', ')} onChange={e=>patch({categories:e.target.value.split(',').map(s=>s.trim())})}/></label>
    <div className="field field-wide"><span>Tags</span><div className="tags-row">{tags.map(t=>{const on=title.tags.includes(t.name);return <button type="button" key={t.id} className={on?'tag-pill is-on':'tag-pill'} aria-pressed={on} onClick={()=>patch({tags:on?title.tags.filter(x=>x!==t.name):[...title.tags,t.name]})}>{t.name}</button>;})}{title.tags.filter(t=>!tags.some(k=>k.name===t)).map(t=><button type="button" key={t} className="tag-pill is-on" aria-pressed="true" onClick={()=>patch({tags:title.tags.filter(x=>x!==t)})}>{t}</button>)}</div><div className="flex gap-2"><input aria-label="Add custom tag" placeholder="Add a custom tag…" value={tagInput} onChange={e=>setTagInput(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();addTag();}}}/><Button type="button" variant="secondary" aria-label="Add custom tag" onClick={addTag}><Plus/></Button></div></div>
    <label className="field field-wide">Notes<textarea value={title.notes} onChange={e=>patch({notes:e.target.value})}/></label>
   </div>
   <section className="form-section"><h2>Chapter links</h2><div className="form-grid"><label className="field">Chapter<input type="text" placeholder="12 or Special Edition" value={chapter} onChange={e=>setChapter(e.target.value)}/></label><label className="field">Chapter URL<input type="url" value={chapterUrl} onChange={e=>setChapterUrl(e.target.value)} placeholder="https://…"/></label><label className="field">Translation<select value={chapterLang} onChange={e=>setChapterLang(e.target.value)}>{Object.entries(langNames).map(([v,l])=><option key={v} value={v}>{langFlags[v]} {l}</option>)}</select></label></div><div className="flex gap-2 mt-4"><Button type="button" variant="secondary" onClick={saveLink}><Plus/>{editingLinkId?'Update link':'Save link'}</Button>{editingLinkId&&<Button type="button" variant="ghost" onClick={cancelEditLink}>Cancel</Button>}</div>{sortLinks(title.chapterLinks).map(link=><div className="distribution-row" key={link.id}><span>{langFlags[link.lang??'en']} Chapter {chapterName(link)}</span><a href={safeUrl(link.url)} target="_blank" rel="noopener noreferrer" className="truncate max-w-80">{link.url}</a><Button type="button" size="icon" variant="ghost" aria-label={`Edit chapter ${chapterName(link)} link`} onClick={()=>editLink(link.id)}><Pencil/></Button><Button type="button" size="icon" variant="ghost" aria-label={`Remove chapter ${chapterName(link)} link`} onClick={()=>{if(editingLinkId===link.id)cancelEditLink();patch({chapterLinks:title.chapterLinks?.filter(l=>l.id!==link.id)});}}><X/></Button></div>)}</section>
   {error&&<p role="alert" className="error-note">{error}</p>}
   <div className="flex justify-end gap-3 mt-8"><Button variant="ghost" type="button" onClick={()=>navigate({to:'/'})}>Cancel</Button><Button type="submit" disabled={saving}><Save/>{saving?'Saving…':'Save title'}</Button></div>
  </form></div>;
}