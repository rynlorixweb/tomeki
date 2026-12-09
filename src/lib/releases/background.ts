import { refreshTracked } from "./store";
import { fetchItems } from "./adapters";
declare const TomekiJob: {
  read(url: string): string | null;
  chapters(json: string): string | null;
  notifyRelease(id: string, label: string, count: number): void;
  done(retry: boolean): void;
};
async function run() {
  const result = await refreshTracked((sub) =>
    fetchItems(sub, {
      text: async (url) => {
        const data = TomekiJob.read(url);
        if (data === null) throw new Error("Network error");
        return data;
      },
      chapters: async (manga) => {
        const data = TomekiJob.chapters(JSON.stringify(manga));
        if (data === null) throw new Error("Source failed");
        return JSON.parse(data);
      },
    }),
  );
  for (const id of new Set(result.found.map((i) => i.titleId))) {
    const rows = result.found.filter((i) => i.titleId === id);
    TomekiJob.notifyRelease(id, rows[0]!.label, rows.length);
  }
  return result.failed > 0;
}
void run().then(
  (retry) => TomekiJob.done(retry),
  () => TomekiJob.done(true),
);
