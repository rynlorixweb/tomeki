import { changeStatus } from './library-rules';
import { safeUrl, specificUrl, type Source, type Title } from './library-types';

/**
 * Turns a pasted or shared link into Add-form values. It only reads the text of the
 * link (and, for shares, the page title the browser already sent). Nothing is fetched.
 */
export interface LinkGuess {
  url: string;
  host: string;
  siteId?: string;
  sourceName?: string;
  name: string;
  chap?: number;
  author?: string;
  nhentaiGallery?: boolean;
  kind: 'chapter' | 'series' | 'unknown';
}

const GENERIC = new Set(['manga', 'manhwa', 'manhua', 'webtoon', 'webtoons', 'comic', 'comics', 'series', 'serie', 'read', 'reader', 'title', 'titles', 'book', 'books', 'view', 'viewer', 'list', 'detail', 'details', 'info', 'chapter', 'chapters', 'chap', 'ch', 'episode', 'episodes', 'ep', 'page', 'pages', 'home', 'new', 'latest', 'g', 'gallery', 'series-list', 'projects', 'project', 'online', 'mangas']);
const CHAPTER_WORD = /^(?:chapters?|chap|ch|episodes?|ep|eps)$/i;
const CHAPTER_TOKEN = /(?:^|[-_ ])(?:chapter|chap|ch|episode|eps?)[-_. ]?(\d+(?:[.-]\d{1,2})?)(?=$|[-_/. ])/i;
const CHAPTER_TAIL = /[-_ ]*(?:chapter|chap|ch|episode|eps?)[-_. ]?\d+(?:[.-]\d{1,2})?(?=$|[-_/. ]).*$/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LANG = /^[a-z]{2}(?:-[a-z]{2})?$/i;
const SMALL_WORDS = new Set(['a', 'an', 'the', 'of', 'in', 'on', 'to', 'and', 'or', 'for', 'at', 'by', 'vs', 'as']);
const BAD_PAGE_TITLE = /just a moment|attention required|access denied|forbidden|not found|\b40[134]\b|cloudflare|error/i;

/** First http(s) link in shared text, or a bare "domain.com/path" typed by hand. */
export function extractUrl(...texts: (string | undefined)[]): string | undefined {
  for (const raw of texts) {
    const text = raw?.trim();
    if (!text) continue;
    const found = text.match(/https?:\/\/[^\s<>"']+/i)?.[0]?.replace(/[)\].,;!?]+$/, '');
    if (found && safeUrl(found)) return found;
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?(\/\S*)?$/i.test(text)) {
      const guess = `https://${text}`;
      if (safeUrl(guess)) return guess;
    }
  }
  return undefined;
}

function hostBrand(host: string) { return host.split('.').slice(0, -1).join('').replace(/[^a-z0-9]/g, ''); }
const slug = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Match by host first (exact or subdomain), then by the site's distinctive name for moved domains. */
export function matchSource(host: string, sources: Source[]): Source | undefined {
  const bare = host.replace(/^www\./, '');
  const byHost = sources.find(s => {
    const base = safeUrl(s.url);
    if (!base) return false;
    const sh = new URL(base).hostname.replace(/^www\./, '');
    return bare === sh || bare.endsWith(`.${sh}`);
  });
  if (byHost) return byHost;
  const brand = hostBrand(bare);
  return sources.find(s => {
    const key = slug(String(s['id']).replace(/\d+$/, ''));
    const name = slug(s.name);
    return (key.length >= 5 && brand.includes(key)) || (name.length >= 5 && brand.includes(name));
  });
}

function humanize(segment: string): string {
  let text: string;
  try { text = decodeURIComponent(segment); } catch { text = segment; }
  text = text
    .replace(/\.(?=[a-z0-9]{3,6}$)(?![a-z]*[aeiouy][a-z]*$)[a-z0-9]+$/i, '')   // site ids like "one-piece.dkw"
    .replace(/-(?=[0-9a-f]*\d)[0-9a-f]{6,12}$/i, '')                              // trailing hashes like "-3f1a2b9c"
    .replace(/^\d{3,}[-_]/, '');                                                  // leading numeric ids
  const words = text.split(/[-_+\s]+/).filter(Boolean);
  const cased = words.map((w, i) => (i > 0 && SMALL_WORDS.has(w.toLowerCase()) ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1)));
  const result = cased.join(' ').trim();
  return result.length >= 2 ? result : '';
}

/**
 * Doujin-style titles carry tags: "(C99) [Circle (Artist)] Title [English] [Group]".
 * Keep the title, and offer the artist as author.
 */
export function cleanTitleText(raw: string): { name: string; author?: string } {
  let text = raw.replace(/\s+/g, ' ').trim();
  let author: string | undefined;
  const lead = text.match(/^(?:\([^)]{1,40}\)\s*)?\[([^\]]{1,80})\]\s*/);
  if (lead?.[1]) {
    author = lead[1].match(/\(([^)]+)\)\s*$/)?.[1]?.trim() ?? lead[1].trim();
    text = text.slice(lead[0].length);
  }
  text = text.replace(/(?:\s*\[[^\]]*\])+\s*$/, '').trim();
  if (text.length < 2) return { name: raw.trim() };
  return author ? { name: text, author } : { name: text };
}

/** Page titles such as "Read Solo Leveling Chapter 45 - Asura Scans" → "Solo Leveling". */
function titleFromHint(hint: string | undefined, sourceName: string | undefined, fromUrl: string): { name: string; author?: string } {
  const none = { name: '' };
  if (!hint) return none;
  let text = hint.trim();
  if (!text || BAD_PAGE_TITLE.test(text)) return none;
  const parts = text.split(/\s+[-–—|·»•]\s+/).map(p => p.trim()).filter(Boolean);
  const source = sourceName ? slug(sourceName) : '';
  const pick = parts.find(p => !source || !slug(p).includes(source)) ?? parts[0] ?? '';
  text = pick.replace(/^(?:read|watch)\s+/i, '').replace(/\s*(?:chapter|chap\.?|ch\.?|episode|ep\.?)\s*\d+(?:\.\d+)?.*$/i, '').replace(/\s+(?:online|raw|manga|manhwa)$/i, '').trim();
  const cleaned = cleanTitleText(text);
  if (cleaned.name.length < 2 || cleaned.name.length > 120) return none;
  if (fromUrl) {
    const known = fromUrl.toLowerCase().split(/\s+/).filter(w => w.length >= 3);
    if (!known.some(w => cleaned.name.toLowerCase().includes(w))) return none;
  }
  return cleaned;
}

/** nhentai reader pages (/g/123/4/) are saved as the gallery page (/g/123/). */
function canonicalUrl(url: URL): string {
  const gallery = url.hostname.replace(/^www\./, '') === 'nhentai.net' ? url.pathname.match(/^\/g\/(\d+)(?:\/\d+)?\/?$/) : null;
  return gallery ? `https://nhentai.net/g/${gallery[1]}/` : url.href;
}

export function parseLink(raw: string, sources: Source[], pageTitle?: string): LinkGuess | undefined {
  const href = extractUrl(raw);
  const safe = href ? safeUrl(href) : undefined;
  if (!safe) return undefined;
  const url = new URL(safe);
  const host = url.hostname.replace(/^www\./, '');
  const nhentaiGallery = host === 'nhentai.net' && /^\/g\/\d+(?:\/\d+)?\/?$/.test(url.pathname);
  const source = matchSource(host, sources);
  // Text pasted next to the link counts as a page title only when it looks like one
  // ("Some Title » Site" or mentions the site), so "Check this out:" is never used as a name.
  const around = raw.replace(/https?:\/\/\S+/gi, ' ').replace(/\s+/g, ' ').trim();
  const looksLikeTitle = !!around && (/\s[-–—|·»•]\s/.test(around) || (!!source && slug(around).includes(slug(source.name))));
  if (!pageTitle && looksLikeTitle) pageTitle = around;

  const segments = url.pathname.split('/').filter(Boolean);
  const lower = segments.map(s => s.toLowerCase());
  let chap: number | undefined;
  let chapterIndex = -1;
  let stripped = '';

  for (let i = 0; i < segments.length && chap === undefined; i++) {
    const seg = segments[i] ?? '';
    const next = segments[i + 1];
    const inline = seg.match(CHAPTER_TOKEN);
    if (inline?.[1]) {
      chap = Number(inline[1].replace('-', '.'));
      chapterIndex = i;
      stripped = seg.replace(CHAPTER_TAIL, '');
    } else if (CHAPTER_WORD.test(seg) && next && /^\d+(?:\.\d+)?$/.test(next)) {
      chap = Number(next);
      chapterIndex = i;
    }
  }
  if (chap === undefined) {
    for (const key of ['chapter', 'chap', 'ch', 'episode', 'ep']) {
      const value = url.searchParams.get(key);
      if (value && /^\d+(?:\.\d+)?$/.test(value)) { chap = Number(value); break; }
    }
  }
  const sawChapterWord = lower.some(s => CHAPTER_WORD.test(s) || CHAPTER_TOKEN.test(s));

  const usable = (seg: string, index: number) => {
    const l = seg.toLowerCase();
    return !GENERIC.has(l) && !UUID.test(seg) && !/^\d+$/.test(seg) && !LANG.test(seg) && !CHAPTER_WORD.test(seg) && !(index === chapterIndex);
  };

  let slugText = '';
  if (stripped.replace(/[-_\s]/g, '').length >= 2 && !GENERIC.has(stripped.toLowerCase())) slugText = stripped;
  if (!slugText) {
    const upto = chapterIndex >= 0 ? chapterIndex : segments.length;
    for (let i = upto - 1; i >= 0; i--) { if (usable(segments[i] ?? '', i)) { slugText = segments[i] ?? ''; break; } }
  }
  const fromUrl = slugText ? humanize(slugText) : '';
  const hinted = titleFromHint(pageTitle, source?.name, fromUrl);
  const name = hinted.name || fromUrl;

  const kind: LinkGuess['kind'] = chap !== undefined || sawChapterWord ? 'chapter' : name ? 'series' : 'unknown';
  const guess: LinkGuess = { url: canonicalUrl(url), host, name, kind };
  if (nhentaiGallery) guess.nhentaiGallery = true;
  if (hinted.name && hinted.author) guess.author = hinted.author;
  if (source) { guess.siteId = source.id; guess.sourceName = source.name; }
  if (chap !== undefined && Number.isFinite(chap)) guess.chap = chap;
  return guess;
}

const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '');

/** A title already in the library for this link (same address, or same name). */
export function findDuplicate(titles: Title[], guess: LinkGuess): Title | undefined {
  // A website's front page is shared by many titles, so only a specific page counts as "the same address".
  const sameAddress = !!specificUrl(guess.url);
  return titles.find(t => (sameAddress && (t.url === guess.url || (t.chapterLinks ?? []).some(l => l.url === guess.url))) || (!!guess.name && norm(t.name) === norm(guess.name)));
}

/** Fills only what the link tells us, and never overwrites what is already typed. */
export function applyGuess(base: Title, guess: LinkGuess, now = Date.now()): Title {
  let t: Title = { ...base };
  if (guess.name && !t.name.trim()) t.name = guess.name;
  if (guess.siteId && !t.siteId) t.siteId = guess.siteId;
  if (guess.siteId === 'toongod' || guess.siteId === 'toonily2') {
    t.type = 'webtoon'; // Displayed as Adult Manhwa.
    t.mature = true;
  }
  if (guess.author && !t.author) t.author = guess.author;
  if (guess.nhentaiGallery) {
    t.type = 'doujinshi';
    t.pubStatus = 'completed';
    t.mature = true;
    t = changeStatus(t, 'completed', now);
    // A gallery is one saved item; /1/ opens its first reader page (not chapter 1 of a series).
    const id = guess.url.match(/^https:\/\/nhentai\.net\/g\/([1-9]\d{0,9})\/$/)?.[1];
    if (id) {
      // Gallery numbers are searchable alternative titles, even when metadata lookup fails.
      if (!t.altNames.some(name => name.trim() === id)) t.altNames = [...t.altNames, id];
      const firstPage = `https://nhentai.net/g/${id}/1/`;
      if (!(t.chapterLinks ?? []).some(link => link.url === firstPage)) {
        t.chapterLinks = [...(t.chapterLinks ?? []), { id: crypto.randomUUID(), chap: 1, url: firstPage, read: true }];
      }
      if ((t.latest?.chap ?? 0) < 1) t.latest = { chap: 1, ts: now };
      if ((t.progress?.chap ?? 0) < 1) t.progress = { chap: 1, ts: now };
    }
  }
  if (guess.kind === 'chapter' && guess.chap !== undefined) {
    const links = t.chapterLinks ?? [];
    if (!links.some(l => l.url === guess.url)) t.chapterLinks = [...links, { id: crypto.randomUUID(), chap: guess.chap, url: guess.url, lang: 'en' }];
    const latest = t.latest?.chap ?? 0;
    if (guess.chap > latest) t.latest = { chap: guess.chap, ts: now };
    // Progress sits one chapter before the link, so "Continue reading" opens exactly this chapter.
    if ((t.progress?.chap ?? 0) === 0 && guess.chap > 1) t.progress = { chap: Math.floor(guess.chap) - 1, ts: now };
    if (t.status === 'plan') t = changeStatus(t, 'reading', now);
  } else if (!t.url) {
    t.url = guess.url;
  }
  return t;
}
