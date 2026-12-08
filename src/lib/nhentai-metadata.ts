import { cleanTitleText } from './link-import';
import { safeUrl, type Title } from './library-types';

export interface GalleryMetadata {
  id: string;
  url: string;
  chapterUrl: string;
  name: string;
  author?: string;
  tags: string[];
  coverUrl?: string;
  lang?: string;
}

const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

const text = (value: unknown, limit = 200): string =>
  typeof value === 'string' ? value.trim().slice(0, limit) : '';

const galleryIdPattern = /^[1-9]\d{0,9}$/;

/** Only nhentai gallery or reader links are supported; never accept arbitrary remote URLs. */
export function nhentaiGalleryId(raw: string): string | undefined {
  const url = safeUrl(raw);
  if (!url) return undefined;
  const parsed = new URL(url);
  if (parsed.hostname !== 'nhentai.net' && parsed.hostname !== 'www.nhentai.net') return undefined;
  return parsed.pathname.match(/^\/g\/([1-9]\d{0,9})(?:\/\d+)?\/?$/)?.[1];
}

export function firstGalleryPage(id: string): string | undefined {
  return galleryIdPattern.test(id) ? `https://nhentai.net/g/${id}/1/` : undefined;
}

function coverUrl(value: unknown, mediaId: unknown, type: unknown): string | undefined {
  const cover = record(value) ? text(value['path'], 500) : '';
  if (cover) {
    const full = safeUrl(cover.startsWith('/') ? `https://t.nhentai.net${cover}` : cover.startsWith('galleries/') ? `https://t.nhentai.net/${cover}` : cover);
    if (full) {
      const url = new URL(full);
      if (/^t\d*\.nhentai\.net$/.test(url.hostname) && /^\/galleries\/\d+\/(?:cover|thumb)\.(?:jpe?g|png|webp)$/.test(url.pathname)) return full;
    }
  }
  const media = text(mediaId, 30);
  const format = record(type) ? text(type['t']) : '';
  if (!/^\d+$/.test(media)) return undefined;
  const extension = format === 'p' ? 'png' : format === 'w' ? 'webp' : 'jpg';
  return `https://t.nhentai.net/galleries/${media}/cover.${extension}`;
}

function languageCode(value: string): string | undefined {
  const languages: Record<string, string> = {
    english: 'en', japanese: 'ja', chinese: 'zh', korean: 'ko', spanish: 'es',
  };
  return languages[value.toLowerCase()];
}

/** Parse the official gallery response (v2, with support for older image metadata). */
export function parseGalleryMetadata(value: unknown, requestedId: string): GalleryMetadata | undefined {
  if (!galleryIdPattern.test(requestedId) || !record(value)) return undefined;
  const data = record(value['result']) ? value['result'] : value;
  if (!record(data) || String(data['id']) !== requestedId) return undefined;

  const titles = record(data['title']) ? data['title'] : {};
  const rawTitle = text(titles['pretty']) || text(titles['english']) || text(titles['japanese']) || text(data['english_title']);
  if (!rawTitle) return undefined;
  const cleaned = cleanTitleText(rawTitle);
  const tags = Array.isArray(data['tags']) ? data['tags'].filter(record) : [];
  const tagNames = (kind: string) =>
    tags.filter(tag => tag['type'] === kind).map(tag => text(tag['name'], 70)).filter(Boolean);
  const artists = tagNames('artist');
  const seen = new Set<string>();
  const savedTags = tagNames('tag').filter(tag => {
    const normalized = tag.toLowerCase();
    if (seen.has(normalized)) return false;
    seen.add(normalized);
    return true;
  }).slice(0, 80);
  const language = tagNames('language').find(tag => languageCode(tag));
  const cover = coverUrl(data['cover'] ?? (record(data['images']) ? data['images']['cover'] : undefined),
    data['media_id'],
    record(data['images']) ? data['images']['cover'] : undefined);
  return {
    id: requestedId,
    url: `https://nhentai.net/g/${requestedId}/`,
    chapterUrl: firstGalleryPage(requestedId)!,
    name: cleaned.name || rawTitle,
    ...(artists.length || cleaned.author ? { author: artists.join(', ') || cleaned.author } : {}),
    tags: savedTags,
    ...(cover ? { coverUrl: cover } : {}),
    ...(language && languageCode(language) ? { lang: languageCode(language) } : {}),
  };
}

/** Only add missing metadata: never discard edits already made in the form. */
export function applyGalleryMetadata(base: Title, details: GalleryMetadata, knownTags: readonly string[] = []): Title {
  if (nhentaiGalleryId(base.url || '') !== details.id) return base;
  const existingTags = [...base.tags];
  const keys = new Set(existingTags.map(tag => tag.toLowerCase().replace(/[\s_-]+/g, '')));
  for (const tag of details.tags) {
    const key = tag.toLowerCase().replace(/[\s_-]+/g, '');
    if (!key || keys.has(key)) continue;
    keys.add(key);
    existingTags.push(knownTags.find(name => name.toLowerCase().replace(/[\s_-]+/g, '') === key) ?? tag);
  }
  const hasLink = (base.chapterLinks ?? []).some(chapter => chapter.url === details.chapterUrl);
  return {
    ...base,
    name: base.name.trim() || details.name,
    author: base.author || details.author,
    tags: existingTags,
    coverUrl: base.coverRef || base.coverUrl ? base.coverUrl : details.coverUrl,
    lang: base.lang || details.lang,
    chapterLinks: hasLink
      ? base.chapterLinks
      : [...(base.chapterLinks ?? []), { id: crypto.randomUUID(), chap: 1, url: details.chapterUrl, read: true }],
  };
}
