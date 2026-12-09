import { registerPlugin } from "@capacitor/core";
import { isAndroidApp } from "../android";
import { catalog } from "../native-catalog";
import { fetchItems, type Transport } from "./adapters";
import { refreshTracked } from "./store";

export const nativeUpdates = registerPlugin<{
  text(options: { url: string }): Promise<{ text: string }>;
  enable(options: { enabled: boolean }): Promise<{ enabled: boolean }>;
  enabled(): Promise<{ enabled: boolean }>;
  notify(options: { titleId: string; label: string; count: number }): Promise<void>;
}>("TomekiUpdates");
const transport: Transport = {
  async text(url) {
    if (isAndroidApp()) return (await nativeUpdates.text({ url })).text;
    const target = new URL(url);
    if (
      target.origin === "https://api.mangadex.org" &&
      /^\/manga\/[a-f0-9-]+\/feed$/i.test(target.pathname)
    ) {
      const params = new URLSearchParams({
        id: target.pathname.split("/")[2]!,
        language: target.searchParams.get("translatedLanguage[]") ?? "en",
        offset: target.searchParams.get("offset") ?? "0",
      });
      url = "/api/manga-feed?" + params;
    }
    const res = await fetch(url, {
      signal: AbortSignal.timeout(20000),
      credentials: "omit",
      cache: "no-store",
      referrerPolicy: "no-referrer",
    });
    if (!res.ok) throw new Error("Source unavailable");
    return res.text();
  },
  async chapters(manga) {
    if (!isAndroidApp()) throw new Error("Kotatsu requires Android");
    return (await catalog.chapters({ source: manga.source, manga })).items;
  },
};
export async function notificationsEnabled() {
  if (isAndroidApp()) return (await nativeUpdates.enabled()).enabled;
  return (
    localStorage.getItem("tomeki-release-notifications") === "on" &&
    "Notification" in window &&
    Notification.permission === "granted"
  );
}
export async function enableNotifications(enabled: boolean) {
  if (isAndroidApp()) return (await nativeUpdates.enable({ enabled })).enabled;
  if (
    enabled &&
    (!("Notification" in window) || (await Notification.requestPermission()) !== "granted")
  )
    return false;
  localStorage.setItem("tomeki-release-notifications", enabled ? "on" : "off");
  return enabled;
}
export async function refreshReleases(manual = false) {
  if (!navigator.onLine) throw new Error("Offline. Reconnect to check for updates.");
  const result = await refreshTracked((sub) => fetchItems(sub, transport), manual);
  if (result.found.length && (await notificationsEnabled())) {
    for (const id of new Set(result.found.map((r) => r.titleId))) {
      const items = result.found.filter((r) => r.titleId === id);
      const label = items[0]!.label;
      if (isAndroidApp()) await nativeUpdates.notify({ titleId: id, label, count: items.length });
      else {
        const url = "/title/" + encodeURIComponent(id);
        const reg = await navigator.serviceWorker?.getRegistration();
        const options = {
          body: items.length === 1 ? label : `${items.length} new releases · ${label}`,
          tag: "tomeki:" + id,
          data: { url },
        };
        if (reg) await reg.showNotification("Tomeki", options);
        else {
          const n = new Notification("Tomeki", options);
          n.onclick = () => {
            window.focus();
            window.location.assign(url);
            n.close();
          };
        }
      }
    }
  }
  return result;
}
