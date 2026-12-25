import { MARKETS } from '../sim/data';
import type { MonthSnapshot } from '../sim/types';
import { ERA_LABEL, SIMULATION_YEARS, dateLabel } from '../sim/time';
import type { GameListItem, NewsStory, NewspaperData } from '../lib/narrator';
import { formatPercent, formatUnits } from '../lib/format';
import type { MarketId } from '../sim/types';
import { ArrowUpRightIcon, SparkIcon } from './Icons';
import { MarketNewsTabs } from './MarketNewsTabs';

interface NewspaperProps {
  snapshot: MonthSnapshot;
  newspaper: NewspaperData;
  market: MarketId;
  onMarketChange?: (market: MarketId) => void;
  isFinal: boolean;
  onOpenFinale: () => void;
}

function breakSafe(text: string): string {
  return text.replace(/([A-Za-z0-9])-([A-Za-z0-9])/g, '$1\u2011$2');
}

function StoryKicker({ story }: { story: NewsStory }) {
  return (
    <div className={`story-kicker story-kicker--${story.tone}`}>
      <span>{story.kicker}</span>
      {story.importance >= 5 && !story.kicker.includes('速報') ? <b>速報</b> : null}
    </div>
  );
}

function headlineSizeClass(headline: string): string {
  if (headline.length > 29) return 'lead-headline--xlong';
  if (headline.length > 22) return 'lead-headline--long';
  if (headline.length > 16) return 'lead-headline--medium';
  return '';
}

function GameLine({ item }: { item: GameListItem }) {
  return (
    <div className="game-line">
      <span className="game-line__mark" style={{ background: item.ownerColor }} />
      <div className="game-line__main">
        <div className="game-line__title">{item.game.title}</div>
        <div className="game-line__meta">
          {item.game.isBreakout ? '新規IP大ヒット / ' : ''}
          {item.game.isPort ? '移植版 / ' : ''}
          {item.platformName} / {item.ownerName} / {item.genreName}
        </div>
      </div>
      <div className="game-line__review">
        <span>REVIEW</span>
        <strong>{item.game.quality}</strong>
      </div>
    </div>
  );
}

export function Newspaper({
  snapshot,
  newspaper,
  market,
  onMarketChange,
  isFinal,
  onOpenFinale,
}: NewspaperProps) {
  const { lead, briefs, bestSellers, newReleases, stats } = newspaper;
  const topUnits = bestSellers[0]?.marketUnits ?? 0;
  const issue = snapshot.index + 1;

  return (
    <article className="newspaper" aria-label={`${newspaper.marketName}の業界紙`}>
      <div className="newspaper__edition-row">
        <span className="newspaper__edition-label">{newspaper.marketName}版</span>
        {onMarketChange ? (
          <MarketNewsTabs market={market} onChange={onMarketChange} />
        ) : null}
      </div>
      <header className="masthead">
        <div className="masthead__topline">
          <span>THE GAME FRONTIER / {MARKETS[market].nameEn} EDITION</span>
          <span>MONTHLY / {ERA_LABEL}</span>
        </div>
        <div className="masthead__title">ゲーム・フロンティア</div>
        <div className="masthead__bottomline">
          <span>{dateLabel(snapshot.index)}</span>
          <span>{newspaper.marketName}版</span>
          <span>第{issue}号</span>
          <span>定価 280円</span>
        </div>
      </header>

      <section className="lead-story">
        <StoryKicker story={lead} />
        <h1 className={`lead-headline ${headlineSizeClass(lead.headline)} tone--${lead.tone}`}>{breakSafe(lead.headline)}</h1>
        <p className="lead-deck">{lead.deck}</p>
        {lead.body ? <p className="lead-body">{lead.body}</p> : null}
        <div className="lead-byline">
          <span>本誌・業界観測班</span>
          <span>{lead.source === 'editorial' ? '編集部特集' : '既報'}</span>
        </div>
        <div className="lead-facts" aria-label="今月の市場">
          <div>
            <span>ハード販売</span>
            <strong>{formatUnits(stats.hardwareUnits, '台')}</strong>
          </div>
          <div>
            <span>ソフト販売</span>
            <strong>{formatUnits(stats.softwareUnits, '本')}</strong>
          </div>
          <div>
            <span>CD / DVD比率</span>
            <strong>
              {formatPercent(stats.cdHardwareShare)} /{' '}
              {formatPercent(stats.dvdHardwareShare)}
            </strong>
          </div>
        </div>
      </section>

      <div className="news-columns">
        <section className="briefs" aria-label="短信">
          <div className="section-heading">
            <span>今月の短信</span>
            <span>BRIEFS</span>
          </div>
          {briefs.length > 0 ? (
            <ol className="brief-list">
              {briefs.map((brief) => (
                <li key={brief.id}>
                  <div className="brief-kicker">{brief.kicker}</div>
                  <h3>{breakSafe(brief.headline)}</h3>
                  <p>{brief.deck}</p>
                </li>
              ))}
            </ol>
          ) : (
            <p className="empty-copy">大きな動きのない月。各社は次の商戦へ向けた準備を進めている。</p>
          )}
        </section>

        <section className="bestsellers" aria-label="今月のソフト販売ランキング">
          <div className="section-heading">
            <span>ソフト販売ランキング</span>
            <span>TOP 5</span>
          </div>
          <ol className="bestseller-list">
            {bestSellers.map((item, rank) => (
              <li key={item.game.id}>
                <div className="bestseller-rank">{rank + 1}</div>
                <div className="bestseller-copy">
                  <div className="bestseller-title">{item.game.title}</div>
                  <div className="bestseller-meta">
                    {item.platformName} / {item.ownerName}
                  </div>
                  <div className="bestseller-bar">
                    <span
                      style={{
                        width: `${topUnits > 0 ? Math.max(4, (item.marketUnits / topUnits) * 100) : 0}%`,
                        background: item.ownerColor,
                      }}
                    />
                  </div>
                </div>
                <div className="bestseller-unit">
                  <strong>{formatUnits(item.marketUnits, '本')}</strong>
                  <span>累計 {formatUnits(item.game.lifetimeUnits, '本')}</span>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <section className="new-releases" aria-label="今月の新作と移植">
        <div className="section-heading">
          <span>新作・移植紹介</span>
          <span>NEW RELEASES &amp; PORTS</span>
        </div>
        {newReleases.length > 0 ? (
          <div className="release-grid">
            {newReleases.map((item) => (
              <GameLine item={item} key={item.game.id} />
            ))}
          </div>
        ) : (
          <p className="empty-copy">今月の新作・移植は小休止。旧作とカタログが棚を支えている。</p>
        )}
      </section>

      {isFinal ? (
        <section className="final-ribbon">
          <div>
            <span className="eyebrow">END OF OBSERVATION</span>
            <h2>{ERA_LABEL}、ゲーム産業の{SIMULATION_YEARS}年。</h2>
            <p>この観戦で紡がれた業界史を、年表とともに読み返す。</p>
          </div>
          <button type="button" className="button button--primary button--finale" onClick={onOpenFinale}>
            <SparkIcon />
            <span>業界史を読む</span>
            <ArrowUpRightIcon />
          </button>
        </section>
      ) : null}
    </article>
  );
}
