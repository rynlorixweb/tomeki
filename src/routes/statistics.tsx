import { createFileRoute } from '@tanstack/react-router';
import { StatisticsPage } from '@/components/statistics-page';
import { pageHead } from '@/lib/page-head';
export const Route=createFileRoute('/statistics')({head:()=>pageHead('Statistics','Explore reading totals, personal ratings, tag usage, and source distribution.'),component:StatisticsPage});