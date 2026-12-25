import { MARKETS, MARKET_IDS } from '../sim/data';
import type { MarketId } from '../sim/types';

interface MarketNewsTabsProps {
  market: MarketId;
  onChange: (market: MarketId) => void;
  compact?: boolean;
}

/** 市場ごとの業界紙を切り替える。世界全体の紙面は存在しない。 */
export function MarketNewsTabs({ market, onChange, compact = false }: MarketNewsTabsProps) {
  return (
    <div
      className={`news-market-tabs ${compact ? 'news-market-tabs--compact' : ''}`}
      role="group"
      aria-label="業界紙の市場版"
    >
      {MARKET_IDS.map((id) => (
        <button
          key={id}
          type="button"
          className={id === market ? 'is-active' : ''}
          aria-pressed={id === market}
          onClick={() => onChange(id)}
        >
          {MARKETS[id].shortName}版
        </button>
      ))}
    </div>
  );
}
