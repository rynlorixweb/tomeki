export type Theme = 'dark' | 'light' | 'amoled';
const KEY = 'tomeki-theme';

/** Runs in <head> before first paint so a saved light theme never flashes dark. */
export const themeScript = `try{var t=localStorage.getItem('${KEY}');if(t==='light'||t==='dark'||t==='amoled')document.documentElement.dataset.theme=t}catch(e){}`;

export function getTheme(): Theme {
  if (typeof document === 'undefined') return 'dark';
  const value = document.documentElement.dataset['theme'];
  return value === 'light' || value === 'amoled' ? value : 'dark';
}

export function applyTheme(theme: Theme) {
  document.documentElement.dataset['theme'] = theme;
  try { localStorage.setItem(KEY, theme); } catch { /* storage can be unavailable; the choice then lasts for this visit only */ }
}
