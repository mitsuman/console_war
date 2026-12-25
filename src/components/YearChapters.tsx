import type { YearChapter } from '../lib/retrospective';
import { monthOf } from '../sim/time';
import { ChevronRightIcon } from './Icons';

interface YearChaptersProps {
  years: YearChapter[];
  onJump?: (monthIndex: number) => void;
  showDecks?: boolean;
}

function importanceClass(importance: number): string {
  if (importance >= 5) return 'retro-event--flash';
  if (importance === 4) return 'retro-event--major';
  if (importance === 3) return 'retro-event--notable';
  return '';
}

export function YearChapters({ years, onJump, showDecks = false }: YearChaptersProps) {
  return (
    <div className="year-chapters">
      {years.map((chapter) => (
        <section className="year-chapter" key={chapter.year}>
          <div className="year-chapter__year" aria-hidden="true">
            <span>{chapter.year}</span>
            <i />
          </div>
          <div className="year-chapter__body">
            <div className="year-chapter__summary">{chapter.summary}</div>
            {chapter.events.length > 0 ? (
              <ol className="retro-events">
                {chapter.events.map((event) => (
                  <li key={event.id}>
                    <button
                      type="button"
                      className={`retro-event ${importanceClass(event.importance)}`}
                      onClick={() => onJump?.(event.monthIndex)}
                      title={onJump ? `${monthOf(event.monthIndex)}月の紙面へ移動` : undefined}
                    >
                      <span className="retro-event__date">{monthOf(event.monthIndex)}月</span>
                      <span className="retro-event__main">
                        <span className="retro-event__headline">{event.headline}</span>
                        {showDecks ? <span className="retro-event__deck">{event.deck}</span> : null}
                      </span>
                      {onJump ? (
                        <span className="retro-event__arrow" aria-hidden="true">
                          <ChevronRightIcon />
                        </span>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="empty-copy">この年は大きな事件が記録されていない。</p>
            )}
          </div>
        </section>
      ))}
    </div>
  );
}
