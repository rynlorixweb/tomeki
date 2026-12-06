import { specificUrl, statusLabels, type Backup, type Title, type Source } from './library-types';
export type DuplicatePolicy = 'skip' | 'update' | 'separate';
export interface ImportPreview { backup: Backup; warnings: string[]; duplicates: number; detected: number; rejected: number }
function record(value: unknown): value is Record<string, unknown> { return !!value && typeof value === 'object' && !Array.isArray(value); }
// Same original ID, or the same specific page (spelling-insensitive), means the same title.
// A website's front page does not count: many titles share it.
export function findDuplicate(title: Title, existing: Title[]) {
 const link = specificUrl(title.url);
 return existing.find(t => t.id === title.id || (!!link && specificUrl(t.url) === link));
}
export function parseBackup(text: string, existing: Title[] = []): ImportPreview {
 let value: unknown;
 try { value = JSON.parse(text); } catch { throw new Error('This file is not valid JSON. Your library has not been changed.'); }
 if (!record(value) || !['mangashelf','manga-management','tomeki'].includes(String(value['app'])) || value['version'] !== 1 || !Array.isArray(value['titles'])) throw new Error('Unsupported backup. Choose a Tomeki, Manga Management, or MangaShelf version 1 backup.');
 const warnings: string[] = []; const titles: Title[] = []; const rejectedRecords: unknown[]=[]; let rejected = 0;
 for (const [index, item] of value['titles'].entries()) {
  if (!record(item) || typeof item['id'] !== 'string' || typeof item['name'] !== 'string' || !item['name'].trim()) { warnings.push(`Title ${index+1}: missing ID or title; excluded from library and retained in backup metadata.`); rejectedRecords.push(item);rejected++; continue; }
  const t = { ...item, altNames:Array.isArray(item['altNames'])?item['altNames']:[], tags:Array.isArray(item['tags'])?item['tags']:[], categories:Array.isArray(item['categories'])?item['categories']:[], history:Array.isArray(item['history'])?item['history']:[], status: typeof item['status'] === 'string' ? item['status'] : 'plan', type: typeof item['type'] === 'string' ? item['type'] : 'manga', pubStatus: typeof item['pubStatus'] === 'string' ? item['pubStatus'] : 'unknown', favorite:!!item['favorite'], mature:!!item['mature'], notes:typeof item['notes']==='string'?item['notes']:'', createdAt:typeof item['createdAt']==='number'?item['createdAt']:0, updatedAt:typeof item['updatedAt']==='number'?item['updatedAt']:0 } as Title;
  for(const field of ['altNames','tags','categories'] as const) {
   if(t[field].some(v=>typeof v!=='string')){t['originalImportRecord']=item;t[field]=t[field].filter(v=>typeof v==='string');warnings.push(`${t.name}: invalid ${field} values retained in original import metadata.`);}
  }
  if (t.progress && (!Number.isFinite(t.progress.chap) || t.progress.chap < 0)) { t['originalImportRecord']=item;t.progress={chap:0,ts:0};warnings.push(`${t.name}: malformed progress retained in original import metadata; displayed as zero.`); }
  if(t.chapterLinks&&!Array.isArray(t.chapterLinks)){t['originalImportRecord']=item;t.chapterLinks=[];warnings.push(`${t.name}: unsupported chapter links retained in original import metadata.`);}
  titles.push(t);
 }
 const sources: Source[] = [];
 for (const s of Array.isArray(value['sources'])?value['sources']:[]) {
  if (record(s) && typeof s['id']==='string' && typeof s['name']==='string' && typeof s['url']==='string') sources.push({...s,category:typeof s['category']==='string'?s['category']:'Custom',enabled:s['enabled']!==false,adult:!!s['adult']} as Source);
  else warnings.push('An invalid source record was excluded.');
 }
 const imgs: Record<string,string> = {};
 if (record(value['imgs'])) for (const [key, image] of Object.entries(value['imgs'])) {
  if (typeof image === 'string' && (image.startsWith('data:image/') || /^[A-Za-z0-9+/=\s]+$/.test(image))) imgs[key]=image;
  else warnings.push(`Image ${key}: unsupported image data; excluded.`);
 }
 for (const title of titles) {
  if (title.coverRef && !imgs[title.coverRef]) warnings.push(`${title.name}: cover not included in this backup.`);
  if (title.siteId && !sources.some(s=>s['id']===title.siteId)) warnings.push(`${title.name}: source ${title.siteId} is not included; relationship preserved.`);
 }
 const backup = { ...value, titles, sources, imgs, ...(rejectedRecords.length?{rejectedImportRecords:rejectedRecords}:{}), settings: record(value['settings'])?value['settings']:{} } as Backup;
 const seen = [...existing]; let duplicates=0;
 for (const t of titles) { if(findDuplicate(t,seen)) duplicates++; else seen.push(t); }
 return {backup,warnings,duplicates,detected:value['titles'].length,rejected};
}
export function resolveTitles(incoming: Title[], existing: Title[], policy: DuplicatePolicy) {
 const result = [...existing]; let added=0, updated=0, skipped=0;
 for (const t of incoming) {
  const match = findDuplicate(t,result);
  if (match && policy==='skip') { skipped++; continue; }
  if (match && policy==='update') { result[result.indexOf(match)]={...match,...t,id:match.id}; updated++; }
  else { result.push(match ? {...t,id:crypto.randomUUID(),importedOriginalId:t.id} : t); added++; }
 }
 return {titles:result,added,updated,skipped};
}
export function knownChapterLimit(title: Title): number | undefined {
 const known = [title.latest?.chap??0,...(title.chapterLinks??[]).filter(l=>!l.label).map(l=>l.chap)].filter(n=>Number.isFinite(n)&&n>0);
 return known.length ? Math.max(...known) : undefined;
}
export function changeProgress(title: Title, chap: number, now = Date.now()): Title {
 if (!Number.isFinite(chap) || chap<0) throw new Error('Chapter must be a number of zero or greater.');
 const limit = knownChapterLimit(title);
 if (limit !== undefined && chap > limit) throw new Error(`This title only has ${limit} known chapters. Update its latest chapter before saving a higher number.`);
 return {...title,progress:{...title.progress,chap,ts:now},lastReadAt:now,startedAt:title.startedAt??now,updatedAt:now,history:[...title.history,{ts:now,chap,kind:chap < (title.progress?.chap??0)?'adjust':'read'}]};
}
export function changeStatus(title: Title, status: string, now = Date.now()): Title {
 return {...title,status,updatedAt:now,...(status==='completed'?{completedAt:now}:{}),...(status==='reading'&&!title.startedAt?{startedAt:now}: {})};
}
export interface Filters { query: string; type: string; source: string; publication: string; status: string; tags: string[]; category: string; rating: number; favorite: boolean; mature: string; sort: string; descending: boolean }
export const defaultFilters: Filters = {query:'',type:'',source:'',publication:'',status:'',tags:[],category:'',rating:0,favorite:false,mature:'',sort:'updatedAt',descending:true};
export function filterTitles(titles: Title[], filters: Filters, showMature: boolean, pageStatus?: string, sources: Source[] = []) {
 const result=titles.filter(t=> {
  if (!showMature && (t.mature || sources.find(s=>s['id']===t.siteId)?.adult)) return false;
  if(pageStatus && t.status!==pageStatus) return false;
  if(filters.query && ![t.name,...t.altNames,t.author??'',...t.tags].join(' ').toLowerCase().includes(filters.query.toLowerCase())) return false;
  return (!filters.type||t.type===filters.type)&&(!filters.source||t.siteId===filters.source)&&(!filters.publication||t.pubStatus===filters.publication)&&(!filters.status||t.status===filters.status)&&(!filters.category||t.categories.includes(filters.category))&&filters.tags.every(tag=>t.tags.includes(tag))&&(!filters.favorite||t.favorite)&&(t.rating??0)>=filters.rating&&(!filters.mature||(filters.mature==='mature'?t.mature:!t.mature));
 });
 return result.sort((a,b)=>{
  let delta=0;
  if (filters.sort==='name') delta=a.name.localeCompare(b.name);
  else if(filters.sort==='progress') delta=(a.progress?.chap??0)-(b.progress?.chap??0);
  else if(filters.sort==='latest') delta=(a.latest?.chap??0)-(b.latest?.chap??0);
  else if(filters.sort==='releaseDate') { if(!a.releaseDate)return b.releaseDate?1:0;if(!b.releaseDate)return -1;delta=a.releaseDate.localeCompare(b.releaseDate); }
  else delta=Number(a[filters.sort]??0)-Number(b[filters.sort]??0);
  return filters.descending?-delta:delta;
 });
}

/** How far through a title the reader is. `total` is the highest chapter we know exists (0 when unknown). */
export function readingProgress(title: Title) {
 const read = Math.max(0, title.progress?.chap ?? 0);
 const total = knownChapterLimit(title) ?? 0;
 const ratio = total > 0 ? Math.min(1, read / total) : 0;
 const caughtUp = total > 0 && read >= total;
 // The colour a progress bar gets: finished/caught up, paused, dropped, not started, or in progress.
 const tone = title.status === 'dropped' ? 'dropped' : title.status === 'on_hold' ? 'hold' : title.status === 'completed' || caughtUp ? 'done' : title.status === 'plan' ? 'plan' : 'reading';
 return { read, total, ratio, caughtUp, tone };
}
export const sortLabels: Record<string, string> = { name:'Title A–Z', createdAt:'Recently added', updatedAt:'Recently updated', lastReadAt:'Recently read', rating:'Rating', progress:'Reading progress', latest:'Latest chapter', releaseDate:'Release date' };
export interface FilterChip { id: string; label: string; clear: (filters: Filters) => Filters }
/** One removable chip per active filter, plus one for a non-default sort order. */
export function activeFilterChips(filters: Filters, options: { baseline?: Filters; sourceName?: (id: string) => string } = {}): FilterChip[] {
 const base = options.baseline ?? defaultFilters;
 const chips: FilterChip[] = [];
 const add = (id: string, label: string, clear: (f: Filters) => Filters) => chips.push({ id, label, clear });
 if (filters.type) add('type', `Type: ${filters.type}`, f => ({ ...f, type: '' }));
 if (filters.source) add('source', `Source: ${options.sourceName?.(filters.source) ?? filters.source}`, f => ({ ...f, source: '' }));
 if (filters.status) add('status', `Status: ${statusLabels[filters.status] ?? filters.status}`, f => ({ ...f, status: '' }));
 if (filters.publication) add('publication', `Publication: ${filters.publication}`, f => ({ ...f, publication: '' }));
 if (filters.category) add('category', `Category: ${filters.category}`, f => ({ ...f, category: '' }));
 for (const tag of filters.tags) add(`tag:${tag}`, `Tag: ${tag}`, f => ({ ...f, tags: f.tags.filter(t => t !== tag) }));
 if (filters.rating > 0) add('rating', `Rating ≥ ${filters.rating}`, f => ({ ...f, rating: 0 }));
 if (filters.favorite) add('favorite', 'Favorites only', f => ({ ...f, favorite: false }));
 if (filters.mature) add('mature', filters.mature === 'mature' ? 'Mature' : 'General', f => ({ ...f, mature: '' }));
 if (filters.sort !== base.sort || filters.descending !== base.descending) add('sort', `Sort: ${sortLabels[filters.sort] ?? filters.sort} ${filters.descending ? '↓' : '↑'}`, f => ({ ...f, sort: base.sort, descending: base.descending }));
 return chips;
}

/** Titles limited to the sites switched on as "only show this site"; every title when none is on. */
export function scopeToSources(titles: Title[], sources: Source[]): Title[] {
 const only = new Set(sources.filter(s => s.focus === true).map(s => s.id));
 return only.size ? titles.filter(t => !!t.siteId && only.has(t.siteId)) : titles;
}
