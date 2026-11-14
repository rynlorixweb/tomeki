export const statuses = ['reading', 'plan', 'completed', 'on_hold', 'dropped', 'upcoming'] as const;
export const statusLabels: Record<string, string> = { reading: 'Reading', plan: 'Plan to read', completed: 'Completed', on_hold: 'On hold', dropped: 'Dropped', upcoming: 'Upcoming' };
export const types = ['manga', 'webtoon', 'manhwa', 'manhua', 'doujinshi', 'other'];
export interface ChapterPoint { chap: number; ts: number; [key: string]: unknown }
export interface HistoryPoint { ts: number; chap: number; kind: string; [key: string]: unknown }
export interface ChapterLink { id: string; chap: number; url: string; [key: string]: unknown }
export interface Title {
 id: string; name: string; siteId?: string; altNames: string[]; author?: string;
 type: string; pubStatus: string; status: string; favorite: boolean; notes: string;
 tags: string[]; tagIds?: string[]; categories: string[]; mature: boolean;
 createdAt: number; updatedAt: number; history: HistoryPoint[];
 progress?: ChapterPoint; latest?: ChapterPoint; rating?: number; coverRef?: string;
 url?: string; lastReadAt?: number; startedAt?: number; completedAt?: number;
 releaseDate?: string; chapterLinks?: ChapterLink[]; [key: string]: unknown;
}
export interface Source { id: string; name: string; url: string; category: string; enabled: boolean; adult: boolean; builtin?: boolean; [key: string]: unknown }
export interface Tag { id: string; name: string }
export interface Settings { id: string; layout: 'grid' | 'list'; density: string; showMature: boolean; hideMatureCovers: boolean; [key: string]: unknown }
export interface Backup { app: string; version: number; exportedAt?: string; titles: Title[]; sources: Source[]; settings: Record<string, unknown>; imgs: Record<string, string>; tags?: Tag[]; [key: string]: unknown }
export const initialTags = 'Anal, Apocalypse, Bestiality, Big Breasts, Cultivation, Dark-Skin, Delinquent, Demon, Demon Girl, Dog, Double-Penetration, Drama, Elf, Futanari, Ghost, Goblin, Gore, Group, Gyaru, Harem, Horror, Horse, Impregnation, Incest, Isekai, Mafia, Magic, Martial Art, Mature, Milf, Monters, Multi-Work Series, Murim, Netorare, Netorase, Netori, Pregnant, Prostitution, PublicUse, Rape, Regressors, Reincarnation, Revenge, Romance, School Life, Schoolgirl-Uniform, Shotacon, Slave, Sleeping, Small Breasts, Sole Female, Squirting, System, Threesome, Time Travel, Transmigration, Violence'.split(', ');
export const initialSources: Source[] = [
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
].map(([id,name,url,category]) => ({id,name,url,category,enabled:true,adult:['nhentai','toongod','toonily2'].includes(id),builtin:true}));
export function safeUrl(value?: string): string | undefined {
 try { const url = new URL(value || ''); return ['http:', 'https:'].includes(url.protocol) ? url.href : undefined; } catch { return undefined; }
}
export function emptyTitle(): Title {
 const now = Date.now();
 return { id: crypto.randomUUID(), name:'', altNames:[], type:'manga', pubStatus:'ongoing', status:'plan', favorite:false, notes:'', tags:[], categories:[], mature:false, createdAt:now, updatedAt:now, history:[], progress:{chap:0,ts:now}, latest:{chap:0,ts:now}, chapterLinks:[] };
}