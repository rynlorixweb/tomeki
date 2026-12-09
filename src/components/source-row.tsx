import type { ComponentProps } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { SourceLogo } from './source-logo';
import { browseSource } from '@/lib/android';
import type { Source } from '@/lib/library-types';

type Props = ComponentProps<'a'> & { source: Source; hint?: string | undefined };
export function SourceRow({ source, hint, href, onClick, ...props }: Props) {
  return <a className="source-row" href={href} target="_blank" rel="noopener noreferrer" {...props}
    onClick={event => {
      onClick?.(event);
      if (!href || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      browseSource(href);
    }}>
    <SourceLogo id={source.id} />
    <span className="source-label"><strong>{source.name}</strong>{hint && <small>{hint}</small>}</span>
    <ArrowUpRight size={15} aria-hidden="true" />
  </a>;
}
export function sourceDomain(source: Source, all: Source[]) {
  if (!all.some(s => s.id !== source.id && s.name.trim().toLowerCase() === source.name.trim().toLowerCase())) return;
  try { return new URL(source.url).host; } catch { return; }
}
