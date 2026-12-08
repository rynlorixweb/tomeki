import { ArrowUpRight } from 'lucide-react';
import { SourceLogo } from './source-logo';
import type { WebsiteSuggestion } from '@/lib/search-rules';

interface WebsiteSuggestProps {
  id: string;
  items: WebsiteSuggestion[];
  query: string;
  activeId: string | undefined;
  onPick: () => void;
}

/** The list that drops down under the search bar: your websites to open, or the typed text searched on each one. */
export function WebsiteSuggest({ id, items, query, activeId, onPick }: WebsiteSuggestProps) {
  const text = query.trim();
  return (
    // Keep focus in the search box while the list is used (pressing a row must not blur it first).
    <div className={text ? 'suggest-panel is-typing' : 'suggest-panel'} onPointerDown={e => e.preventDefault()}>
      <div className="suggest-head">{text ? 'Search websites' : 'Websites'}</div>
      <div id={id} role="listbox" aria-label="Websites">
        {items.map(item => {
          const active = item.id === activeId;
          return (
            <a
              key={item.id}
              id={`${id}-${item.id}`}
              role="option"
              aria-label={item.kind === 'search' ? `Search ${item.source.name} for “${text}”${item.externalSearch ? ' via Google' : ''}` : `Open ${item.source.name}`}
              aria-selected={active}
              className={active ? 'suggest-row is-active' : 'suggest-row'}
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onPick}
            >
              <SourceLogo id={item.source.id} />
              <span className="suggest-text">
                <strong>{item.source.name}</strong>
                <small>{item.kind === 'search' ? (item.externalSearch ? 'Search via Google' : 'Search site') : item.host}</small>
              </span>
              <ArrowUpRight size={18} aria-hidden="true" />
            </a>
          );
        })}
      </div>
      {!items.length && <p className="suggest-empty">Enable websites in Sources.</p>}
    </div>
  );
}
