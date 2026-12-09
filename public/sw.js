/*
 * Tomeki service worker. It keeps the app usable without a connection.
 * Your library is stored in the browser's own database, so only the app's files are cached here.
 * To switch it off: Settings > Install & offline > Turn off offline use, or clear this site's data.
 */
const VERSION = 'v1';
const STATIC = `tomeki-static-${VERSION}`;
const PAGES = `tomeki-pages-${VERSION}`;
const PRECACHE = ['/offline.html', '/favicon.png', '/icon-192.png', '/icon-512.png', '/tomeki-mark.png', '/manifest.webmanifest'];
const WARM_PATHS = ['/', '/reading', '/plan-to-read', '/completed', '/on-hold', '/dropped', '/add', '/statistics', '/settings', '/sources', '/updates'];
// These pages are never shown offline; they are fetched only to learn which code files the title pages use.
const WARM_CODE_ONLY = ['/title/warm', '/title/warm/edit'];
const MAX_STATIC = 300;
const MAX_PAGES = 40;
const SLOW_NETWORK_MS = 4000;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC)
      .then((cache) => Promise.all(PRECACHE.map((url) => cache.add(url).catch(() => undefined))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((n) => n.startsWith('tomeki-') && n !== STATIC && n !== PAGES).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

const pageKey = (url) => new Request(url.origin + url.pathname);

async function trim(name, max) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

async function storePage(key, response) {
  const cache = await caches.open(PAGES);
  await cache.put(key, response);
  await trim(PAGES, MAX_PAGES);
}

// Pages: always try the network first so a new publish shows up right away.
// If the network fails, or is very slow and a saved copy exists, show the saved copy.
async function pageResponse(event, request) {
  const url = new URL(request.url);
  const key = pageKey(url);
  const network = fetch(request).then((response) => {
    if (response.ok && !response.redirected && response.type === 'basic') event.waitUntil(storePage(key, response.clone()));
    return response;
  });
  event.waitUntil(network.catch(() => undefined));
  const slow = new Promise((resolve) => setTimeout(() => resolve(caches.match(key, { cacheName: PAGES })), SLOW_NETWORK_MS));
  try {
    return (await Promise.race([network, slow])) || (await network);
  } catch (error) {
    return (await caches.match(key, { cacheName: PAGES })) || (await caches.match('/offline.html', { cacheName: STATIC })) || Response.error();
  }
}

// Built files have a fingerprint in their name, so a saved copy never goes stale.
async function cacheFirst(request) {
  const cached = await caches.match(request, { cacheName: STATIC });
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) {
    const cache = await caches.open(STATIC);
    await cache.put(request, response.clone());
    await trim(STATIC, MAX_STATIC);
  }
  return response;
}

// Icons and the like: show the saved copy now, refresh it in the background.
async function staleWhileRevalidate(event, request) {
  const cache = await caches.open(STATIC);
  const cached = await cache.match(request);
  const refresh = fetch(request).then((response) => { if (response.ok) cache.put(request, response.clone()); return response; });
  event.waitUntil(refresh.catch(() => undefined));
  return cached || refresh;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/_serverFn') || url.pathname.startsWith('/api/')) return;
  const lastSegment = url.pathname.split('/').pop() || '';
  if (request.mode === 'navigate') {
    // Leave file downloads alone (for example the userscript install link).
    if (lastSegment.includes('.')) return;
    event.respondWith(pageResponse(event, request));
    return;
  }
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/__l5e/')) {
    event.respondWith(cacheFirst(request));
    return;
  }
  if (/\.(?:png|jpe?g|webp|svg|ico|woff2?|webmanifest)$/.test(url.pathname)) event.respondWith(staleWhileRevalidate(event, request));
});

// After the first visit the app asks us to save its main pages and the files they use,
// so the whole app works offline, not only the pages that were opened.
async function warm() {
  const assets = new Set();
  let pages = 0;
  for (const path of WARM_PATHS) {
    try {
      const response = await fetch(path, { credentials: 'same-origin' });
      if (!response.ok || response.redirected) continue;
      const copy = response.clone();
      const html = await response.text();
      await storePage(pageKey(new URL(path, self.location.origin)), copy);
      pages++;
      for (const match of html.matchAll(/(?:href|src)="(\/assets\/[^"#?]+)"/g)) assets.add(match[1]);
    } catch (error) { /* offline or blocked: skip this page */ }
  }
  for (const path of WARM_CODE_ONLY) {
    try {
      const response = await fetch(path, { credentials: 'same-origin' });
      if (!response.ok) continue;
      const html = await response.text();
      for (const match of html.matchAll(/(?:href|src)="(\/assets\/[^"#?]+)"/g)) assets.add(match[1]);
    } catch (error) { /* ignore */ }
  }
  const cache = await caches.open(STATIC);
  // Fonts are named inside the stylesheet, so read it for the Latin ones.
  for (const asset of [...assets]) {
    if (!asset.endsWith('.css')) continue;
    try {
      const css = await (await fetch(asset)).text();
      for (const match of css.matchAll(/url\((\/assets\/[^)"']*-latin-\d+-normal-[^)"']*\.woff2)\)/g)) assets.add(match[1]);
    } catch (error) { /* ignore */ }
  }
  for (const asset of assets) {
    try {
      if (await cache.match(asset)) continue;
      const response = await fetch(asset);
      if (response.ok) await cache.put(asset, response);
    } catch (error) { /* ignore */ }
  }
  await trim(STATIC, MAX_STATIC);
  return pages;
}

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;
  if (data.type === 'tomeki:warm') {
    event.waitUntil(warm().then(async (pages) => {
      const clients = await self.clients.matchAll({ includeUncontrolled: true });
      for (const client of clients) client.postMessage({ type: 'tomeki:warmed', pages });
    }));
  }
  if (data.type === 'tomeki:status') {
    event.waitUntil(caches.open(PAGES).then((c) => c.keys()).then(async (keys) => {
      const clients = await self.clients.matchAll({ includeUncontrolled: true });
      for (const client of clients) client.postMessage({ type: 'tomeki:status', pages: keys.length });
    }));
  }
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const path=event.notification.data?.url;
  if(typeof path==='string' && /^\/title\/[^/]+$/.test(path))
    event.waitUntil(self.clients.openWindow(new URL(path,self.location.origin).href));
});
