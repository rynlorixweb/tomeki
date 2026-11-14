import { createFileRoute } from '@tanstack/react-router';
import { LibraryPage } from '@/components/library-page';
import { pageHead } from '@/lib/page-head';
export const Route=createFileRoute('/dropped')({head:()=>pageHead('Dropped','Manage titles you stopped reading and restore them whenever you choose.'),component:()=> <LibraryPage status="dropped"/>});