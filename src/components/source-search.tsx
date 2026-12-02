import { ArrowUpRight } from 'lucide-react';
import { Button } from './ui/button';
import { SourceLogo } from './source-logo';
import { useLibrary } from './library-provider';
import { searchableSources, sourceSearch } from '@/lib/search-rules';

export function SourceSearch({query}: {query: string}) {
 const {sources, settings} = useLibrary();
 const shown = searchableSources(sources, settings.showMature);
 if (!query.trim()) return null;
 return <section className="source-search" aria-label="Search source websites">
  <h2>Search sources</h2>
  <div className="source-search-links">{shown.map(source => {
   const search = sourceSearch(source, query);
   if (!search) return null;
   return <Button key={source.id} type="button" variant="secondary" asChild>
    <a href={search.url} target="_blank" rel="noopener noreferrer" title={search.externalSearch ? `Search ${source.name} via Google` : `Search ${source.name}`}>
     <SourceLogo id={source.id}/><span>{source.name}{search.externalSearch && <small>via Google</small>}</span><ArrowUpRight/>
    </a>
   </Button>;
  })}</div>
  {!shown.length && <p className="section-note">No enabled sources.</p>}
 </section>;
}