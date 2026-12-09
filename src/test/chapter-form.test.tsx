import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TitleForm } from '@/components/title-form';
import { emptyTitle, initialSources, type Title } from '@/lib/library-types';

const {navigate,saveTitle}=vi.hoisted(()=>({navigate:vi.fn(),saveTitle:vi.fn().mockResolvedValue(undefined)}));
const changeDraft=vi.fn();
vi.mock('@tanstack/react-router',()=>({
 Link:({children,to,...rest}:ComponentProps<'a'> & {to:string})=><a href={to} {...rest}>{children}</a>,
 useNavigate:()=>navigate,
}));
vi.mock('@/components/library-provider',()=>({
 useLibrary:()=>({
  titles:[],sources:initialSources,tags:[],
  settings:{showMature:true,hideMatureCovers:false},draftName:'',setDraftName:changeDraft,
 }),
}));
vi.mock('@/components/cover',()=>({Cover:()=>null}));
vi.mock('@/lib/library-db',()=>({
 getDB:vi.fn(),initialize:vi.fn(),
 saveTitle,
}));
vi.mock('@/lib/undo',()=>({offerUndo:vi.fn()}));
vi.mock('sonner',()=>({toast:{success:vi.fn(),error:vi.fn()}}));

afterEach(()=>{cleanup();vi.clearAllMocks();});

function existing(patch:Partial<Title>={}):Title {
 return {...emptyTitle(),name:'My series',type:'manhwa',status:'reading',progress:{chap:8,ts:80},latest:{chap:0,ts:0},...patch};
}

describe('Add and edit title: chapter redesign',()=>{
 it('adds 30 chapter numbers with one click, keeps progress, and saves the title',async()=>{
  render(<TitleForm existing={existing()}/>);
  fireEvent.click(screen.getByRole('button',{name:'Chapters'}));
  expect(screen.getByRole('group',{name:'Chapter entry method'})).toBeInTheDocument();
  fireEvent.change(screen.getByRole('spinbutton',{name:'Last chapter'}),{target:{value:'30'}});
  expect(screen.getByText('30 to add')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Add 30'}));
  expect(screen.getByText('30 saved')).toBeInTheDocument();
  expect(screen.getByRole('button',{name:'Show all'})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Show all'}));
  expect(screen.getByText('Chapter 30')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Save title'}));
  await waitFor(()=>expect(saveTitle).toHaveBeenCalledTimes(1));
  const saved=vi.mocked(saveTitle).mock.calls[0]?.[0] as Title;
  expect(saved.chapterLinks).toHaveLength(30);
  expect(saved.progress).toEqual({chap:8,ts:80});
  expect(saved.latest?.chap).toBe(30);
  expect(saved.history).toEqual([]);
 });
 it('keeps nhentai in individual chapter mode, preserving its custom title and cover',()=>{
  const gallery:Title=existing({
   siteId:'nhentai',type:'doujinshi',name:'Zenpen',
   coverRef:'custom:zenpen',url:'https://nhentai.net/g/704026/',
   chapterLinks:[{id:'nh-1',chap:1,url:'https://nhentai.net/g/704026/1/',read:true}],
  });
  render(<TitleForm existing={gallery}/>);
  expect(screen.queryByRole('group',{name:'Chapter entry method'})).not.toBeInTheDocument();
  expect(screen.getByRole('textbox',{name:'Chapter'})).toBeInTheDocument();
  expect(screen.queryByText(/each gallery has its own title and cover/)).not.toBeInTheDocument();
 });
 it('saves different title and cover links on individual nhentai chapters',async()=>{
  render(<TitleForm existing={existing({siteId:'nhentai',chapterLinks:[{
   id:'zenpen',chap:-1,label:'Zenpen',url:'https://nhentai.net/g/100/',name:'First volume',
   coverUrl:'https://images.example/first.webp',read:true,
  }]})}/>);
  fireEvent.change(screen.getByRole('textbox',{name:/^Chapter$/}),{target:{value:'Kouhen'}});
  fireEvent.change(screen.getByRole('textbox',{name:'Chapter title'}),{target:{value:'Second volume'}});
  fireEvent.change(screen.getByRole('textbox',{name:'Chapter link'}),{target:{value:'https://nhentai.net/g/200/'}});
  fireEvent.change(screen.getByRole('textbox',{name:'Cover link'}),{target:{value:'https://images.example/second.webp'}});
  fireEvent.click(screen.getByRole('button',{name:'Add chapter'}));
  fireEvent.click(screen.getByRole('button',{name:'Save title'}));
  await waitFor(()=>expect(saveTitle).toHaveBeenCalledTimes(1));
  expect(saveTitle.mock.calls[0]?.[0].chapterLinks).toEqual(expect.arrayContaining([
   expect.objectContaining({name:'First volume',coverUrl:'https://images.example/first.webp',read:true}),
   expect.objectContaining({label:'Kouhen',name:'Second volume',coverUrl:'https://images.example/second.webp',url:'https://nhentai.net/g/200/'}),
  ]));
 });
 it('lets an edited saved chapter switch from Range to Single instead of overwriting it',()=>{
  render(<TitleForm existing={existing({chapterLinks:[{
   id:'original',chap:7,url:'https://example.com/chapter/7',read:true,bookmarked:true,
  }]})}/>);
  fireEvent.click(screen.getByRole('button',{name:'Edit chapter 7 link'}));
  expect(screen.getByRole('button',{name:'Single'})).toHaveAttribute('aria-pressed','true');
  expect(screen.getByRole('textbox',{name:'Chapter'})).toHaveValue('7');
  expect(screen.getByRole('button',{name:'Update chapter'})).toBeInTheDocument();
 });
 it('keeps the mobile range compact and hides verbose link details',()=>{
  const stored=existing({chapterLinks:[{id:'old-19',chap:19,url:'https://example.com/reader/chapter/19?someLongParameter=abcdef',read:true}],latest:{chap:145,ts:0}});
  render(<TitleForm existing={stored}/>);
  expect(screen.getByRole('group',{name:'Chapter entry method'})).toBeInTheDocument();
  expect(screen.getByRole('spinbutton',{name:'First chapter'})).toBeInTheDocument();
  expect(screen.getByRole('spinbutton',{name:'Last chapter'})).toBeInTheDocument();
  expect(screen.getByText('144 to add · 1 exists')).toBeInTheDocument();
  expect(screen.getByText('Preview link').closest('details')).not.toHaveAttribute('open');
  expect(screen.getByText('Language').closest('details')).not.toHaveAttribute('open');
  expect(screen.queryByText('Pattern-generated links (check one before saving).')).not.toBeInTheDocument();
  expect(screen.queryByText('https://example.com/reader/chapter/19?someLongParameter=abcdef')).not.toBeInTheDocument();
  const icon=screen.getByRole('link',{name:'Open chapter 19'});
  expect(icon).toHaveAttribute('href',stored.chapterLinks![0]!.url);
  expect(icon.textContent).not.toContain('https://');
 });
 it('hides the link importer by default and restores it on demand',()=>{
  render(<TitleForm/>);
  expect(screen.queryByText('Add from a link')).not.toBeInTheDocument();
  expect(screen.queryByRole('region',{name:'Paste link'})).not.toBeInTheDocument();
  const open=screen.getByRole('button',{name:'Paste link'});
  expect(open).toHaveAttribute('aria-expanded','false');
  fireEvent.click(open);
  expect(screen.getByRole('region',{name:'Paste link'})).toBeInTheDocument();
  const close=screen.getByRole('button',{name:'Hide link input'});
  expect(close).toHaveAttribute('aria-expanded','true');
  fireEvent.click(close);
  expect(screen.queryByRole('region',{name:'Paste link'})).not.toBeInTheDocument();
 });
 it('routes multiple pasted links from the main field into Paste links',()=>{
  render(<TitleForm/>);
  expect(screen.queryByRole('textbox',{name:'Chapter or series link'})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Paste link'}));
  const top=screen.getByRole('textbox',{name:'Chapter or series link'});
  const paste=['Chapter 1 | https://asurascans.com/comics/a/chapter/1','Chapter 2 | https://asurascans.com/comics/a/chapter/2'].join('\n');
  fireEvent.paste(top,{clipboardData:{getData:()=>paste}});
  expect(screen.getByRole('button',{name:'Links'})).toHaveAttribute('aria-pressed','true');
  expect(screen.getByRole('textbox',{name:'Paste multiple chapter links'})).toHaveValue(paste);
  expect(screen.getByText('2 to add')).toBeInTheDocument();
 });
});
