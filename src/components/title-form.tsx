import { useEffect, useMemo, useRef, useState, type ClipboardEvent, type FormEvent } from 'react';
import { useNavigate, Link } from '@tanstack/react-router';
import { ArrowLeft, ChevronDown, ImagePlus, Save, Plus, X, Clipboard, Pencil, Link2, ClipboardPaste } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from './ui/button';
import { useLibrary } from './library-provider';
import { Cover } from './cover';
import { emptyTitle, safeUrl, statusLabels, types, langFlags, langNames, chapterName, parseChapterInput, sortChapterLinks, type Title } from '@/lib/library-types';
import { changeProgress, changeStatus } from '@/lib/library-rules';
import { saveTitle } from '@/lib/library-db';
import { compressCover } from '@/lib/image-tools';
import { offerUndo } from '@/lib/undo';
import { applyGuess, cleanTitleText, extractUrl, parseLink } from '@/lib/link-import';
import { findDuplicates } from '@/lib/duplicates';
import { parseScriptMessage, READY_MESSAGE, type ScriptPayload } from '@/lib/script-bridge';
/** Optional details worth showing open when editing a title that already has some. */
function hasDetails(t:Title){return t.altNames.some(Boolean)||!!t.author||t.rating!==undefined||t.categories.some(Boolean)||!!t.notes||t.favorite||t.mature||t.pubStatus!=='ongoing'||(t.lang??'en')!=='en';}
function FormSection({id,title,hint,open,onToggle,children}:{id:string;title:string;hint?:string;open:boolean;onToggle:()=>void;children:React.ReactNode}) {
 return <section className="form-collapse"><button type="button" className="form-collapse-head" aria-expanded={open} aria-controls={id} onClick={onToggle}><span><strong>{title}</strong>{hint&&<small>{hint}</small>}</span><ChevronDown size={18} className={open?'is-open':''}/></button>{open&&<div id={id} className="form-collapse-body">{children}</div>}</section>;
}
export function TitleForm({existing,shared}:{existing?:Title;shared?:{url?:string;text?:string;title?:string}}) {
 const {titles,sources,tags,draftName,setDraftName}=useLibrary();const navigate=useNavigate();
 const [title,setTitle]=useState<Title>(()=>existing?structuredClone(existing):{...emptyTitle(),name:draftName});
 useEffect(()=>{if(!existing)setDraftName('');},[existing,setDraftName]);
 const [image,setImage]=useState<string>();const [tagInput,setTagInput]=useState('');
  const [chapter,setChapter]=useState('');const [chapterUrl,setChapterUrl]=useState('');const [chapterLang,setChapterLang]=useState('en');const [editingLinkId,setEditingLinkId]=useState<string>();const [error,setError]=useState('');const [saving,setSaving]=useState(false);const [readingClipboard,setReadingClipboard]=useState(false);const [showPasteBox,setShowPasteBox]=useState(false);
  const [open,setOpen]=useState(()=>({details:!!existing&&hasDetails(existing),tags:!!existing&&existing.tags.length>0,links:!!existing&&(existing.chapterLinks?.length??0)>0}));
  const toggleSection=(key:'details'|'tags'|'links')=>setOpen(o=>({...o,[key]:!o[key]}));
 function patch(p:Partial<Title>){setTitle(t=>({...t,...p}));}
 const dupes=useMemo(()=>findDuplicates(titles,{name:title.name,altNames:title.altNames,urls:[title.url,...(title.chapterLinks??[]).map(l=>l.url)],excludeId:existing?.id}),[titles,title.name,title.altNames,title.url,title.chapterLinks,existing?.id]);
 const autoName=useRef('');const live=useRef({sources,titles});live.current={sources,titles};
 const [linkText,setLinkText]=useState('');const [linkNote,setLinkNote]=useState<{ok:boolean;text:string}>();
 function fillFromLink(raw:string,pageTitle?:string) {
  const guess=parseLink(raw,sources,pageTitle);
  if(!guess){setLinkNote({ok:false,text:'That does not look like a web link. Paste the full address, starting with https://'});return;}
  autoName.current=guess.name||autoName.current;
  setTitle(t=>applyGuess(t,guess));
  if(guess.chap!==undefined)setOpen(o=>({...o,links:true}));
  if(guess.author)setOpen(o=>({...o,details:true}));
  const parts=[guess.sourceName??guess.host,guess.name||'no title found in the link',guess.chap!==undefined?`Chapter ${guess.chap}`:''].filter(Boolean);
  const noTitle=!guess.name&&!title.name.trim();
  setLinkNote({ok:true,text:noTitle?`Link saved from ${guess.sourceName??guess.host}. The address has only a number, so the title can't be read from it. On the page, long-press the title, tap Copy, then tap Paste title below (or just type it).`:`Filled from link: ${parts.join(' · ')}. Check the details, then save.`});
  setLinkText('');
  if(noTitle)setTimeout(()=>{const el=document.querySelector<HTMLInputElement>('input[aria-label="Title"]');el?.scrollIntoView({block:'center'});el?.focus({preventScroll:true});},60);
 }
 useEffect(()=>{
  if(existing||!shared)return;
  const raw=extractUrl(shared.url,shared.text,shared.title);
  if(!raw)return;
  fillFromLink(raw,shared.title??shared.text?.replace(/https?:\/\/\S+/g,'').trim());
  navigate({to:'/add',search:{},replace:true});
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[]);
function receiveScript(p:ScriptPayload) {
  const {sources:src}=live.current;
  const cleaned=p.name?cleanTitleText(p.name):undefined;
  const guess=p.url?parseLink(p.url,src):undefined;
  setTitle(t=>{
   let n=guess?applyGuess(t,guess):t;
   if(cleaned?.name&&(!n.name.trim()||n.name===autoName.current))n={...n,name:cleaned.name};
   const author=p.author??cleaned?.author;
   if(author&&!n.author)n={...n,author};
   if(p.mature)n={...n,mature:true};
   return n;
  });
  if(cleaned?.name)autoName.current=cleaned.name;
  if(p.author||cleaned?.author)setOpen(o=>({...o,details:true}));
  if(p.cover){const cover=p.cover;compressCover(cover).then(setImage).catch(()=>setImage(cover));}
  setLinkNote({ok:true,text:`Received from the Tomeki userscript: ${[cleaned?.name,p.cover?'cover':''].filter(Boolean).join(' · ')||'link'}. Check the details, then save.`});
 }
 useEffect(()=>{
  if(existing)return;
  const onMessage=(e:MessageEvent)=>{const p=parseScriptMessage(e.data);if(p)receiveScript(p);};
  window.addEventListener('message',onMessage);
  // Tell the page that opened this tab (the userscript) that the form is ready for its data.
  try{window.opener?.postMessage({type:READY_MESSAGE,v:1},'*');}catch{/* no opener */}
  return()=>window.removeEventListener('message',onMessage);
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[]);
 async function pasteTitle() {
  try{
   const text=(await navigator.clipboard.readText()).trim().split('\n')[0]??'';
   if(!text){setLinkNote({ok:false,text:'The clipboard is empty. Copy the title from the page first, then try again.'});return;}
   if(extractUrl(text)){setLinkNote({ok:false,text:'That is a link, not a title. Copy the title text from the page instead.'});return;}
   const c=cleanTitleText(text);
   patch({name:c.name,...(c.author&&!title.author?{author:c.author}:{})});
   if(c.author&&!title.author)setOpen(o=>({...o,details:true}));
   setLinkNote({ok:true,text:`Title set to “${c.name}”${c.author&&!title.author?` · author ${c.author}`:''}. Check the details, then save.`});
  }catch{setLinkNote({ok:false,text:'Clipboard access was blocked. Type the title in the Title field instead.'});}
 }
 async function pasteLink() {
  try{const text=await navigator.clipboard.readText();if(text.trim())fillFromLink(text);else setLinkNote({ok:false,text:'The clipboard is empty. Copy a link first, then try again.'});}
  catch{setLinkNote({ok:false,text:'Clipboard access was blocked. Long-press the box below and choose Paste instead.'});}
 }
 async function upload(file?:File) {
  if(!file)return;if(!file.type.startsWith('image/')){setError('Choose an image file.');return;}if(file.size>15*1024*1024){setError('Choose a cover smaller than 15 MB.');return;}
  setError('');const reader=new FileReader();reader.onload=async()=>{if(typeof reader.result!=='string')return;try{setImage(await compressCover(reader.result));}catch{setImage(reader.result);}};reader.onerror=()=>setError('Could not read that image. Try another file.');reader.readAsDataURL(file);
 }
 function clipboardImage(data:DataTransfer){return Array.from(data.items).find(item=>item.kind==='file'&&item.type.startsWith('image/'))?.getAsFile()??Array.from(data.files).find(file=>file.type.startsWith('image/'));}
 async function pasteImage(e:ClipboardEvent<HTMLElement>) {const file=clipboardImage(e.clipboardData);if(!file)return;e.preventDefault();await upload(file);}
 async function pasteArea(e:ClipboardEvent<HTMLDivElement>) {e.preventDefault();e.stopPropagation();const file=clipboardImage(e.clipboardData);if(file)await upload(file);else setError('The clipboard does not contain an image. Copy an image, then try again.');}
 async function pasteFromClipboard() {
  setError('');if(!navigator.clipboard?.read){setShowPasteBox(true);setError('Direct clipboard access is unavailable here. Long-press the paste box and choose Paste, or tap the cover to pick a file.');return;}
  setReadingClipboard(true);
  try {
   const items=await navigator.clipboard.read();let pasted=false;
   for(const item of items){const type=item.types.find(value=>value.startsWith('image/'));if(!type)continue;const blob=await item.getType(type);await upload(new File([blob],`pasted-cover.${type.split('/')[1]??'png'}`,{type}));pasted=true;break;}
   if(!pasted){setShowPasteBox(true);setError('The clipboard does not contain an image. Copy an image, then try again.');}
  } catch {setShowPasteBox(true);setError('Clipboard access was blocked. Allow clipboard access, or long-press the paste box and choose Paste.');} finally {setReadingClipboard(false);}
 }
 async function submit(e:FormEvent) {
  e.preventDefault();setError('');
  if(!title.name.trim()){setError('A title is required.');return;}
  if(title.url&&!safeUrl(title.url)){setError('The original URL must start with https:// or http://.');return;}
  if(!Number.isFinite(title.progress?.chap??0)||(title.progress?.chap??0)<0||(title.latest?.chap??0)<0){setError('Chapter numbers must be zero or greater.');return;}
  if(title.rating!==undefined&&(title.rating<0||title.rating>10)){setOpen(o=>({...o,details:true}));setError('Rating must be between 0 and 10.');return;}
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
 const hasCover=!!image||!!title.coverRef||!!title.coverUrl;
 const linkCount=title.chapterLinks?.length??0;
 return <div className="title-form"><div className="page-heading"><h1>{existing?'Edit title':'Add title'}</h1><Button variant="ghost" asChild><Link to="/"><ArrowLeft/>Back</Link></Button></div>
  {!existing&&<section className="link-box" aria-label="Add from a link">
   <div className="link-box-head"><Link2 size={18}/><div><strong>Add from a link</strong><span className="section-note">Paste a chapter or series link. Tomeki only reads the text of the link; nothing is fetched from the site.</span></div></div>
   <div className="link-box-row"><input inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false} aria-label="Chapter or series link" placeholder="https://…" value={linkText} onChange={e=>setLinkText(e.target.value)} onPaste={e=>{const text=e.clipboardData.getData('text');if(!text)return;e.preventDefault();fillFromLink(text);}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();if(linkText.trim())fillFromLink(linkText);}}}/><Button type="button" variant="secondary" onClick={pasteLink}><ClipboardPaste/>Paste</Button><Button type="button" disabled={!linkText.trim()} onClick={()=>fillFromLink(linkText)}>Fill</Button></div>
   <p className="section-note">On Firefox, Kiwi or desktop? <a className="underline" href="/tomeki.user.js">Install the userscript</a> to add a title with its cover in one tap from the manga page.</p>
   {linkNote&&<p role="status" className={linkNote.ok?'success-note':'error-note'}>{linkNote.text}</p>}
   {linkNote?.ok&&!title.name.trim()&&<Button type="button" variant="secondary" onClick={pasteTitle}><ClipboardPaste/>Paste title</Button>}
  </section>}
  <form onSubmit={submit} onPaste={pasteImage}>
   <div className="form-card">
    <div className="form-hero">
     <div className="cover-col">
      <label className={hasCover?'cover-tile has-cover':'cover-tile'}>
       <input type="file" accept="image/*" aria-label="Cover image" className="sr-only" onChange={e=>upload(e.target.files?.[0])}/>
       {image?<img src={image} alt="New cover"/>:title.coverRef||title.coverUrl?<Cover refId={title.coverRef} url={title.coverUrl} name={title.name} hidden={title.mature}/>:<span className="cover-tile-empty"><ImagePlus size={22}/>Add cover</span>}
       {hasCover&&<span className="cover-tile-badge">{existing?'Replace':'Change'}</span>}
      </label>
      <Button type="button" variant="ghost" size="sm" onClick={pasteFromClipboard} disabled={readingClipboard}><Clipboard/>{readingClipboard?'Reading…':'Paste image'}</Button>
     </div>
     <div className="hero-fields">
      <label className="field field-title">Title *<input required aria-label="Title" value={title.name} onChange={e=>patch({name:e.target.value})}/></label>
      <label className="field">Type<select value={title.type} onChange={e=>patch({type:e.target.value})}>{[...new Set([...types,title.type])].map(t=><option key={t} value={t}>{t}</option>)}</select></label>
     </div>
    </div>
    {image&&<span className="success-note">Cover ready — save the title to keep it.</span>}
    {showPasteBox&&<div className="cover-paste" contentEditable suppressContentEditableWarning role="textbox" aria-label="Paste cover image area" onPaste={pasteArea} onKeyDown={e=>{if(e.key.length===1||e.key==='Backspace'||e.key==='Delete')e.preventDefault();}}><span>Paste into this box</span><small>Mobile: long-press here, then Paste · PC: Ctrl/⌘ + V</small></div>}
    <div className="form-basics">
     <label className="field">Source<select value={title.siteId??''} onChange={e=>{const source=sources.find(s=>s.id===e.target.value);const previous=sources.find(s=>s.id===title.siteId)?.url;const p:Partial<Title>={siteId:e.target.value};if(source&&(!title.url||title.url===previous))p.url=source.url;patch(p);}}><option value="">No source</option>{sources.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
     <label className="field">Reading status<select value={title.status} onChange={e=>patch({status:e.target.value})}>{Object.entries(statusLabels).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
     <label className="field">Current chapter<input type="number" min="0" step="any" inputMode="decimal" value={title.progress?.chap??0} onChange={e=>patch({progress:{...title.progress,chap:Number(e.target.value),ts:title.progress?.ts??Date.now()}})}/></label>
     <label className="field">Latest chapter<input type="number" min="0" step="any" inputMode="decimal" value={title.latest?.chap??0} onChange={e=>patch({latest:{...title.latest,chap:Number(e.target.value),ts:Date.now()}})}/></label>
    </div>
   </div>
   <div className="form-collapses">
    <FormSection id="form-details" title="More details" hint="Alternative titles, author, rating, notes…" open={open.details} onToggle={()=>toggleSection('details')}>
     <div className="form-fields">
      <label className="field field-wide">Alternative titles (one per line)<textarea rows={3} value={title.altNames.join('\n')} onChange={e=>patch({altNames:e.target.value.split('\n')})}/></label>
      <label className="field">Author / Artist<input value={title.author??''} onChange={e=>patch({author:e.target.value})}/></label>
      <label className="field">Rating / 10<input type="number" min="0" max="10" step="0.5" inputMode="decimal" value={title.rating??''} onChange={e=>patch({rating:e.target.value===''?undefined:Number(e.target.value)})}/></label>
      <label className="field">Publication status<select value={title.pubStatus} onChange={e=>patch({pubStatus:e.target.value})}>{[...new Set(['ongoing','completed','hiatus','cancelled','upcoming','unknown',title.pubStatus])].map(t=><option key={t}>{t}</option>)}</select></label>
      <label className="field">Translation<select value={title.lang??'en'} onChange={e=>patch({lang:e.target.value})}>{Object.entries(langNames).map(([v,l])=><option key={v} value={v}>{langFlags[v]} {l}</option>)}</select></label>
      <label className="field field-wide">Categories (comma separated)<input value={title.categories.join(', ')} onChange={e=>patch({categories:e.target.value.split(',').map(s=>s.trim())})}/></label>
      <label className="field field-wide">Notes<textarea rows={3} value={title.notes} onChange={e=>patch({notes:e.target.value})}/></label>
      <div className="form-toggles field-wide"><label className="toggle"><input type="checkbox" checked={title.favorite} onChange={e=>patch({favorite:e.target.checked})}/>Favorite</label><label className="toggle"><input type="checkbox" checked={title.mature} onChange={e=>patch({mature:e.target.checked})}/>Mature content</label></div>
     </div>
    </FormSection>
    <FormSection id="form-tags" title="Tags" hint={title.tags.length?`${title.tags.length} selected`:'None selected'} open={open.tags} onToggle={()=>toggleSection('tags')}>
     <div className="tags-row">{tags.map(t=>{const on=title.tags.includes(t.name);return <button type="button" key={t.id} className={on?'tag-pill is-on':'tag-pill'} aria-pressed={on} onClick={()=>patch({tags:on?title.tags.filter(x=>x!==t.name):[...title.tags,t.name]})}>{t.name}</button>;})}{title.tags.filter(t=>!tags.some(k=>k.name===t)).map(t=><button type="button" key={t} className="tag-pill is-on" aria-pressed="true" onClick={()=>patch({tags:title.tags.filter(x=>x!==t)})}>{t}</button>)}</div>
     <div className="flex gap-2"><input className="tag-input" aria-label="Add custom tag" placeholder="Add a custom tag…" value={tagInput} onChange={e=>setTagInput(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();addTag();}}}/><Button type="button" variant="secondary" aria-label="Add custom tag" onClick={addTag}><Plus/></Button></div>
    </FormSection>
    <FormSection id="form-links" title="Chapter links" hint={linkCount?`${linkCount} saved`:'Open a specific chapter straight from Tomeki'} open={open.links} onToggle={()=>toggleSection('links')}>
     <div className="form-fields">
      <label className="field">Chapter<input type="text" placeholder="12 or Special Edition" value={chapter} onChange={e=>setChapter(e.target.value)}/></label>
      <label className="field">Translation<select value={chapterLang} onChange={e=>setChapterLang(e.target.value)}>{Object.entries(langNames).map(([v,l])=><option key={v} value={v}>{langFlags[v]} {l}</option>)}</select></label>
      <label className="field field-wide">Chapter URL<input type="url" value={chapterUrl} onChange={e=>setChapterUrl(e.target.value)} placeholder="https://…"/></label>
     </div>
     <div className="flex gap-2"><Button type="button" variant="secondary" onClick={saveLink}><Plus/>{editingLinkId?'Update link':'Save link'}</Button>{editingLinkId&&<Button type="button" variant="ghost" onClick={cancelEditLink}>Cancel</Button>}</div>
     {sortLinks(title.chapterLinks).map(link=><div className="distribution-row" key={link.id}><span>{langFlags[link.lang??'en']} Chapter {chapterName(link)}</span><a href={safeUrl(link.url)} target="_blank" rel="noopener noreferrer" className="truncate max-w-80">{link.url}</a><Button type="button" size="icon" variant="ghost" aria-label={`Edit chapter ${chapterName(link)} link`} onClick={()=>editLink(link.id)}><Pencil/></Button><Button type="button" size="icon" variant="ghost" aria-label={`Remove chapter ${chapterName(link)} link`} onClick={()=>{if(editingLinkId===link.id)cancelEditLink();patch({chapterLinks:title.chapterLinks?.filter(l=>l.id!==link.id)});}}><X/></Button></div>)}
    </FormSection>
   </div>
   <div className="form-actions">{dupes.length>0&&<p role="status" className="duplicate-note"><span>Already in your library:</span> {dupes.map((d,i)=><span key={d.id}>{i>0&&', '}<Link to="/title/$id" params={{id:d.id}} className="underline">{d.name}</Link></span>)}. Saving will {existing?'keep':'add'} {existing?'both':'another copy'}.</p>}{error&&<p role="alert" className="error-note">{error}</p>}<div className="form-actions-row"><Button variant="ghost" type="button" onClick={()=>navigate({to:'/'})}>Cancel</Button><Button type="submit" disabled={saving}><Save/>{saving?'Saving…':dupes.length>0?'Save anyway':'Save title'}</Button></div></div>
  </form></div>;
}
