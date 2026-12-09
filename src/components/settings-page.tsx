import { isAndroidApp } from '@/lib/android';
import { useState, useEffect } from 'react';
import { Upload, Download, ShieldCheck, Trash2, RotateCcw, Pencil, Plus, X, HardDrive, ImageDown } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useHydrated } from '@tanstack/react-router';
import { toast } from 'sonner';
import { useLibrary } from './library-provider';
import { Button } from './ui/button';
import { useInstall, useOffline, turnOffOffline, turnOnOffline } from '@/lib/pwa';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './ui/dialog';
import { compressCover } from '@/lib/image-tools';
import { parseBackup,type ImportPreview,type DuplicatePolicy } from '@/lib/library-rules';
import { readExternalBackup,sniffBackup,readGzipJson } from '@/lib/external-backup';
import { isMoeLibrary, convertMoeLibrary } from '@/lib/moe-library';
import { types,typeLabel,isTypeVisible } from '@/lib/library-types';
import { compactBackupCovers, backupDownloadBlob, downloadBackupFile } from '@/lib/compact-backup';
import { normalizeTagName, tagMatchKey, uniqueCatalogTags } from '@/lib/tag-utils';
import { getDB,exportLibraryForTypes,importLibrary,resetLibrary,renameTag,normalizeStoredTags,deleteTagEverywhere,optimizeCovers,pruneSnapshots,type Snapshot } from '@/lib/library-db';
export function SettingsPage() {
 const {titles,tags,sources,settings,loading,updateSettings}=useLibrary();const {state:installState,install}=useInstall();const offline=useOffline();const hydrated=useHydrated();
 const android=hydrated&&isAndroidApp();
 const snapshots=useLiveQuery(()=>hydrated?getDB().snapshots.orderBy('createdAt').reverse().limit(10).toArray():[],[hydrated]);
 const [preview,setPreview]=useState<ImportPreview>();const [policy,setPolicy]=useState<DuplicatePolicy>('skip');const [mode,setMode]=useState('merge');
 const [error,setError]=useState('');const [busy,setBusy]=useState(false);const [parsing,setParsing]=useState(false);
 const [backupOpen,setBackupOpen]=useState(false);const [backupTypes,setBackupTypes]=useState<string[]|null>(null);const [backupOriginalCovers,setBackupOriginalCovers]=useState(false);const [backupProgress,setBackupProgress]=useState('');const [summary,setSummary]=useState('');const [confirm,setConfirm]=useState<'reset'|'replace'|undefined>();
 const [restore,setRestore]=useState<Snapshot>();const [tagQuery,setTagQuery]=useState('');const [showUnusedTags,setShowUnusedTags]=useState(false);const [newTag,setNewTag]=useState('');const [editTag,setEditTag]=useState<{id:string;name:string}>();const [deletingTag,setDeletingTag]=useState<{id:string;name:string}>();
 const [storage,setStorage]=useState<{usage?:number;quota?:number}>({});
 const [external,setExternal]=useState<{bytes:Uint8Array;label:string;include:boolean;historyOnly:number;library:number;notes:string[]}>();
 useEffect(()=>{if(!preview)setExternal(undefined);},[preview]);
 useEffect(()=>{navigator.storage?.estimate().then(setStorage).catch(()=>{});},[titles.length]);
 async function readOther(bytes:Uint8Array,includeHistoryOnly:boolean) {
  setParsing(true);setError('');
  try{const result=await readExternalBackup(bytes,{sources,includeHistoryOnly});
   setExternal({bytes,include:includeHistoryOnly,label:result.label,historyOnly:result.historyOnly,library:result.library,notes:result.notes});
   setPreview(parseBackup(result.backup,titles));
  }finally{setParsing(false);}
 }
 async function read(file?:File) {
  if(!file)return;setError('');setSummary('');setExternal(undefined);setPreview(undefined);setParsing(true);
  try{
   const bytes=new Uint8Array(await file.arrayBuffer());const kind=sniffBackup(bytes);
   if(kind==='json'||kind==='gzip'){
    // Gzip JSON is a Tomeki compact backup. Non-JSON gzip remains a Mihon backup.
    const json=kind==='json'?new TextDecoder().decode(bytes):
     /\.(?:tachibk|proto\.gz)$/i.test(file.name)?undefined:await readGzipJson(bytes);
    if(json!==undefined){
     let value:unknown;
     try{value=JSON.parse(json);}catch{throw new Error('Invalid JSON file.');}
     // Avoid serializing and parsing large MoeLibrary images again.
     const backup=isMoeLibrary(value)?convertMoeLibrary(value,sources):value;
     setPreview(parseBackup(backup,titles));
    }else await readOther(bytes,false);
   }
   else if(kind==='unknown')throw new Error('Unsupported backup file.');
   else await readOther(bytes,false);
  }catch(e){setError(e instanceof Error?e.message:String(e));}finally{setParsing(false);}
 }
 async function commit(replace=false) {
  if(!preview||parsing||(external&&preview.backup.titles.length===0))return;setBusy(true);setError('');
  try{const result=await importLibrary(preview.backup,policy,replace);setSummary(`${result.added} added · ${result.updated} updated · ${result.skipped} skipped${preview.rejected?` · ${preview.rejected} excluded`:''}`);setPreview(undefined);setConfirm(undefined);toast.success('Import complete');}catch(e){setError(String(e));}finally{setBusy(false);}
 }
 async function exportAll(){
  if(backupTypes!==null&&backupTypes.length===0)return;
  setBusy(true);setBackupProgress('Preparing…');
  try{
   const backup=await exportLibraryForTypes(backupTypes);
   const ready=backupOriginalCovers?backup:await compactBackupCovers(backup,(done,total)=>setBackupProgress(`Covers ${done}/${total}`));
   setBackupProgress('Compressing…');
   const {blob,extension}=await backupDownloadBlob(ready);
   setBackupProgress('');
   if(!await downloadBackupFile(blob,extension))return;
   await updateSettings({lastBackupAt:Date.now()});
   setBackupOpen(false);
   toast.success('Backup saved');
  }catch(e){setError(String(e));toast.error(String(e));}finally{setBusy(false);setBackupProgress('');}
 }
 async function optimize(){setBusy(true);setError('');try{const r=await optimizeCovers(compressCover);const mb=(n:number)=>(n*0.75/1024/1024).toFixed(1);const pruned=await pruneSnapshots(1);toast.success(`Covers optimized: ${mb(r.before)} MB → ${mb(r.after)} MB${r.removed?` · ${r.removed} unused covers removed`:''}${pruned?` · ${pruned} old snapshots cleared`:''}`);}catch(e){setError(String(e));}finally{setBusy(false);}}
 async function changeType(type:string,checked:boolean) {
  const db=getDB();
  try { await db.transaction('rw',db.settings,async()=>{
   const current=await db.settings.get('preferences');
   await db.settings.update('preferences',{visibleTypes:{...current?.visibleTypes,[type]:checked}});
  }); }catch(error){toast.error(String(error));}
 }
 async function addTag(){
  const name=normalizeTagName(newTag);if(!name)return;
  if(tags.some(tag=>tagMatchKey(tag.name)===tagMatchKey(name))){toast.error('This tag already exists');return;}
  try{await getDB().tags.add({id:crypto.randomUUID(),name});setNewTag('');setShowUnusedTags(true);}catch(e){toast.error(String(e));}
 }
 async function repairTags(){
  const db=getDB();
  try{
   const before=await db.tags.count();
   await db.transaction('rw',db.tags,db.titles,()=>normalizeStoredTags(db));
   const after=await db.tags.count();
   toast.success(before>after?'Merged '+(before-after)+' duplicate tags.':'All tags are lowercase and no duplicates remain.');
  }catch(e){toast.error(String(e));}
 }
 const catalogTags=uniqueCatalogTags(tags);
 const tagUsage=new Map<string,number>();
 for(const item of titles)for(const key of new Set(item.tags.map(tagMatchKey)))tagUsage.set(key,(tagUsage.get(key)??0)+1);
 const unusedTagCount=catalogTags.filter(tag=>(tagUsage.get(tagMatchKey(tag.name))??0)===0).length;
 const shownTags=catalogTags.filter(tag=>tag.name.includes(tagQuery.trim().toLowerCase())&&(showUnusedTags||!!tagQuery.trim()||titles.length===0||(tagUsage.get(tagMatchKey(tag.name))??0)>0));
 return <div className="settings-page"><div className="page-heading"><div><h1>Settings</h1></div><ShieldCheck className="text-brand-accent" size={24}/></div>
  <section className="settings-section settings-types"><div><h2>Library types</h2><p>Choose what appears in your library. Hidden titles are not deleted.</p></div><div className="settings-controls w-full"><div className="settings-group" role="group" aria-label="Library types">{types.map(type=><label className="settings-choice" key={type}><span className="settings-choice-copy"><strong>{typeLabel(type)}</strong><small>{type==='manga'?'Japanese comics':type==='manhwa'?'Korean comics':type==='manhua'?'Chinese comics':type==='webtoon'?'Adult Korean webtoons':type==='doujinshi'?'Doujinshi':'Other comics'}</small></span><input type="checkbox" role="switch" aria-label={`Show ${typeLabel(type)} titles`} checked={isTypeVisible(type,settings.visibleTypes)} onChange={e=>{void changeType(type,e.target.checked);}}/></label>)}</div></div></section>
  <section className="settings-section"><div><h2>Import backup</h2><p>Tomeki (.json / .json.gz), MoeLibrary, Mihon, Kotatsu.</p></div><div className="settings-controls"><div className="flex flex-wrap gap-3"><label className="field-check"><input type="radio" name="mode" checked={mode==='merge'} onChange={()=>setMode('merge')}/>Merge</label><label className="field-check"><input type="radio" name="mode" checked={mode==='replace'} onChange={()=>setMode('replace')}/>Replace library</label></div><label className="field"><span className="flex items-center gap-2"><Upload size={16}/>Choose backup file</span><input aria-label="Choose backup file" type="file" disabled={loading||busy||parsing} accept=".json,.tachibk,.zip,.gz,application/json,application/zip,application/gzip,application/octet-stream" onChange={e=>{read(e.target.files?.[0]);e.target.value='';}}/></label>{parsing&&!preview&&<p role="status" className="section-note">Reading backup…</p>}{summary&&<p role="status" className="success-note">{summary}</p>}{error&&<p role="alert" className="error-note">{error}</p>}</div></section>
  <section className="settings-section"><div><h2>Backup</h2></div><div className="settings-controls"><Button onClick={()=>{setBackupTypes(null);setBackupOriginalCovers(false);setBackupProgress('');setBackupOpen(true);}} disabled={busy}><Download/>Create backup</Button><Button variant="secondary" onClick={optimize} disabled={busy}><ImageDown/>{busy?'Optimizing…':'Shrink covers'}</Button><span className="section-note">Shrinking covers also removes older recovery snapshots.</span><span className="section-note">Last backup: {typeof settings.lastBackupAt==='number'?new Date(settings.lastBackupAt).toLocaleString():'never'}</span></div></section>
  <section className="settings-section"><div><h2>Content</h2></div><div className="settings-controls"><label className="toggle"><input type="checkbox" checked={settings.showMature} onChange={e=>updateSettings({showMature:e.target.checked})}/>Show mature titles</label><label className="toggle"><input type="checkbox" checked={settings.hideMatureCovers} onChange={e=>updateSettings({hideMatureCovers:e.target.checked})}/>Hide mature covers</label></div></section>
  <section className="settings-section"><div><h2>Display</h2></div><div className="settings-controls"><label className="field">Default view<select value={settings.layout} onChange={e=>updateSettings({layout:e.target.value as 'grid'|'list'})}><option value="grid">Grid</option><option value="list">List</option></select></label></div></section>
  {!android&&<section className="settings-section"><div><h2>Install & offline</h2><p>Add Tomeki to your home screen for quick access.</p></div><div className="settings-controls">
   {installState==='installed'&&<p className="success-note">Installed.</p>}
   {installState==='available'&&<Button type="button" onClick={install}><Download/>Install Tomeki</Button>}
   {installState==='ios'&&<p className="section-note">On iPhone or iPad: tap the Share button, then Add to Home Screen.</p>}
   {installState==='manual'&&<p className="section-note">In your browser menu, choose Install app or Add to Home Screen.</p>}
   {offline.state==='ready'&&<><p className="success-note">Ready for offline use.</p><Button type="button" variant="ghost" onClick={()=>{turnOffOffline().then(()=>location.reload());}}>Turn off offline use</Button></>}
   {offline.state==='preparing'&&<p className="section-note">Preparing offline access. Keep Tomeki open.</p>}
   {offline.state==='off'&&<Button type="button" variant="secondary" onClick={()=>{turnOnOffline();location.reload();}}>Turn on offline use</Button>}
   {offline.state==='unsupported'&&<p className="section-note">Offline access is available in the published app.</p>}
  </div></section>}
  <section className="settings-section"><div><h2>Tags</h2><p>Renaming a tag updates every title using it. Unused tags stay saved.</p></div><div className="settings-controls w-full"><div className="flex gap-2 w-full"><label className="field grow"><input aria-label="Search tags" placeholder="Search tags" value={tagQuery} onChange={e=>setTagQuery(e.target.value)}/></label></div><div className="flex gap-2 w-full"><label className="field grow"><input aria-label="New tag name" placeholder="New tag name" value={newTag} onChange={e=>setNewTag(e.target.value)}/></label><Button variant="secondary" aria-label="Create tag" onClick={addTag}><Plus/></Button></div><div className="tag-manager-toolbar"><span className="section-note">{catalogTags.length-unusedTagCount} used · {unusedTagCount} unused</span>{unusedTagCount>0&&<Button type="button" variant="ghost" size="sm" aria-expanded={showUnusedTags} onClick={()=>setShowUnusedTags(v=>!v)}>{showUnusedTags?'Hide unused tags':`Show ${unusedTagCount} unused tags`}</Button>}</div><div className="tag-manager">{shownTags.map(t=><div key={t.id} className="tag-manager-item"><span>{t.name} <span className="text-muted-foreground">({tagUsage.get(tagMatchKey(t.name))??0})</span></span><div className="flex items-center gap-1"><Button variant="ghost" size="icon" aria-label={`Rename ${t.name}`} onClick={()=>setEditTag(t)}><Pencil/></Button><Button variant="ghost" size="icon" aria-label={`Delete ${t.name}`} onClick={()=>setDeletingTag(t)}><Trash2/></Button></div></div>)}</div>{shownTags.length===0&&<p className="section-note">No tags match your search.</p>}<Button type="button" variant="ghost" size="sm" onClick={repairTags}>Repair duplicate tags</Button></div></section>
  <section className="settings-section"><div><h2>Recovery snapshots</h2><p>Saved before imports, resets and deletions. The latest three are kept automatically when a new snapshot is made.</p></div><div className="settings-controls w-full">{!snapshots?.length?<span className="section-note">No snapshots yet.</span>:snapshots.map(s=><div key={s.id} className="distribution-row w-full"><span>{s.label}<br/><small>{new Date(s.createdAt).toLocaleString()} · {s.backup.titles.length} titles</small></span><Button variant="secondary" size="sm" onClick={()=>setRestore(s)}><RotateCcw/>Restore</Button><Button variant="ghost" size="icon" aria-label="Download snapshot" disabled={busy} onClick={async()=>{setBusy(true);try{await downloadBackupFile(new Blob([JSON.stringify(s.backup)],{type:'application/json'}),'.json');}catch(e){toast.error(String(e));}finally{setBusy(false);}}}><Download/></Button></div>)}</div></section>
  <section className="settings-section"><div><h2>Device storage</h2><p>{android?'Your library is stored on this device.':'Your library is stored in this browser.'}</p></div><div className="settings-controls"><span className="flex items-center gap-2"><HardDrive size={17}/>{((storage.usage??0)/1024/1024).toFixed(1)} MB used</span><Button variant="outline" onClick={async()=>{const granted=await navigator.storage?.persist?.();toast.info(granted?'Storage protection enabled':'Your browser controls storage. Keep a backup.');}}>Protect library storage</Button></div></section>
  <section className="settings-section"><div><h2>Reset library</h2><p>Remove all titles and covers. Sources and settings stay.</p></div><div className="settings-controls"><Button variant="destructive" onClick={()=>{setError('');setConfirm('reset');}}><Trash2/>Reset library</Button></div></section>
  <Dialog open={backupOpen} onOpenChange={open=>{if(!busy)setBackupOpen(open);}}><DialogContent><DialogTitle>Backup types</DialogTitle><DialogDescription className="sr-only">Choose which title types to include in the backup.</DialogDescription>
    <div className="backup-type-grid" role="group" aria-label="Backup types">
      <label className="field-check backup-type-all"><input type="checkbox" checked={backupTypes===null} onChange={e=>setBackupTypes(e.target.checked?null:[])}/>All</label>
      {types.map(type=><label className="field-check" key={type}><input type="checkbox" checked={backupTypes===null||backupTypes.includes(type)} onChange={e=>{const checked=e.target.checked;setBackupTypes(current=>{const chosen=current??types;return checked?[...new Set([...chosen,type])]:chosen.filter(t=>t!==type);});}}/>{typeLabel(type)}</label>)}
    </div>
    <label className="field-check"><input type="checkbox" checked={backupOriginalCovers} disabled={busy} onChange={e=>setBackupOriginalCovers(e.target.checked)}/>Original-size covers</label>
    {backupProgress&&<p role="status" className="section-note">{backupProgress}</p>}
    <div className="dialog-actions"><Button variant="ghost" disabled={busy} onClick={()=>setBackupOpen(false)}>Cancel</Button><Button disabled={busy||(backupTypes!==null&&backupTypes.length===0)} onClick={exportAll}><Download/>{busy?'Saving…':android?'Save backup':'Download'}</Button></div>
  </DialogContent></Dialog>
  <Dialog open={!!preview} onOpenChange={open=>{if(!open&&!busy&&!parsing)setPreview(undefined);}}><DialogContent><DialogTitle>Import preview</DialogTitle><DialogDescription>{external?`From ${external.label}.`:'Choose how to handle existing titles.'}</DialogDescription>{error&&<p role="alert" className="error-note">{error}</p>}<div className="import-counts"><div><strong>{preview?.detected}</strong><span>Titles found</span></div><div><strong>{preview?.backup.sources.length}</strong><span>Sources</span></div><div><strong>{preview&&(external?preview.backup.titles.filter(t=>t.coverUrl).length:Object.keys(preview.backup.imgs).length)}</strong><span>{external?'Cover links':'Covers'}</span></div></div>{external&&<div className="grid gap-2"><p className="section-note">Includes reading progress. Covers load from the original sites.</p>{external.historyOnly>0&&<label className="toggle"><input type="checkbox" checked={external.include} disabled={busy||parsing} onChange={e=>{const on=e.target.checked;readOther(external.bytes,on).catch(err=>setError(err instanceof Error?err.message:String(err)));}}/>Include {external.historyOnly} unsaved {external.historyOnly===1?'title':'titles'}</label>}{external.notes.length>0&&<details><summary>Import notes</summary>{external.notes.map((n,i)=><p key={i} className="section-note">{n}</p>)}</details>}</div>}<p className="section-note">{preview?.duplicates} duplicates{preview&&preview.rejected>0&&` · ${preview.rejected} titles excluded`}</p><label className="field">Duplicates<select value={policy} onChange={e=>setPolicy(e.target.value as DuplicatePolicy)}><option value="skip">Skip duplicates</option><option value="update">Update matching entries</option><option value="separate">Import as separate entries</option></select></label>{preview&&preview.warnings.length>0&&<details><summary>{preview.warnings.length} warnings</summary><ul className="section-note max-h-40 overflow-y-auto">{preview.warnings.map((w,i)=><li key={i}>{w}</li>)}</ul></details>}<div className="dialog-actions"><Button variant="ghost" disabled={busy||parsing} onClick={()=>setPreview(undefined)}><X/>Cancel</Button><Button disabled={busy||parsing||!!external&&!preview?.backup.titles.length} onClick={()=>{if(mode==='replace'){setError('');setConfirm('replace');}else void commit();}}><Upload/>{parsing?'Reading…':busy?'Importing…':'Import backup'}</Button></div></DialogContent></Dialog>
  <Dialog open={!!confirm} onOpenChange={open=>!open&&setConfirm(undefined)}><DialogContent><DialogTitle>{confirm==='replace'?'Replace your library?':'Reset your library?'}</DialogTitle><DialogDescription>{titles.length} titles will be removed. A recovery snapshot is saved first.</DialogDescription>{error&&<p role="alert" className="error-note">{error}</p>}<div className="dialog-actions"><Button variant="ghost" onClick={()=>setConfirm(undefined)}>Cancel</Button><Button variant="destructive" disabled={busy} onClick={async()=>{if(confirm==='replace')await commit(true);else{setBusy(true);try{await resetLibrary();setConfirm(undefined);toast.success('Library reset; recovery snapshot saved');}catch(e){setError(String(e));}finally{setBusy(false);}}}}>{confirm==='replace'?'Replace library':'Reset library'}</Button></div></DialogContent></Dialog>
  <Dialog open={!!restore} onOpenChange={open=>!open&&setRestore(undefined)}><DialogContent><DialogTitle>Restore this snapshot?</DialogTitle><DialogDescription>Replace your library with {restore?.backup.titles.length} saved titles. Your current library will be backed up first.</DialogDescription><div className="dialog-actions"><Button variant="ghost" onClick={()=>setRestore(undefined)}>Cancel</Button><Button disabled={busy} onClick={async()=>{if(!restore)return;setBusy(true);try{await importLibrary(restore.backup,'update',true);setRestore(undefined);toast.success('Snapshot restored');}catch(e){toast.error(String(e));}finally{setBusy(false);}}}><RotateCcw/>Restore snapshot</Button></div></DialogContent></Dialog>
  <Dialog open={!!editTag} onOpenChange={open=>!open&&setEditTag(undefined)}><DialogContent><DialogTitle>Rename tag</DialogTitle><DialogDescription>Updates this tag on every title.</DialogDescription><label className="field">Tag name<input value={editTag?.name??''} onChange={e=>setEditTag(t=>t?{...t,name:e.target.value}:t)}/></label><Button onClick={async()=>{if(!editTag?.name.trim())return;try{await renameTag(editTag.id,editTag.name.trim());setEditTag(undefined);}catch(e){toast.error(String(e));}}}>Save tag</Button></DialogContent></Dialog>
  <Dialog open={!!deletingTag} onOpenChange={open=>!open&&setDeletingTag(undefined)}><DialogContent><DialogTitle>Delete the tag “{deletingTag?.name}”?</DialogTitle><DialogDescription>Remove this tag from all {tagUsage.get(tagMatchKey(deletingTag?.name??''))??0} linked titles. A recovery snapshot is saved first. Other tags and title details are untouched.</DialogDescription><div className="dialog-actions"><Button variant="ghost" onClick={()=>setDeletingTag(undefined)}>Cancel</Button><Button variant="destructive" disabled={busy} onClick={async()=>{if(!deletingTag)return;setBusy(true);try{const count=await deleteTagEverywhere(deletingTag.id);toast.success('Removed tag from '+count+' titles.');setDeletingTag(undefined);}catch(e){toast.error(String(e));}finally{setBusy(false);}}}>Delete tag</Button></div></DialogContent></Dialog>
 </div>;
}
