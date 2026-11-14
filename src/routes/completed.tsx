import { createFileRoute } from '@tanstack/react-router';
import { LibraryPage } from '@/components/library-page';
import { pageHead } from '@/lib/page-head';
export const Route=createFileRoute('/completed')({head:()=>pageHead('Completed','Review finished manga, completion dates, and personal ratings.'),component:()=> <LibraryPage status="completed"/>});