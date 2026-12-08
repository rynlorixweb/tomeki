import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StatisticsPage } from '@/components/statistics-page';
import { SourcesPage } from '@/components/sources-page';
import { emptyTitle, initialSources, type Source, type Title } from '@/lib/library-types';

let libraryTitles: Title[] = [];
let librarySources: Source[] = initialSources;
vi.mock('@/components/library-provider', () => ({
 useLibrary: () => ({
  titles: libraryTitles,
  sources: librarySources,
  settings: { showMature:true, weeklyGoal:0 },
  updateSettings: vi.fn(),
 }),
}));
vi.mock('@tanstack/react-router', () => ({
 Link: ({children,to,...rest}:ComponentProps<'a'> & {to:string}) => <a href={to} {...rest}>{children}</a>,
 useHydrated: () => true,
}));

afterEach(()=>{
 cleanup();
 libraryTitles=[];
 librarySources=initialSources;
});

describe('simplified pages',()=>{
 it('hides zero-value statistics by default and restores them on request',()=>{
  libraryTitles=[{...emptyTitle(),id:'title-1',name:'Example',type:'doujinshi',status:'completed',rating:8,tags:['romance']}];
  render(<StatisticsPage/>);
  expect(screen.queryByText('Dropped')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Show all statistics'}));
  expect(screen.getByText('Dropped')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Hide empty statistics'}));
  expect(screen.queryByText('Dropped')).not.toBeInTheDocument();
  expect(screen.getByRole('button',{name:'Set a weekly goal (optional)'})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Set a weekly goal (optional)'}));
  expect(screen.getByLabelText('Chapters per week')).toBeInTheDocument();
 });
 it('shows linked sources first but keeps other sources accessible',()=>{
  librarySources=initialSources.slice(0,2);
  libraryTitles=[{...emptyTitle(),id:'title-1',name:'Example',siteId:initialSources[0]!.id}];
  render(<SourcesPage/>);
  expect(screen.getByRole('heading',{name:initialSources[0]!.name})).toBeInTheDocument();
  expect(screen.queryByRole('heading',{name:initialSources[1]!.name})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Show 1 other source'}));
  expect(screen.getByRole('heading',{name:initialSources[1]!.name})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Hide other sources'}));
  expect(screen.queryByRole('heading',{name:initialSources[1]!.name})).not.toBeInTheDocument();
 });
});
