import { createFileRoute } from '@tanstack/react-router';
import { LibraryPage } from '@/components/library-page';
import { pageHead } from '@/lib/page-head';
export const Route=createFileRoute('/plan-to-read')({head:()=>pageHead('Plan to read','Organize manga and webtoons you want to read next.'),component:()=> <LibraryPage status="plan"/>});