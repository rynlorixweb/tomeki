import { emptyTitle, safeUrl, types, type Backup, type Source, type Title } from './library-types';

/**
 * Turns backups from other manga apps into a normal Tomeki backup, so the usual preview, duplicate options,
 * recovery snapshot and import all apply:
 *  - Mihon / Tachiyomi (and forks): ".tachibk" / ".proto.gz", a gzip-compressed protobuf.
 *  - Kotatsu and Kuroha: a ".zip" of JSON files ("favourites", "history", "categories", ...).
 * Nothing here touches the network. Covers stay as links to the original sites.
 */

export type BackupFormat = 'json' | 'gzip' | 'zip' | 'unknown';
export interface ExternalImport {
  label: string;
  backup: Backup;
  /** Titles saved in the other app's library. */
  library: number;
  /** Titles that were only opened/read, never saved to a library (imported only when asked). */
  historyOnly: number;
  notes: string[];
}
interface Options { sources: Source[]; includeHistoryOnly?: boolean }

const MAX_ENTRY_BYTES = 300 * 1024 * 1024;

/** What kind of file this is, from its first bytes (never from its name). */
export function sniffBackup(bytes: Uint8Array): BackupFormat {
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) return 'gzip';
  if (bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 3 || bytes[2] === 5)) return 'zip';
  let i = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 3 : 0;
  while (i < bytes.length && (bytes[i] === 0x20 || bytes[i] === 0x0a || bytes[i] === 0x0d || bytes[i] === 0x09)) i++;
  return bytes[i] === 0x7b || bytes[i] === 0x5b ? 'json' : 'unknown';
}

export async function readExternalBackup(bytes: Uint8Array, options: Options): Promise<ExternalImport> {
  const format = sniffBackup(bytes);
  if (format === 'gzip') return mihonImport(parseMihon(await inflate(bytes, 'gzip')), options);
  if (format === 'zip') return kotatsuImport(await unzip(bytes, name => ENTRY_NAMES.has(entryName(name))), options);
  throw new Error('This is not a Mihon, Tachiyomi, Kotatsu or Kuroha backup.');
}

// ---------- decompression ----------

async function inflate(data: Uint8Array, format: 'gzip' | 'deflate-raw'): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') throw new Error('This browser cannot open compressed backups. Update your browser and try again.');
  try {
    const source = new ReadableStream<Uint8Array>({ start(controller) { controller.enqueue(data); controller.close(); } });
    const decompress = new DecompressionStream(format) as unknown as ReadableWritablePair<Uint8Array, Uint8Array>;
    return new Uint8Array(await new Response(source.pipeThrough(decompress) as ReadableStream<Uint8Array>).arrayBuffer());
  } catch {
    throw new Error('This backup file is damaged and could not be opened.');
  }
}

/** Reads the named files out of a ZIP (stored or deflated). Only entries `wanted` returns true for are opened. */
async function unzip(bytes: Uint8Array, wanted: (name: string) => boolean = () => true): Promise<Map<string, Uint8Array>> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i--) if (view.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error('This ZIP file is damaged or incomplete.');
  const count = view.getUint16(end + 10, true);
  let p = view.getUint32(end + 16, true);
  const files = new Map<string, Uint8Array>();
  for (let n = 0; n < count && p + 46 <= bytes.length; n++) {
    if (view.getUint32(p, true) !== 0x02014b50) break;
    const method = view.getUint16(p + 10, true), compressed = view.getUint32(p + 20, true), size = view.getUint32(p + 24, true);
    const nameLength = view.getUint16(p + 28, true), extraLength = view.getUint16(p + 30, true), commentLength = view.getUint16(p + 32, true);
    const local = view.getUint32(p + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLength));
    p += 46 + nameLength + extraLength + commentLength;
    if (name.endsWith('/') || !wanted(name)) continue;
    if (size > MAX_ENTRY_BYTES) throw new Error(`"${name}" is too large to import.`);
    if (view.getUint32(local, true) !== 0x04034b50) continue;
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const raw = bytes.subarray(start, start + compressed);
    if (method === 0) files.set(name, raw);
    else if (method === 8) files.set(name, await inflate(raw, 'deflate-raw'));
    else throw new Error('This ZIP uses a compression method Tomeki cannot read.');
  }
  return files;
}

// ---------- shared helpers ----------

const plain = (value: string) => value.toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]+/g, '');
const asText = (b: Uint8Array) => new TextDecoder().decode(b);

/** A stable id so importing the same file twice recognises the titles it already added. */
function stableId(kind: string, key: string) {
  let a = 0x811c9dc5, b = 0x9747b28c;
  for (let i = 0; i < key.length; i++) { const c = key.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x85ebca6b) ^ (b >>> 13); }
  return `${kind}-${(a >>> 0).toString(16).padStart(8, '0')}${(b >>> 0).toString(16).padStart(8, '0')}`;
}

function sourceByName(sources: Source[], name: string): Source | undefined {
  const want = plain(name);
  if (want.length < 3) return undefined;
  const known = sources.map(source => ({ source, key: plain(source.name) })).filter(s => s.key.length >= 3);
  return (known.find(s => s.key === want) ?? known.find(s => s.key.includes(want) || want.includes(s.key)))?.source;
}
function sourceByUrl(sources: Source[], url: string): Source | undefined {
  const safe = safeUrl(url);
  if (!safe) return undefined;
  const host = new URL(safe).hostname.replace(/^www\./, '');
  const withHost = sources.flatMap(source => { const s = safeUrl(source.url); return s ? [{ source, host: new URL(s).hostname.replace(/^www\./, '') }] : []; });
  return (withHost.find(s => s.host === host) ?? withHost.find(s => host.endsWith(`.${s.host}`) || s.host.endsWith(`.${host}`)))?.source;
}

/** A shelf name from the other app, as a Tomeki reading status. */
function statusFromShelf(name: string): string | undefined {
  const n = name.toLowerCase();
  if (/drop|abandon|discard|stopp?ed/.test(n)) return 'dropped';
  if (/hold|paus/.test(n)) return 'on_hold';
  if (/plan|to.?read|backlog|queue|want|later/.test(n)) return 'plan';
  if (/complet|finish|done/.test(n)) return 'completed';
  if (/^(currently )?reading$|in progress|ongoing/.test(n)) return 'reading';
  return undefined;
}

function guessType(tags: string[], sourceName: string): string {
  const all = [...tags, sourceName].map(t => t.toLowerCase());
  for (const kind of ['manhwa', 'manhua', 'doujinshi']) if (types.includes(kind) && all.some(t => t.includes(kind))) return kind;
  if (all.some(t => t.includes('doujin') || t.includes('nhentai'))) return 'doujinshi';
  return 'manga';
}

interface Draft {
  idKey: string; name: string; altNames?: string[]; author?: string | undefined; url?: string | undefined; coverUrl?: string | undefined;
  source?: Source | undefined; sourceLabel: string; tags: string[]; mature: boolean; pubStatus: string;
  read: number; latest: number; shelves: string[]; addedAt?: number | undefined; lastReadAt?: number | undefined;
}

function toTitle(kind: string, d: Draft): Title {
  const now = Date.now();
  const createdAt = d.addedAt && d.addedAt > 0 ? d.addedAt : d.lastReadAt && d.lastReadAt > 0 ? d.lastReadAt : now;
  const lastReadAt = d.lastReadAt && d.lastReadAt > 0 ? d.lastReadAt : undefined;
  const read = Math.max(0, d.read), latest = Math.max(d.latest, read);
  let status = d.shelves.map(statusFromShelf).find(Boolean);
  if (!status) status = latest > 0 && read >= latest && d.pubStatus === 'completed' ? 'completed' : read > 0 ? 'reading' : 'plan';
  const t: Title = {
    ...emptyTitle(),
    id: stableId(kind, d.idKey),
    name: d.name.trim(),
    altNames: d.altNames ?? [],
    type: guessType(d.tags, d.sourceLabel),
    pubStatus: d.pubStatus,
    status,
    tags: [...new Set(d.tags.map(x => x.trim()).filter(Boolean))],
    mature: d.mature,
    createdAt,
    updatedAt: lastReadAt ?? createdAt,
    history: [],
  };
  if (d.author) t.author = d.author;
  if (d.source) t.siteId = d.source.id;
  const url = safeUrl(d.url);
  if (url) t.url = url;
  const cover = safeUrl(d.coverUrl);
  if (cover) t.coverUrl = cover;
  if (read > 0) t.progress = { chap: read, ts: lastReadAt ?? createdAt };
  if (latest > 0) t.latest = { chap: latest, ts: lastReadAt ?? createdAt };
  if (lastReadAt) t.lastReadAt = lastReadAt;
  if (status === 'completed') t.completedAt = lastReadAt ?? createdAt;
  if (!d.source && d.sourceLabel) t.notes = `Imported from ${kind === 'mihon' ? 'Mihon' : 'Kotatsu/Kuroha'} · source: ${d.sourceLabel}`;
  return t;
}

const many = (n: number, one: string, other: string) => (n === 1 ? one : other);

function assemble(label: string, kind: string, drafts: Draft[], libraryCount: number, historyOnly: number, options: Options, notes: string[]): ExternalImport {
  const seen = new Set<string>();
  const titles = drafts.filter(d => d.name.trim()).map(d => toTitle(kind, d)).filter(t => !seen.has(t.id) && !!seen.add(t.id));
  if (!titles.length) throw new Error(`No titles were found in this ${label} backup${historyOnly ? '. It only has reading history; tick "also import titles you only read" to bring those in' : ''}.`);
  const backup: Backup = {
    app: 'tomeki', version: 1, exportedAt: new Date().toISOString(), titles,
    // Current sources are passed through so "Replace library" does not wipe the Sources page.
    sources: options.sources, settings: {}, imgs: {}, tags: [], importedFrom: label,
  };
  return { label, backup, library: libraryCount, historyOnly, notes };
}

// ---------- Mihon / Tachiyomi (gzip + protobuf) ----------

interface RawField { no: number; wire: number; num: bigint; bytes: Uint8Array }
const NOTHING = new Uint8Array(0);

function* fieldsOf(b: Uint8Array): Generator<RawField> {
  let p = 0;
  const varint = (): bigint => {
    let result = 0n, shift = 0n;
    for (;;) {
      if (p >= b.length) throw new Error('truncated');
      const x = b[p++]!;
      result |= BigInt(x & 0x7f) << shift;
      if (!(x & 0x80)) return result;
      shift += 7n;
      if (shift > 70n) throw new Error('bad varint');
    }
  };
  while (p < b.length) {
    const key = Number(varint());
    const no = key >>> 3, wire = key & 7;
    if (no === 0) throw new Error('bad field');
    if (wire === 0) yield { no, wire, num: varint(), bytes: NOTHING };
    else if (wire === 2) { const length = Number(varint()); if (p + length > b.length) throw new Error('truncated'); yield { no, wire, num: 0n, bytes: b.subarray(p, p + length) }; p += length; }
    else if (wire === 5) { if (p + 4 > b.length) throw new Error('truncated'); yield { no, wire, num: 0n, bytes: b.subarray(p, p + 4) }; p += 4; }
    else if (wire === 1) { if (p + 8 > b.length) throw new Error('truncated'); yield { no, wire, num: 0n, bytes: b.subarray(p, p + 8) }; p += 8; }
    else throw new Error('unsupported wire type');
  }
}
const float32 = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, 4).getFloat32(0, true);

interface MihonManga {
  source: string; url: string; title: string; artist: string; author: string; genre: string[]; status: number; thumbnail: string;
  addedAt: number; favorite: boolean; categories: number[]; chapters: { read: boolean; number: number }[]; lastRead: number;
}
interface MihonBackup { manga: MihonManga[]; categories: Map<number, string>; sources: Map<string, string> }

function parseMihonManga(b: Uint8Array): MihonManga {
  const m: MihonManga = { source: '0', url: '', title: '', artist: '', author: '', genre: [], status: 0, thumbnail: '', addedAt: 0, favorite: true, categories: [], chapters: [], lastRead: 0 };
  for (const f of fieldsOf(b)) {
    switch (f.no) {
      case 1: m.source = f.num.toString(); break;
      case 2: m.url = asText(f.bytes); break;
      case 3: m.title = asText(f.bytes); break;
      case 4: m.artist = asText(f.bytes); break;
      case 5: m.author = asText(f.bytes); break;
      case 7: m.genre.push(asText(f.bytes)); break;
      case 8: m.status = Number(f.num); break;
      case 9: m.thumbnail = asText(f.bytes); break;
      case 13: m.addedAt = Number(f.num); break;
      case 17: if (f.wire === 2) { for (const x of packedVarints(f.bytes)) m.categories.push(x); } else m.categories.push(Number(f.num)); break;
      case 100: m.favorite = f.num !== 0n; break;
      case 16: {
        let read = false, number = -1;
        for (const c of fieldsOf(f.bytes)) { if (c.no === 4) read = c.num !== 0n; else if (c.no === 9 && c.wire === 5) number = float32(c.bytes); }
        m.chapters.push({ read, number });
        break;
      }
      case 104: for (const h of fieldsOf(f.bytes)) if (h.no === 2) m.lastRead = Math.max(m.lastRead, Number(h.num)); break;
      default: break;
    }
  }
  return m;
}
function packedVarints(b: Uint8Array): number[] {
  const out: number[] = [];
  let value = 0, scale = 1;
  for (const x of b) { value += (x & 0x7f) * scale; if (x & 0x80) scale *= 128; else { out.push(value); value = 0; scale = 1; } }
  return out;
}

function parseMihon(bytes: Uint8Array): MihonBackup {
  const result: MihonBackup = { manga: [], categories: new Map(), sources: new Map() };
  try {
    for (const f of fieldsOf(bytes)) {
      if (f.no === 1 && f.wire === 2) result.manga.push(parseMihonManga(f.bytes));
      else if (f.no === 2 && f.wire === 2) {
        let name = '', order = 0;
        for (const c of fieldsOf(f.bytes)) { if (c.no === 1) name = asText(c.bytes); else if (c.no === 2) order = Number(c.num); }
        if (name) result.categories.set(order, name);
      } else if (f.no === 101 && f.wire === 2) {
        let name = '', id = '';
        for (const c of fieldsOf(f.bytes)) { if (c.no === 1) name = asText(c.bytes); else if (c.no === 2) id = c.num.toString(); }
        if (name && id) result.sources.set(id, name);
      }
    }
  } catch {
    throw new Error('This file is not a readable Mihon or Tachiyomi backup.');
  }
  if (!result.manga.some(m => m.title.trim())) throw new Error('No titles were found. This does not look like a Mihon or Tachiyomi backup.');
  return result;
}

const MIHON_STATUS: Record<number, string> = { 1: 'ongoing', 2: 'completed', 3: 'ongoing', 4: 'completed', 5: 'cancelled', 6: 'hiatus' };

function mihonImport(backup: MihonBackup, options: Options): ExternalImport {
  const notes: string[] = [];
  let relative = 0, unmatched = 0;
  const library = backup.manga.filter(m => m.favorite);
  const historyOnly = backup.manga.length - library.length;
  const chosen = options.includeHistoryOnly ? backup.manga : library;
  const drafts: Draft[] = chosen.map(m => {
    const sourceName = backup.sources.get(m.source) ?? '';
    const source = sourceByName(options.sources, sourceName);
    let url: string | undefined;
    if (safeUrl(m.url)) url = m.url;
    else if (source && m.url) { try { url = new URL(m.url, source.url).href; relative++; } catch { /* leave without a link */ } }
    if (!source) unmatched++;
    const numbers = m.chapters.map(c => c.number).filter(n => n >= 0);
    const readNumbers = m.chapters.filter(c => c.read).map(c => c.number).filter(n => n >= 0);
    const read = readNumbers.length ? Math.max(...readNumbers) : numbers.length ? 0 : m.chapters.filter(c => c.read).length;
    const latest = numbers.length ? Math.max(...numbers) : m.chapters.length;
    return {
      idKey: `${m.source}|${m.url}`, name: m.title, author: [m.author, m.artist].filter((x, i, a) => x && a.indexOf(x) === i).join(', ') || undefined,
      url, coverUrl: m.thumbnail, source, sourceLabel: sourceName, tags: m.genre, mature: false, pubStatus: MIHON_STATUS[m.status] ?? 'unknown',
      read, latest, shelves: m.categories.map(c => backup.categories.get(c)).filter((x): x is string => !!x), addedAt: m.addedAt, lastReadAt: m.lastRead,
    };
  });
  if (relative) notes.push(many(relative, "1 link was built from a Mihon relative path. Open it to check it.", `${relative} links were built from Mihon's relative paths. Open a few to check them.`));
  if (unmatched) notes.push(many(unmatched, '1 title is from a website that is not in your Sources, so it has no source set.', `${unmatched} titles are from websites that are not in your Sources, so they have no source set.`));
  return assemble('Mihon / Tachiyomi', 'mihon', drafts, library.length, historyOnly, options, notes);
}

// ---------- Kotatsu / Kuroha (zip of JSON) ----------

interface KManga { id?: number; title?: string; alt_title?: string | null; url?: string; public_url?: string; nsfw?: boolean; content_rating?: string | null; cover_url?: string; large_cover_url?: string | null; state?: string | null; author?: string | null; source?: string; tags?: { title?: string }[] }
interface KFavourite { manga_id?: number; category_id?: number; created_at?: number; manga?: KManga }
interface KHistory { manga_id?: number; created_at?: number; updated_at?: number; percent?: number; chapters?: number; manga?: KManga }
interface KCategory { category_id?: number; title?: string }

const KOTATSU_STATE: Record<string, string> = { ONGOING: 'ongoing', FINISHED: 'completed', ABANDONED: 'cancelled', PAUSED: 'hiatus', UPCOMING: 'upcoming' };
const ENTRY_NAMES = new Set(['index', 'favourites', 'history', 'categories']);
const entryName = (path: string) => path.replace(/\\/g, '/').split('/').pop()!.replace(/\.json$/i, '').toLowerCase();

function jsonArray<T>(files: Map<string, Uint8Array>, name: string): T[] {
  const entry = [...files].find(([path]) => entryName(path) === name)?.[1];
  if (!entry) return [];
  try {
    const value: unknown = JSON.parse(asText(entry));
    return Array.isArray(value) ? (value as T[]) : [];
  } catch {
    throw new Error(`The "${name}" part of this backup is damaged.`);
  }
}

function kotatsuImport(files: Map<string, Uint8Array>, options: Options): ExternalImport {
  const index = (() => { try { const raw = [...files].find(([p]) => entryName(p) === 'index')?.[1]; const value: unknown = raw ? JSON.parse(asText(raw)) : undefined; return (Array.isArray(value) ? value[0] : value) as { app_id?: string } | undefined; } catch { return undefined; } })();
  const favourites = jsonArray<KFavourite>(files, 'favourites');
  const history = jsonArray<KHistory>(files, 'history');
  const categories = new Map(jsonArray<KCategory>(files, 'categories').flatMap(c => (c.category_id !== undefined && c.title ? [[c.category_id, c.title] as const] : [])));
  if (!favourites.length && !history.length) throw new Error('No titles were found. This does not look like a Kotatsu or Kuroha backup.');
  const appId = (index?.app_id ?? '').toLowerCase();
  const label = appId.includes('kuroha') ? 'Kuroha' : appId.includes('kotatsu') ? 'Kotatsu' : 'Kotatsu / Kuroha';

  const historyById = new Map<number, KHistory>();
  for (const h of history) if (h.manga_id !== undefined) historyById.set(h.manga_id, h);
  const shelvesById = new Map<number, string[]>();
  const savedIds = new Set<number>();
  const entries: { manga: KManga; fav?: KFavourite | undefined; hist?: KHistory | undefined }[] = [];
  for (const fav of favourites) {
    if (!fav.manga || fav.manga_id === undefined) continue;
    savedIds.add(fav.manga_id);
    const shelf = fav.category_id !== undefined ? categories.get(fav.category_id) : undefined;
    if (shelf) shelvesById.set(fav.manga_id, [...(shelvesById.get(fav.manga_id) ?? []), shelf]);
    if (!entries.some(e => e.manga.id === fav.manga_id)) entries.push({ manga: fav.manga, fav, hist: historyById.get(fav.manga_id) });
  }
  const library = entries.length;
  const onlyHistory = history.filter(h => h.manga && h.manga_id !== undefined && !savedIds.has(h.manga_id));
  if (options.includeHistoryOnly) for (const h of onlyHistory) entries.push({ manga: h.manga!, hist: h });

  const notes: string[] = [];
  let estimated = 0, unmatched = 0;
  const drafts: Draft[] = entries.map(({ manga, fav, hist }) => {
    const url = manga.public_url || '';
    const source = sourceByUrl(options.sources, url);
    if (!source) unmatched++;
    const total = Math.max(0, hist?.chapters ?? 0);
    const percent = hist?.percent !== undefined && hist.percent > 0 ? Math.min(1, hist.percent) : 0;
    const read = total > 0 && percent > 0 ? (percent >= 0.999 ? total : Math.floor(percent * total)) : 0;
    if (read > 0) estimated++;
    const alt = (manga.alt_title ?? '').trim();
    return {
      idKey: `${manga.source ?? ''}|${manga.url ?? manga.id ?? manga.title}`, name: manga.title ?? '', altNames: alt ? [alt] : [], author: manga.author?.trim() || undefined,
      url, coverUrl: manga.cover_url || manga.large_cover_url || undefined, source, sourceLabel: manga.source ?? '',
      tags: (manga.tags ?? []).map(t => t.title ?? '').filter(Boolean), mature: !!manga.nsfw || (manga.content_rating ?? '').toUpperCase() === 'ADULT',
      pubStatus: KOTATSU_STATE[(manga.state ?? '').toUpperCase()] ?? 'unknown', read, latest: total,
      shelves: manga.id !== undefined ? shelvesById.get(manga.id) ?? [] : [], addedAt: fav?.created_at ?? hist?.created_at, lastReadAt: hist?.updated_at,
    };
  });
  if (estimated) notes.push(many(estimated, `1 reading position is an estimate from the title's progress percentage (${label} does not store chapter numbers).`, `${estimated} reading positions are estimates from each title's progress percentage (${label} does not store chapter numbers).`));
  if (unmatched) notes.push(many(unmatched, '1 title is from a website that is not in your Sources, so it has no source set.', `${unmatched} titles are from websites that are not in your Sources, so they have no source set.`));
  return assemble(label, 'kotatsu', drafts, library, onlyHistory.length, options, notes);
}
