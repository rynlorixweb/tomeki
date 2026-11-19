import { createFileRoute } from '@tanstack/react-router';
import { BrowserPage } from '@/components/browser-page';
import { pageHead } from '@/lib/page-head';
export const Route=createFileRoute('/browser')({head:()=>pageHead('Browser','Browse your manga source websites inside Manga Management.'),component:BrowserPage});
