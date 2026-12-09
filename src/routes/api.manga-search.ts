import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/manga-search")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const input = new URL(request.url).searchParams;
        const title = input.get("title")?.trim() ?? "";
        const offset = Number(input.get("offset") ?? 0);
        if (
          !title ||
          title.length > 150 ||
          !Number.isSafeInteger(offset) ||
          offset < 0 ||
          offset > 9900
        )
          return new Response("Invalid search", { status: 400 });
        const upstream = new URL("https://api.mangadex.org/manga");
        upstream.search = new URLSearchParams({
          title,
          offset: String(offset),
          limit: "20",
        }).toString();
        upstream.searchParams.append("includes[]", "cover_art");
        upstream.searchParams.append("includes[]", "author");
        try {
          const response = await fetch(upstream, {
            signal: AbortSignal.timeout(10000),
            redirect: "error",
            headers: {
              Accept: "application/json",
              "User-Agent": "Tomeki/1.0 (https://github.com/rynlorixweb/tomeki)",
            },
          });
          if (response.ok)
            return Response.json(await response.json(), {
              headers: { "Cache-Control": "public, max-age=60" },
            });
        } catch {
          // The discovery dialog offers retry and manual entry.
        }
        return new Response("Source unavailable", { status: 503 });
      },
    },
  },
});
