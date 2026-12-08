import { Link } from '@tanstack/react-router';
import { memo, useEffect, useId, useRef, useState, type PointerEvent } from 'react';
import { Check, Heart, Play } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from './ui/button';
import { Cover } from './cover';
import { LanguageFlag } from './language-flag';
import { updateTitle } from '@/lib/library-updates';
import { readingProgress } from '@/lib/library-rules';
import { readingTarget } from '@/lib/reading-flow';
import { typeLabel, type Title } from '@/lib/library-types';

const LONG_PRESS_MS = 450;
const MOVE_TOLERANCE = 10;

interface TitleCardProps {
  title: Title;
  coverHidden: boolean;
  /** On a status page the meta row shows the reading target instead of "read / total". */
  statusCard: boolean;
  selecting: boolean;
  picked: boolean;
  onTogglePick: (id: string) => void;
  onContinue: (title: Title, chap: number | null, chapterId?: string) => void;
}

export const TitleCard = memo(function TitleCard({ title, coverHidden, statusCard, selecting, picked, onTogglePick, onContinue }: TitleCardProps) {
  const { read, total, ratio, caughtUp, tone } = readingProgress(title);
  const target = readingTarget(title);
  const targetLanguage = title.chapterLinks?.find(chapter => chapter.id === target.chapterId)?.lang;
  // Nothing left to read in a finished series, so there is nothing to continue.
  const canContinue = !!target.url && !(caughtUp && title.pubStatus === 'completed');
  const hasRead = read > 0;
  const titleType = (title.type ?? '').trim();
  const languageId = useId();

  // Touch devices have no hover: a long-press on the cover reveals the quick action.
  const [active, setActive] = useState(false);
  const card = useRef<HTMLElement>(null);
  const press = useRef<{ timer: number; x: number; y: number } | undefined>(undefined);
  const suppressClick = useRef(false);

  function cancelPress() {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = undefined;
  }
  function pressStart(e: PointerEvent) {
    suppressClick.current = false;
    if (e.pointerType !== 'touch' || !canContinue || selecting) return;
    cancelPress();
    press.current = {
      x: e.clientX,
      y: e.clientY,
      timer: window.setTimeout(() => {
        suppressClick.current = true;
        setActive(true);
        navigator.vibrate?.(10);
      }, LONG_PRESS_MS),
    };
  }
  function pressMove(e: PointerEvent) {
    const p = press.current;
    if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > MOVE_TOLERANCE) cancelPress();
  }

  useEffect(() => cancelPress, []);
  useEffect(() => {
    if (!active) return;
    const outside = (e: Event) => {
      if (!(e.target instanceof Node) || !card.current?.contains(e.target)) setActive(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActive(false);
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [active]);

  const continueLabel = target.chap !== null ? `Ch. ${target.chap}` : hasRead ? 'Continue' : 'Start';
  const continueButton = (className: string) => (
    <Button asChild size="sm" variant="secondary" className={className}>
      <a
        href={target.url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`${hasRead ? 'Continue' : 'Start'} reading ${title.name}${target.chap !== null ? ` from chapter ${target.chap}` : ''}`}
        aria-describedby={`${languageId}-${className}`}
        onClick={() => {
          setActive(false);
          onContinue(title, target.chap, target.chapterId);
        }}
      >
        <Play />
        <span className="continue-text">{hasRead ? 'Continue' : 'Start'}</span>
        <span className="continue-chap"><LanguageFlag id={`${languageId}-${className}`} language={targetLanguage} fallback={title.lang} /> {continueLabel}</span>
      </a>
    </Button>
  );

  return (
    <article ref={card} className={['title-card', picked && 'is-picked', active && 'is-active'].filter(Boolean).join(' ')}>
      {selecting && (
        <button type="button" className="card-select" aria-pressed={picked} aria-label={`Select ${title.name}`} onClick={() => onTogglePick(title.id)}>
          <span className="card-select-box">{picked && <Check size={14} />}</span>
        </button>
      )}
      <div
        className="cover-frame"
        onPointerDown={pressStart}
        onPointerMove={pressMove}
        onPointerUp={cancelPress}
        onPointerCancel={cancelPress}
        onContextMenu={e => {
          if (press.current || suppressClick.current) e.preventDefault();
        }}
        onClickCapture={e => {
          if (suppressClick.current) {
            e.preventDefault();
            e.stopPropagation();
            suppressClick.current = false;
          }
        }}
      >
        <Link to="/title/$id" params={{ id: title.id }} className="cover-wrap">
          <Cover refId={title.coverRef} url={title.coverUrl} name={title.name} hidden={coverHidden} />
          {titleType && <span className="type-badge" data-type={titleType.toLowerCase()}>
            <span className="type-dot" aria-hidden="true" />
            {typeLabel(titleType)}
          </span>}
          {total > 0 && (
            <>
              <span className="cover-progress" aria-hidden="true" title={`Ch. ${read} / ${total}`}>
                <span data-tone={tone} style={{ transform: `scaleX(${ratio})` }} />
              </span>
              <span className="sr-only">
                Read {read} of {total} chapters
              </span>
            </>
          )}
        </Link>
        {canContinue && !selecting && <div className="card-quick">{continueButton('continue-btn')}</div>}
      </div>
      <div className="title-info">
        <div className="title-meta">
          <span className="meta-left">
            <LanguageFlag language={statusCard ? targetLanguage : title.lang} fallback={title.lang} />{' '}
            {statusCard ? (
              <span className={caughtUp ? 'card-chapter is-latest' : 'card-chapter is-next'}>
                {caughtUp ? title.pubStatus === 'completed' ? `Ch. ${total}` : 'Caught up' : continueLabel}
              </span>
            ) : (
              <span>
                Ch. {read} / {total || '—'}
              </span>
            )}
          </span>
          <span title={title.updatedAt ? `Updated ${new Date(title.updatedAt).toLocaleString()}` : 'Update date unknown'}>{title.updatedAt ? new Date(title.updatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '—'}</span>
        </div>
        <Link to="/title/$id" params={{ id: title.id }} className="title-name">
          {title.name}
        </Link>
      </div>
      <div className="card-actions">
        {/* List view has no cover overlay, so the same action sits beside the heart. */}
        {canContinue && !selecting && continueButton('continue-inline')}
        <Button
          variant="ghost"
          size="icon"
          aria-label={`${title.favorite ? 'Remove' : 'Add'} favorite ${title.name}`}
          onClick={() => updateTitle(title.id, current => ({ ...current, favorite: !current.favorite })).catch(e => toast.error(String(e)))}
        >
          <Heart className={title.favorite ? 'fill-brand-accent text-brand-accent' : ''} />
        </Button>
      </div>
    </article>
  );
});
