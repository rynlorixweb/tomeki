import { createFileRoute } from "@tanstack/react-router";
import { mangaDexFeed } from "@/lib/releases/mangadex";

export const Route = createFileRoute("/api/manga-feed")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const args = new URL(request.url).searchParams;
        let url: URL;
        try {
          url = mangaDexFeed(
            args.get("id") ?? "",
            args.get("language") ?? "en",
            Number(args.get("offset") ?? "0"),
          );
        } catch {
          return new Response("Invalid feed", { status: 400 });
        }
        try {
          const upstream = await fetch(url, {
            signal: AbortSignal.timeout(10000),
            redirect: "error",
            headers: {
              Accept: "application/json",
              "User-Agent": "Tomeki/1.0 (https://github.com/rynlorixweb/tomeki)",
            },
          });
          if (!upstream.ok) return new Response("Source unavailable", { status: 503 });
          return Response.json(await upstream.json(), {
            headers: { "Cache-Control": "public, max-age=60" },
          });
        } catch {
          return new Response("Source unavailable", { status: 503 });
        }
      },
    },
  },
});
