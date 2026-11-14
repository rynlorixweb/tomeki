import { createFileRoute } from '@tanstack/react-router';
import { LibraryPage } from '@/components/library-page';
import { pageHead } from '@/lib/page-head';
export const Route=createFileRoute('/reading')({head:()=>pageHead('Reading','Track current chapters and reading progress in your private manga library.'),component:()=> <LibraryPage status="reading"/>});