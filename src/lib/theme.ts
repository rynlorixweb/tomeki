export type Theme = 'dark' | 'light';
const KEY = 'tomeki-theme';

/** Runs in <head> before first paint so a saved light theme never flashes dark. */
export const themeScript = `try{var t=localStorage.getItem('${KEY}');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}`;

export function getTheme(): Theme {
  if (typeof document === 'undefined') return 'dark';
  return document.documentElement.dataset['theme'] === 'light' ? 'light' : 'dark';
}

export function applyTheme(theme: Theme) {
  document.documentElement.dataset['theme'] = theme;
  try { localStorage.setItem(KEY, theme); } catch { /* storage can be unavailable; the choice then lasts for this visit only */ }
}
