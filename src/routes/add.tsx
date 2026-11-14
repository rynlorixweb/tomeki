import { createFileRoute, ClientOnly } from '@tanstack/react-router';
import { TitleForm } from '@/components/title-form';
import { pageHead } from '@/lib/page-head';
export const Route=createFileRoute('/add')({head:()=>pageHead('Add title','Add a manga, webtoon, or comic to your local personal collection.'),component:()=> <ClientOnly fallback={<p className="section-note">Opening form…</p>}><TitleForm/></ClientOnly>});