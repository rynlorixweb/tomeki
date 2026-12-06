import { createFileRoute, ClientOnly } from '@tanstack/react-router';
import { TitleForm } from '@/components/title-form';
import { pageHead } from '@/lib/page-head';

interface AddSearch { url?: string; text?: string; title?: string }
const clean = (v: unknown) => (typeof v === 'string' && v.trim() ? v.slice(0, 2000) : undefined);

export const Route = createFileRoute('/add')({
  // A shared link arrives as /add?url=…&text=…&title=… from the installed app's Share target.
  validateSearch: (s: Record<string, unknown>): AddSearch => {
    const out: AddSearch = {};
    const url = clean(s['url']), text = clean(s['text']), title = clean(s['title']);
    if (url) out.url = url;
    if (text) out.text = text;
    if (title) out.title = title;
    return out;
  },
  head: () => pageHead('Add title', 'Add a manga, webtoon, or comic to your local personal collection.'),
  component: AddPage,
});

function AddPage() {
  const shared = Route.useSearch();
  return <ClientOnly fallback={<p className="section-note">Opening form…</p>}><TitleForm shared={shared} /></ClientOnly>;
}
