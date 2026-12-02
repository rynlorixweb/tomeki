import { useEffect, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Search, Plus, BookOpen } from 'lucide-react';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './ui/dialog';
import { Command, CommandInput, CommandList, CommandGroup, CommandItem } from './ui/command';
import { Cover } from './cover';
import { SourceSearch } from './source-search';
import { useLibrary } from './library-provider';
import { searchLibrary } from '@/lib/search-rules';
import { statusLabels } from '@/lib/library-types';

export function QuickSearch() {
 const [open, setOpen] = useState(false);
 const [query, setQuery] = useState('');
 const {titles, sources, settings, loading, setDraftName} = useLibrary();
 const navigate = useNavigate();
 useEffect(() => {
  function keydown(event: KeyboardEvent) {
   const element = event.target instanceof HTMLElement ? event.target : null;
   const typing = element?.closest('input, textarea, select, [contenteditable="true"], [role="combobox"]');
   if ((event.key.toLowerCase() === 'k' && (event.ctrlKey || event.metaKey)) || (event.key === '/' && !typing && !event.ctrlKey && !event.metaKey && !event.altKey)) {
    event.preventDefault(); setOpen(true);
   }
  }
  window.addEventListener('keydown', keydown);
  return () => window.removeEventListener('keydown', keydown);
 }, []);
 const matches = searchLibrary(titles, sources, settings.showMature, query);
 return <>
  <Button type="button" variant="ghost" size="icon" aria-label="Quick search" title="Quick search (Ctrl/⌘ K)" onClick={() => setOpen(true)}><Search/></Button>
  <Dialog open={open} onOpenChange={setOpen}><DialogContent className="quick-search-dialog">
   <DialogTitle>Quick search</DialogTitle><DialogDescription className="sr-only">Search library titles and source websites.</DialogDescription>
   <Command shouldFilter={false}>
    <CommandInput aria-label="Quick search query" placeholder="Title, alternative name, or author…" value={query} onValueChange={setQuery}/>
    <CommandList className="quick-search-results">
     <CommandGroup heading={query.trim() ? `Library · ${matches.length}` : 'Recent titles'}>
      {matches.slice(0,20).map(title => <CommandItem key={title.id} value={title.id} onSelect={() => {setOpen(false); navigate({to:'/title/$id',params:{id:title.id}});}}>
       <div className="quick-search-cover"><Cover refId={title.coverRef} name={title.name} hidden={settings.hideMatureCovers && !!(title.mature || sources.find(source => source.id === title.siteId)?.adult)}/></div>
       <div className="quick-search-title"><span>{title.name}</span><small>{statusLabels[title.status] ?? title.status} · Ch. {title.progress?.chap ?? 0}</small></div><BookOpen/>
      </CommandItem>)}
     </CommandGroup>
     {!matches.length && <p className="quick-search-empty">{loading ? 'Opening your library…' : query.trim() ? 'No matching titles in your library.' : 'Your library is empty.'}</p>}
     <CommandGroup><CommandItem value="quick-add-title" onSelect={() => {setDraftName(query.trim());setOpen(false);navigate({to:'/add'});}}><Plus/><span>{query.trim() ? `Add “${query.trim()}”` : 'Add title'}</span></CommandItem></CommandGroup>
    </CommandList>
   </Command>
   <SourceSearch query={query}/>
  </DialogContent></Dialog>
 </>;
}