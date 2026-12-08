import { Link } from '@tanstack/react-router';
import { useId } from 'react';
import { ArrowRight, Play } from 'lucide-react';
import { Cover } from './cover';
import { LanguageFlag } from './language-flag';
import { readingProgress } from '@/lib/library-rules';
import { readingTarget } from '@/lib/reading-flow';
import type { Title } from '@/lib/library-types';

interface ContinueStripProps {
  titles: Title[];
  coverHidden: (title: Title) => boolean;
  onContinue: (title: Title, chap: number | null, chapterId?: string) => void;
}

/** A row of the titles you read most recently; tapping one opens its next chapter. */
export function ContinueStrip({ titles, coverHidden, onContinue }: ContinueStripProps) {
  const languageId = useId();
  if (!titles.length) return null;
  return (
    <section className="continue-strip" aria-label="Continue reading">
      <div className="section-heading">
        <h2>Continue reading</h2>
        <Link to="/reading" className="section-link">View all<ArrowRight size={16} aria-hidden="true" /></Link>
      </div>
      <div className="continue-list">
        {titles.map((title, index) => {
          const target = readingTarget(title);
          const targetLanguage = title.chapterLinks?.find(chapter => chapter.id === target.chapterId)?.lang;
          const { read, total, ratio, tone } = readingProgress(title);
          return (
            <a
              key={title.id}
              className="continue-item"
              href={target.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Continue ${title.name}${target.chap !== null ? ` from chapter ${target.chap}` : ''}`}
              aria-describedby={`${languageId}-${index}`}
              onClick={() => onContinue(title, target.chap, target.chapterId)}
            >
              <span className="continue-cover">
                <Cover refId={title.coverRef} url={title.coverUrl} name={title.name} hidden={coverHidden(title)} />
                {total > 0 && (
                  <span className="cover-progress" aria-hidden="true" title={`Ch. ${read} / ${total}`}>
                    <span data-tone={tone} style={{ transform: `scaleX(${ratio})` }} />
                  </span>
                )}
                <span className="continue-play" aria-hidden="true">
                  <Play />
                </span>
              </span>
              <span className="continue-meta"><LanguageFlag id={`${languageId}-${index}`} language={targetLanguage} fallback={title.lang} /> {target.chap !== null ? `Ch. ${target.chap}` : 'Continue'}</span>
              <span className="continue-title">{title.name}</span>
            </a>
          );
        })}
      </div>
    </section>
  );
}
