import { sourceDomain } from '@/lib/search-rules';
import { useEffect, useRef } from 'react';
import type { WebsiteSuggestion } from '@/lib/search-rules';
import { SourceRow } from './source-row';

interface Props { id:string; items:WebsiteSuggestion[]; query:string; activeId:string|undefined; onPick:()=>void }
export function WebsiteSuggest({ id, items, query, activeId, onPick }: Props) {
  const panel=useRef<HTMLDivElement>(null);
  useEffect(() => {
    function resize() {
      const el=panel.current;
      if(el) el.style.setProperty('--available', Math.max(0,(window.visualViewport?.height ?? innerHeight)+(window.visualViewport?.offsetTop??0)-el.getBoundingClientRect().top-8)+'px');
    }
    resize();
    window.visualViewport?.addEventListener('resize',resize);
    window.addEventListener('resize',resize);
    return ()=>{window.visualViewport?.removeEventListener('resize',resize);window.removeEventListener('resize',resize);};
  }, []);
  useEffect(()=>{if(activeId)document.getElementById(`${id}-${activeId}`)?.scrollIntoView?.({block:'nearest'});},[id,activeId]);
  const sources=items.map(item=>item.source);
  return <div ref={panel} className="suggest-panel" onMouseDown={e=>e.preventDefault()}>
    <div className="suggest-head">{query.trim()?'Search websites':'Websites'}</div>
    <div id={id} role="listbox" aria-label="Websites">
      {items.map(item=><SourceRow key={item.id} id={`${id}-${item.id}`} source={item.source}
        href={item.url} role="option" tabIndex={-1} aria-selected={item.id===activeId}
        aria-label={item.kind==='search'?`Search ${item.source.name} for “${query.trim()}”${item.externalSearch?' via Google':''}`:`Open ${item.source.name}`}
        hint={item.kind==='search'?(item.externalSearch?'via Google':'Search site'):sourceDomain(item.source,sources)}
        onClick={onPick}/>)}
    </div>
    {!items.length&&<p className="suggest-empty">Enable websites in Sources.</p>}
  </div>;
}
