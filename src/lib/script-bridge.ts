import { safeUrl } from './library-types';

/** Messages between the Tomeki userscript (on a manga page) and the Add form (in the tab it opens). */
export const SCRIPT_MESSAGE = 'tomeki:add';
export const READY_MESSAGE = 'tomeki:ready';

export interface ScriptPayload { name?: string; author?: string; url?: string; cover?: string; mature?: boolean; tags?: string[] }

const COVER = /^data:image\/(?:webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/;
const MAX_COVER_CHARS = 900_000;

/**
 * Any page that holds a reference to this tab could send a message, so everything is checked
 * and trimmed. It only pre-fills the form: nothing is saved until the person taps Save.
 */
export function parseScriptMessage(data: unknown): ScriptPayload | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  if (d['type'] !== SCRIPT_MESSAGE || d['v'] !== 1) return null;
  const text = (key: string, max: number) => {
    const v = d[key];
    return typeof v === 'string' && v.trim() ? v.replace(/\s+/g, ' ').trim().slice(0, max) : undefined;
  };
  const out: ScriptPayload = {};
  const name = text('name', 200); if (name) out.name = name;
  const author = text('author', 120); if (author) out.author = author;
  const url = safeUrl(text('url', 2000)); if (url) out.url = url;
  const cover = d['cover']; if (typeof cover === 'string' && cover.length <= MAX_COVER_CHARS && COVER.test(cover)) out.cover = cover;
  if (d['mature'] === true) out.mature = true;
  if (Array.isArray(d['tags'])) {
    const tags = d['tags'].filter((value): value is string => typeof value === 'string').map(value => value.trim().slice(0,70)).filter(Boolean).slice(0,80);
    if (tags.length) out.tags = [...new Set(tags)];
  }
  return Object.keys(out).length ? out : null;
}
