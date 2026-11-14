import { createFileRoute } from "@tanstack/react-router";
import { LibraryPage } from '@/components/library-page';
import { pageHead } from '@/lib/page-head';
export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string,unknown>): {q?:string} => (typeof search['q']==='string'?{q:search['q']} : {}),
  head:()=>pageHead('Library','Browse and manage your private manga collection, reading progress, and favorite titles.'),
  component: Index,
});
function Index() {
  const {q}=Route.useSearch();return <LibraryPage query={q??''}/>;
}
