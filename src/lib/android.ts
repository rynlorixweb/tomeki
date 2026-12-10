import { App } from "@capacitor/app";
import { Capacitor, registerPlugin } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { toast } from "sonner";

const nativeFiles = registerPlugin<{
  saveBackup(options: {
    path: string;
    name: string;
    mimeType: string;
  }): Promise<{ saved: boolean }>;
  browse(options: {url:string}):Promise<{url?:string;title?:string}>;
  openExternal(options: { url: string }): Promise<void>;
}>("TomekiAndroid");

export function isAndroidApp() {
  return Capacitor.getPlatform() === "android";
}

export function browseSource(url: string) {
  if (!/^https?:\/\//i.test(url)) return;
  if (isAndroidApp()) void nativeFiles.browse({url}).then(page => {
    if(page?.url) window.dispatchEvent(new CustomEvent("tomeki:add-page", {detail:page}));
  }).catch(() => openExternal(url));
  else window.dispatchEvent(new CustomEvent("tomeki:browse", {detail:url}));
}

export function openExternal(url: string) {
  if (!isAndroidApp()) {
    window.open(url, "_blank", "noopener,noreferrer");
    return;
  }
  void nativeFiles.openExternal({ url }).catch(() => toast.error("Could not open the link."));
}

export function installAndroidNavigation(back: () => void, openTitle?: (id:string)=>void) {
  function handleUrl(url?:string) {
    if(!url || !openTitle)return;
    try {const parsed=new URL(url);if(parsed.protocol==='tomeki:' && parsed.host==='title' && parsed.pathname.length>1)openTitle(decodeURIComponent(parsed.pathname.slice(1)));}catch { /* Ignore other intents. */ }
  }
  const links=App.addListener('appUrlOpen',e=>handleUrl(e.url));
  void App.getLaunchUrl().then(result=>handleUrl(result?.url)).catch(()=>{});
  const listener = App.addListener("backButton", () => {
    if (
      document.querySelector(
        ':is([role="dialog"], [role="alertdialog"], [role="menu"])[data-state="open"]',
      )
    ) {
      (document.activeElement ?? document.body).dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
      );
      return;
    }
    back();
  });

  function followExternalLink(event: MouseEvent) {
    if (event.defaultPrevented || !(event.target instanceof Element)) return;
    const link = event.target.closest<HTMLAnchorElement>("a[href]");
    if (!link || !/^https?:$/.test(link.protocol) || link.origin === location.origin) return;
    event.preventDefault();
    browseSource(link.href);
  }

  window.addEventListener("click", followExternalLink);
  return () => {
    window.removeEventListener("click", followExternalLink);
    void links.then(handle=>handle.remove());
    void listener.then((handle) => handle.remove());
  };
}

export async function saveAndroidBackup(blob: Blob, name: string) {
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",", 2)[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  const path = `tomeki-backup-${crypto.randomUUID()}`;
  try {
    await Filesystem.writeFile({ path, directory: Directory.Cache, data });
    return (await nativeFiles.saveBackup({ path, name, mimeType: blob.type })).saved;
  } finally {
    await Filesystem.deleteFile({ path, directory: Directory.Cache }).catch(() => {});
  }
}

export function minimizeAndroidApp() {
  void App.minimizeApp();
}
