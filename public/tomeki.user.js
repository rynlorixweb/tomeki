// ==UserScript==
// @name         Add to Tomeki
// @namespace    https://tomeki.lovable.app/
// @version      1.3.0
// @description  One tap on a manga page sends its title, cover and link to your Tomeki library.
// @icon         https://tomeki.lovable.app/favicon.png
// @match        https://nhentai.net/*
// @match        https://mangafire.to/*
// @match        https://asurascans.com/*
// @match        https://asuracomic.net/*
// @match        https://hivetoons.org/*
// @match        https://en-thunderscans.com/*
// @match        https://drakecomic.net/*
// @match        https://*.toongod.org/*
// @match        https://toongod.org/*
// @match        https://toonily.com/*
// @match        https://roliascan.com/*
// @match        https://stonescape.xyz/*
// @match        https://www.webtoons.com/*
// @match        https://mangadex.org/*
// @grant        GM_xmlhttpRequest
// @grant        GM_registerMenuCommand
// @connect      *
// @run-at       document-idle
// @noframes
// @homepageURL  https://tomeki.lovable.app/
// @updateURL    https://tomeki.lovable.app/tomeki.user.js
// @downloadURL  https://tomeki.lovable.app/tomeki.user.js
// ==/UserScript==

/*
 * What this does: when you tap "Add to Tomeki" on a manga page it reads the title, cover and
 * link that are already on the page you are looking at, opens Tomeki's Add form, and hands
 * them over. Nothing is sent anywhere except to your own Tomeki tab, and nothing is saved
 * until you press Save in Tomeki.
 *
 * Using another site? Add a line like  // @match  https://example.com/*  to the list above.
 * Using your own Tomeki address? Change TOMEKI below.
 */
(function () {
  'use strict';

  const TOMEKI = 'https://tomeki.lovable.app';
  const MARK = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACMAAAAsCAYAAADvjwGMAAADBUlEQVR42u2YPYhcVRTHf//77nwlZqONrZ3FWghiY6Ex2IlsbGYLhbhbWNjZK768QkmrhWghuFoIM0jCLiuChUYsRIhBSQSxCMEmIIiumZnNe+/eY7EzcTY7+6UzG5B3qgf3nsfvnv8553IuTLB2x5I0NccRmyaBdBcVAJ7/xB6WeCwGHiLSwnbu/y9mkdg4gdvs8c3aWX3hxxdTM5dJ4bkVO+U9rxE4nbTwvj4JewowJTROQt7jPPAPTLtjSSaFhRV7wzfJ5KAcQH6LILAZ6VIivMQVAD8uzcKHljZPcm5zg4CBhJNIZpQihkiKAWWIfAugMZCnase4VN6mJJKgWQizDaWsHcfnPdZWX9JCu2OJm782lMDx5jCpNGsQY+u4Iac043Uw3ammhQ9s3jW4anFyhU2RwoAgh68dh9t/8srqst4bqeMBVOMJ3yIUPUoMv8+pdJA8Mtue+AbOJTjfwoeczXyDV1eX9f54K/HDjY825vAEvPzuFAhiuVVle8bPoHaMxCVb3wZYgFjwR5mzXhScX1/S1XGQOzBELuQbXM/7RBxulzKUIhEx7+q8HAqi2LnXDEtqqOjxrsQvcjgct1zCDV/jh+6ibt7dXHftwPvZmY/tSd/k66JPmCSXQfRNXOzz+MUlXZ7U4eevYVmmePeaB0hTc189zZ53UWtAMmgR+JX7922BBlE8cOpL8yO/B3/Dum1iV9ujsQMmyxTJiHv9v90x+/xZhTMrFg5YOeHSaZUjv4O4HPnNXMFUMBVMBVPBVDAVTAVTwVQw/zcYGbIAOPqH9fXTnqaVoFjQLyM3ALrtvaeOmUXGjJjUMYPvPlvWzTQ1h2T3BEYiKkEY7wD89MjhJlY/xajkjTnqmxusry3pwuh98EgT2IwIFI0T1IsePzZbnCU1l507gmqSYRiloMQw38DV76NWDFgvezzTXdTvAEwY7Kcukzka9Tm8EnzIIUa+twFvX3xRHwGQmvs3IIeCGb39yfi5+Iu3QsF1Jy5/+oKuDPXSMIsj99LaHZvK8+zf5C5Y1WfVeBwAAAAASUVORK5CYII=';
  const COVER_HEIGHT = 420;
  const COVER_TIMEOUT = 8000;

  const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const abs = (u) => { try { return u ? new URL(u, location.href).href : ''; } catch (e) { return ''; } };
  const meta = (doc, sel) => clean(doc.querySelector(sel) && doc.querySelector(sel).getAttribute('content'));

  // ---- reading the page --------------------------------------------------------------------

  function genericTitle(doc) {
    const raw = meta(doc, 'meta[property="og:title"]') || clean(doc.querySelector('h1') && doc.querySelector('h1').textContent) || clean(doc.title);
    const brand = location.hostname.replace(/^www\./, '').split('.').slice(0, -1).join('').replace(/[^a-z0-9]/gi, '').toLowerCase();
    const parts = raw.split(/\s+[-–—|·»•]\s+/).map(clean).filter(Boolean);
    const pick = parts.find((p) => !brand || !p.toLowerCase().replace(/[^a-z0-9]/g, '').includes(brand)) || parts[0] || '';
    return pick
      .replace(/^(?:read|watch)\s+/i, '')
      .replace(/\s*(?:chapter|chap\.?|ch\.?|episode|ep\.?)\s*\d+(?:\.\d+)?.*$/i, '')
      .replace(/\s+(?:online|raw)$/i, '')
      .trim();
  }

  function genericCover(doc) {
    return abs(meta(doc, 'meta[property="og:image"]') || meta(doc, 'meta[name="twitter:image"]'));
  }

  // On the nhentai page itself, same-origin API calls use the user's normal browser session.
  // Unlike a request from Tomeki's cloud server, these do not require cross-site access.
  async function galleryPage() {
    const m = location.pathname.match(/^\/g\/(\d+)(?:\/\d+)?\/?$/);
    if (!m) return null;
    const id = m[1];
    const galleryUrl = location.origin + '/g/' + id + '/';
    try {
      const response = await fetch('/api/v2/galleries/' + id, {
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(7000),
      });
      if (response.ok) {
        const json = await response.json();
        const info = json && (json.result || json);
        if (info && String(info.id) === id && info.title) {
          const name = clean(info.title.pretty || info.title.english || info.title.japanese);
          const tags = Array.isArray(info.tags) ? info.tags : [];
          const artists = tags.filter(t => t.type === 'artist' && typeof t.name === 'string')
            .map(t => clean(t.name)).filter(Boolean);
          const keywords = tags.filter(t => t.type === 'tag' && typeof t.name === 'string')
            .map(t => clean(t.name)).filter(Boolean).slice(0, 80);
          const path = info.cover && info.cover.path;
          const mediaId = String(info.media_id || '');
          const ext = info.images && info.images.cover && info.images.cover.t === 'p' ? 'png'
            : info.images && info.images.cover && info.images.cover.t === 'w' ? 'webp' : 'jpg';
          let cover = '';
          if (typeof path === 'string' && path.startsWith('/galleries/')) {
            cover = 'https://t.nhentai.net' + path;
          } else if (/^\d+$/.test(mediaId)) {
            cover = 'https://t.nhentai.net/galleries/' + mediaId + '/cover.' + ext;
          }
          if (name) return { name, author: artists.join(', '), cover, tags: keywords, url: galleryUrl, mature: true };
        }
      }
    } catch (e) { /* Gallery requests can be blocked; try the page's visible metadata. */ }
    let doc = document;
    if (!doc.querySelector('#info h1.title, h1.title')) {
      // On a reader page the title is not shown, so read the gallery page of the same site.
      try {
        const res = await fetch('/g/' + m[1] + '/', { credentials: 'same-origin' });
        doc = new DOMParser().parseFromString(await res.text(), 'text/html');
      } catch (e) { /* fall back to meta tags below */ }
    }
    const h1 = doc.querySelector('#info h1.title, h1.title');
    const pretty = clean(h1 && h1.querySelector('.pretty') && h1.querySelector('.pretty').textContent) || clean(h1 && h1.textContent);
    const img = doc.querySelector('#cover img');
    const cover = abs((img && (img.getAttribute('data-src') || img.getAttribute('src'))) || '') || genericCover(doc);
    const group = Array.from(doc.querySelectorAll('#tags .tag-container')).find((c) => /^\s*Artists?\s*:/i.test(c.textContent));
    const artist = clean(group && group.querySelector('.tag .name') && group.querySelector('.tag .name').textContent).replace(/(^|\s)(\S)/g, (m0, sp, ch) => sp + ch.toUpperCase());
    const tagGroup = Array.from(doc.querySelectorAll('#tags .tag-container')).find((c) => /^\s*Tags?\s*:/i.test(c.textContent));
    const tags = tagGroup ? Array.from(tagGroup.querySelectorAll('.tag .name')).map(el => clean(el.textContent)).filter(Boolean).slice(0, 80) : [];
    return {
      name: pretty || genericTitle(doc),
      author: artist || '',
      cover: /^data:/.test(cover) ? '' : cover,
      url: galleryUrl,
      mature: true,
      tags,
    };
  }

  async function collect() {
    const gallery = await galleryPage();
    if (gallery) return gallery;
    return { name: genericTitle(document), author: '', cover: genericCover(document), url: location.href, mature: false };
  }

  // ---- cover: download it here (your browser may, Tomeki's page may not), then shrink ---------

  function download(url) {
    return new Promise((resolve) => {
      if (!url) return resolve(null);
      const done = (blob) => resolve(blob && blob.size ? blob : null);
      if (typeof GM_xmlhttpRequest === 'function') {
        GM_xmlhttpRequest({
          method: 'GET', url, responseType: 'blob', timeout: COVER_TIMEOUT, headers: { Referer: location.href },
          onload: (r) => done(r.response), onerror: () => done(null), ontimeout: () => done(null),
        });
      } else {
        fetch(url).then((r) => r.blob()).then(done, () => done(null));
      }
    });
  }

  async function shrink(blob) {
    try {
      const bmp = await createImageBitmap(blob);
      const scale = Math.min(1, COVER_HEIGHT / bmp.height);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bmp.width * scale));
      canvas.height = Math.max(1, Math.round(bmp.height * scale));
      canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
      let out = canvas.toDataURL('image/webp', 0.82);
      if (!/^data:image\/webp/.test(out)) out = canvas.toDataURL('image/jpeg', 0.82);
      return out;
    } catch (e) { return ''; }
  }

  // ---- hand-over to Tomeki -------------------------------------------------------------------

  let busy = false;
  async function addToTomeki(say) {
    if (busy) return;
    busy = true;
    say('Opening Tomeki…');
    try {
      // Open synchronously during the button tap. Waiting for fetch() first is popup-blocked.
      const win = window.open(TOMEKI + '/add?url=' + encodeURIComponent(location.href), '_blank');
      if (!win) { say('Allow pop-ups for this site, then tap again.', true); return; }

      const payload = (async () => {
        const info = await collect();
        const blob = await download(info.cover);
        const cover = blob ? await shrink(blob) : '';
        return { type: 'tomeki:add', v: 1, name: info.name, author: info.author, url: info.url, cover, mature: info.mature, tags: info.tags };
      })();
      let sent = false;
      const onMessage = (e) => {
        if (e.origin !== TOMEKI || e.source !== win || !e.data || e.data.type !== 'tomeki:ready' || sent) return;
        sent = true;
        payload.then((p) => { win.postMessage(p, TOMEKI); say(p.cover ? 'Sent to Tomeki with its cover.' : 'Sent to Tomeki (no cover found).'); });
      };
      window.addEventListener('message', onMessage);
      setTimeout(() => window.removeEventListener('message', onMessage), 60000);
      say('Waiting for Tomeki…');
    } catch (e) {
      say('Could not read this page.', true);
    } finally {
      setTimeout(() => { busy = false; }, 1500);
    }
  }

  // ---- the floating button (in a shadow root so the site's styles cannot touch it) -----------

  function mount() {
    if (document.getElementById('tomeki-add-host')) return;
    const host = document.createElement('div');
    host.id = 'tomeki-add-host';
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML =
      '<style>' +
      ':host{all:initial}' +
      '.wrap{position:fixed;right:14px;bottom:96px;z-index:2147483647;display:flex;flex-direction:column;align-items:flex-end;gap:8px;font:13px system-ui,sans-serif}' +
      'button{all:unset;box-sizing:border-box;max-width:calc(100vw - 28px);min-height:44px;padding:0 12px;border-radius:24px;color:#f7faff;background:#080e18;border:1.5px solid #4fa2ff;display:flex;gap:8px;align-items:center;cursor:pointer;box-shadow:0 3px 14px rgba(0,0,0,.45);opacity:.88}' +
      'button:hover,button:focus-visible{opacity:1;outline:2px solid #fff}' +
      'img{height:24px;width:auto;display:block}' +
      '.tip{background:#080e18;color:#dbeafe;border:1px solid #4fa2ff;border-radius:8px;padding:6px 10px;max-width:220px;display:none}' +
      '.tip.on{display:block}.tip.err{border-color:#ff6b6b;color:#ffd6d6}' +
      '</style>' +
      '<div class="wrap"><div class="tip" role="status"></div><button type="button" title="Add this page to Tomeki"><img alt="" src="' + MARK + '"><span>Add to library</span></button></div>';
    const tip = root.querySelector('.tip');
    let timer = 0;
    const say = (text, isError) => {
      tip.textContent = text;
      tip.className = 'tip on' + (isError ? ' err' : '');
      clearTimeout(timer);
      timer = setTimeout(() => { tip.className = 'tip'; }, isError ? 6000 : 3500);
    };
    root.querySelector('button').addEventListener('click', () => addToTomeki(say));
    document.documentElement.appendChild(host);
    if (typeof GM_registerMenuCommand === 'function') GM_registerMenuCommand('Add this page to Tomeki', () => addToTomeki(say));
  }

  mount();
})();
