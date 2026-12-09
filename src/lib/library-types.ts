import type { ImportedReading } from './imported-reading';

export const statuses = ['reading', 'plan', 'completed', 'on_hold', 'dropped', 'upcoming'] as const;
export const statusLabels: Record<string, string> = { reading: 'Reading', plan: 'Plan to read', completed: 'Completed', on_hold: 'On hold', dropped: 'Dropped', upcoming: 'Upcoming' };
export const types = ['manga', 'webtoon', 'manhwa', 'manhua', 'doujinshi', 'other'];
// Keep stored type IDs stable for existing libraries and backups.
const typeLabels = new Map<string, string>([
 ['manga', 'Manga'],
 ['webtoon', 'Adult Manhwa'],
 ['manhwa', 'Manhwa'],
 ['manhua', 'Manhua'],
 ['doujinshi', 'Doujinshi'],
 ['other', 'Other'],
]);
export function typeLabel(type: string): string {
 const value = type.trim();
 return typeLabels.get(value.toLowerCase()) ?? value;
}
export interface ChapterPoint { chap: number; ts: number; [key: string]: unknown }
export interface HistoryPoint { ts: number; chap: number; kind: string; chapterId?: string | undefined; chapterLabel?: string | undefined; chapters?: number | undefined; [key: string]: unknown }
export interface ChapterLink { id: string; chap: number; url?: string | undefined; lang?: string | undefined; label?: string | undefined; name?: string | undefined; coverUrl?: string | undefined; read?: boolean | undefined; bookmarked?: boolean | undefined; readAt?: number | undefined; lastPageRead?: number | undefined; [key: string]: unknown }
export interface Title {
 id: string; name: string; siteId?: string | undefined; altNames: string[]; author?: string | undefined;
 type: string; pubStatus: string; status: string; favorite: boolean; notes: string; lang?: string | undefined;
 tags: string[]; tagIds?: string[] | undefined; categories: string[]; mature: boolean;
 createdAt: number; updatedAt: number; history: HistoryPoint[];
 progress?: ChapterPoint | undefined; latest?: ChapterPoint | undefined; rating?: number | undefined; coverRef?: string | undefined; /** A cover shown straight from another website (imports from other apps); used only when there is no saved cover. */ coverUrl?: string | undefined;
 url?: string | undefined; lastReadAt?: number | undefined; startedAt?: number | undefined; completedAt?: number | undefined;
 releaseDate?: string | undefined; chapterLinks?: ChapterLink[] | undefined; importedReading?: ImportedReading | undefined; [key: string]: unknown;
}
export interface Source { id: string; name: string; url: string; category: string; enabled: boolean; adult: boolean; builtin?: boolean | undefined; /** When on, the Library lists only titles saved with this site. */ focus?: boolean | undefined; [key: string]: unknown }
export interface Tag { id: string; name: string }
/** Missing type preferences mean visible, preserving old libraries. */
export function isTypeVisible(type: string, visibleTypes?: Record<string,boolean>): boolean {
 return visibleTypes?.[type.trim().toLowerCase()] !== false;
}
export function withVisibleTypes<T extends {type:string}>(titles:T[], visibleTypes?:Record<string,boolean>): T[] {
 return titles.filter(title=>isTypeVisible(title.type,visibleTypes));
}
export interface Settings { visibleTypes?: Record<string,boolean> | undefined; id: string; lastBackupAt?: number | undefined; layout: 'grid' | 'list'; density: string; showMature: boolean; hideMatureCovers: boolean; [key: string]: unknown }
export interface Backup { app: string; version: number; exportedAt?: string | undefined; titles: Title[]; sources: Source[]; settings: Record<string, unknown>; imgs: Record<string, string>; tags?: Tag[] | undefined; [key: string]: unknown }
export const initialTags = 'Anal, Apocalypse, Bestiality, Big Breasts, Cultivation, Dark-Skin, Delinquent, Demon, Demon Girl, Dog, Double-Penetration, Drama, Elf, Futanari, Ghost, Goblin, Gore, Group, Gyaru, Harem, Horror, Horse, Impregnation, Incest, Isekai, Mafia, Magic, Martial Art, Mature, Milf, Monster, Multi-Work Series, Murim, Netorare, Netorase, Netori, Pregnant, Prostitution, PublicUse, Rape, Regressors, Reincarnation, Revenge, Romance, School Life, Schoolgirl-Uniform, Shotacon, Slave, Sleeping, Small Breasts, Sole Female, Squirting, System, Threesome, Time Travel, Transmigration, Violence'.split(', ').map(name=>name.toLowerCase());
const sourceRows: [string,string,string,string][] = [
 ['mangafire','MangaFire','https://mangafire.to/','Manga aggregator'],
 ['asura','Asura Scans','https://asurascans.com/comics','Scanlation'],
 ['hivetoons','Hive Toons','https://hivetoons.org/','Scanlation'],
 ['thunder','Thunder Scans','https://en-thunderscans.com/','Scanlation'],
 ['drake','Drake Comic','https://drakecomic.net/','Scanlation'],
 ['toongod','ToonGod','https://www.toongod.org/home/','Adult webtoons'],
 ['toonily2','Toonily','https://toonily.com/','Adult webtoons'],
 ['nhentai','nhentai','https://nhentai.net/','Adult doujinshi'],
 ['rolia','Rolia Scan','https://roliascan.com/home/','Scanlation'],
 ['stonescape','Stonescape','https://stonescape.xyz/','Scanlation'],
];
export const initialSources: Source[] = sourceRows.map(([id,name,url,category]) => ({id,name,url,category,enabled:true,adult:['nhentai','toongod','toonily2'].includes(id),builtin:true}));
export const langFlags: Record<string,string> = { en:'🇬🇧', ja:'🇯🇵', zh:'🇨🇳', ko:'🇰🇷', es:'🇪🇸', 'es-MX':'🇲🇽' };
export const langNames: Record<string,string> = { en:'English', ja:'Japanese', zh:'Chinese', ko:'Korean', es:'Spanish', 'es-MX':'Spanish (Mexico)' };
const languages = new Map(Object.keys(langNames).map(code => [code.toLowerCase(), { name: langNames[code]!, flag: langFlags[code]! }]));
const languageRegions = new Map([['en', 'gb'], ['ja', 'jp'], ['zh', 'cn'], ['ko', 'kr'], ['es', 'es']]);
/** Resolve display metadata without changing saved locale strings. */
export function languageInfo(language?: string, fallback?: string): { code: string; name: string; flag?: string } {
 const code = language?.trim() || fallback?.trim() || 'en';
 const normalized = code.toLowerCase().replaceAll('_', '-');
 let known = languages.get(normalized);
 if (!known) {
  try {
   const locale = new Intl.Locale(normalized);
   const region = locale.region?.toLowerCase();
   // A regional translation must not acquire a different country's flag.
   known = region
    ? languages.get(`${locale.language}-${region}`) ?? (languageRegions.get(locale.language) === region ? languages.get(locale.language) : undefined)
    : !locale.script ? languages.get(locale.language) : undefined;
  } catch { /* Keep unrecognized imported language codes visible. */ }
 }
 return known ? { code, ...known } : { code, name: code.toUpperCase() };
}
/** Distinct languages represented by a title and its saved chapter translations. */
export function titleLanguages(title: Pick<Title,'lang'|'chapterLinks'>): string[] {
 const codes=[title.lang,...(title.chapterLinks??[]).map(chapter=>chapter.lang)];
 const seen=new Set<string>();
 const result:string[]=[];
 for(const code of codes) {
  const info=languageInfo(code,title.lang);
  const key=info.flag??info.code.trim().toLowerCase().replaceAll('_','-');
  if(seen.has(key))continue;
  seen.add(key);
  result.push(info.code);
 }
 return result;
}
export function safeUrl(value?: string): string | undefined {
 try { const url = new URL(value || ''); return ['http:', 'https:'].includes(url.protocol) ? url.href : undefined; } catch { return undefined; }
}
// Canonical form of a link so "same site and same link" always compares equal:
// https assumed, www dropped, trailing slash and #fragment removed, tracking params dropped.
export function normalizeUrl(value?: string): string | undefined {
 const url = safeUrl(value);
 if (!url) return undefined;
 try {
  const u = new URL(url);
  u.protocol = 'https:';
  u.hostname = u.hostname.replace(/^www\./, '');
  u.hash = '';
  u.pathname = (u.pathname.replace(/\/+$/, '') || '/');
  for (const key of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid)/i.test(key)) u.searchParams.delete(key);
  return u.href;
 } catch { return undefined; }
}
/**
 * A link that points at one specific page, in canonical form. A website's front page ("https://site.com/")
 * is not specific: many titles can share it (the Add form fills it in from the chosen source),
 * so it must never be used to decide that two titles are the same.
 */
export function specificUrl(value?: string): string | undefined {
 const link = normalizeUrl(value);
 if (!link) return undefined;
 const u = new URL(link);
 return u.pathname === '/' && !u.search ? undefined : link;
}
export function emptyTitle(): Title {
 const now = Date.now();
 return { id: crypto.randomUUID(), name:'', altNames:[], type:'manga', pubStatus:'ongoing', status:'plan', favorite:false, notes:'', tags:[], categories:[], mature:false, createdAt:now, updatedAt:now, history:[], progress:{chap:0,ts:now}, latest:{chap:0,ts:now}, chapterLinks:[] };
}
/** Special (non-numeric) chapter links use chap -1 plus a label, and sort after numbered chapters. */
export function chapterName(l: Pick<ChapterLink,'chap'|'label'>) { return l.label ? String(l.label) : String(l.chap); }
export function parseChapterInput(v: string): { chap: number; label?: string } | undefined { const t=v.trim(); if(!t) return undefined; const n=Number(t); if(Number.isFinite(n)) return n<0?undefined:{chap:n}; return {chap:-1,label:t}; }
export function sortChapterLinks<T extends Pick<ChapterLink,'chap'|'label'>>(links: T[]) { return [...links].sort((a,b)=>(a.label?1:0)-(b.label?1:0)||(a.label&&b.label?String(a.label).localeCompare(String(b.label)):a.chap-b.chap)); }
