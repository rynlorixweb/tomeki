import { useEffect, useState } from 'react';

export type InstallState = 'installed' | 'available' | 'ios' | 'manual';
export type OfflineState = 'unsupported' | 'preparing' | 'ready' | 'off';

interface InstallPromptEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

let deferred: InstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(l => l());

// The browser fires this once, early, so it is caught as soon as this file loads.
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e as InstallPromptEvent; emit(); });
  window.addEventListener('appinstalled', () => { installed = true; deferred = null; emit(); });
}

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}
function isIos(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function installState(): InstallState {
  if (installed || isStandalone()) return 'installed';
  if (deferred) return 'available';
  return isIos() ? 'ios' : 'manual';
}

export function useInstall() {
  const [state, setState] = useState<InstallState>('manual');
  useEffect(() => {
    const update = () => setState(installState());
    update(); listeners.add(update);
    return () => { listeners.delete(update); };
  }, []);
  async function install() {
    if (!deferred) return;
    const event = deferred;
    await event.prompt();
    const choice = await event.userChoice;
    if (choice.outcome === 'accepted') installed = true;
    deferred = null; emit();
  }
  return { state, install };
}

const OFF_KEY = 'tomeki-offline-off';
const offlineWanted = () => { try { return localStorage.getItem(OFF_KEY) !== '1'; } catch { return true; } };

/** Registers the offline worker on the published site only (never in the editor preview or dev server). */
export function registerServiceWorker() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  if (!import.meta.env.PROD || !offlineWanted()) return;
  const start = () => navigator.serviceWorker.register('/sw.js').then(reg => {
    const warm = () => (reg.active ?? reg.installing ?? reg.waiting)?.postMessage({ type: 'tomeki:warm' });
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (conn?.saveData) return;
    navigator.serviceWorker.ready.then(() => { (window.requestIdleCallback ?? ((fn: () => void) => setTimeout(fn, 1500)))(warm); });
  }).catch(() => undefined);
  if (document.readyState === 'complete') start(); else window.addEventListener('load', start, { once: true });
}

export async function turnOffOffline(): Promise<void> {
  try { localStorage.setItem(OFF_KEY, '1'); } catch { /* ignore */ }
  if (!('serviceWorker' in navigator)) return;
  const regs = await navigator.serviceWorker.getRegistrations();
  await Promise.all(regs.map(r => r.unregister()));
  const names = await caches.keys();
  await Promise.all(names.filter(n => n.startsWith('tomeki-')).map(n => caches.delete(n)));
}
export function turnOnOffline() {
  try { localStorage.removeItem(OFF_KEY); } catch { /* ignore */ }
  registerServiceWorker();
}

export function useOffline(): { state: OfflineState; pages: number } {
  const [state, setState] = useState<OfflineState>('unsupported');
  const [pages, setPages] = useState(0);
  useEffect(() => {
    if (!('serviceWorker' in navigator) || !import.meta.env.PROD) { setState('unsupported'); return; }
    if (!offlineWanted()) { setState('off'); return; }
    setState('preparing');
    const onMessage = (e: MessageEvent) => {
      const d = e.data as { type?: string; pages?: number } | undefined;
      if ((d?.type === 'tomeki:warmed' || d?.type === 'tomeki:status') && typeof d.pages === 'number') { setPages(d.pages); setState(d.pages > 0 ? 'ready' : 'preparing'); }
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    navigator.serviceWorker.ready.then(reg => reg.active?.postMessage({ type: 'tomeki:status' })).catch(() => undefined);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, []);
  return { state, pages };
}
