import { createFileRoute } from '@tanstack/react-router';
import { SourcesPage } from '@/components/sources-page';
import { pageHead } from '@/lib/page-head';
export const Route=createFileRoute('/sources')({head:()=>pageHead('Sources','Manage manga source websites and safe external reading shortcuts.'),component:SourcesPage});