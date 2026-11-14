import { createFileRoute } from '@tanstack/react-router';
import { LibraryPage } from '@/components/library-page';
import { pageHead } from '@/lib/page-head';
export const Route=createFileRoute('/on-hold')({head:()=>pageHead('On hold','Keep paused titles and reading progress ready for your return.'),component:()=> <LibraryPage status="on_hold"/>});