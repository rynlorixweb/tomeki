import { createFileRoute } from '@tanstack/react-router';
import { parseGalleryMetadata } from '@/lib/nhentai-metadata';

export const Route = createFileRoute('/api/gallery-meta')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const id = new URL(request.url).searchParams.get('id') ?? '';
        if (!/^[1-9]\d{0,9}$/.test(id)) return Response.json({ error: 'Invalid gallery ID.' }, { status: 400 });
        try {
          // Fixed host and numeric ID: no arbitrary URL proxying or credentials.
          const response = await fetch(`https://nhentai.net/api/v2/galleries/${id}`, {
            headers: { Accept: 'application/json', 'User-Agent': 'Tomeki/1.0 (https://github.com/rynlorixweb/tomeki)' },
            signal: AbortSignal.timeout(7000),
          });
          if (response.status === 404) return Response.json({ error: 'Gallery not found.' }, { status: 404 });
          if (!response.ok) return Response.json({ error: 'Gallery details are unavailable right now.' }, { status: 503 });
          const details = parseGalleryMetadata(await response.json(), id);
          if (!details) return Response.json({ error: 'Gallery details could not be read.' }, { status: 502 });
          return Response.json(details, { headers: { 'Cache-Control': 'public, max-age=300' } });
        } catch {
          return Response.json({ error: 'Gallery details are unavailable right now.' }, { status: 503 });
        }
      },
    },
  },
});
