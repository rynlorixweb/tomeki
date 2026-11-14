import { createFileRoute } from '@tanstack/react-router';
import { LibraryPage } from '@/components/library-page';
import { pageHead } from '@/lib/page-head';
export const Route=createFileRoute('/upcoming')({head:()=>pageHead('Upcoming','Track upcoming titles, expected releases, and next chapters.'),component:()=> <LibraryPage status="upcoming"/>});