import type { CompanyKind, History, MarketId, MonthSnapshot } from '../sim/types';
import type { NewspaperData } from '../lib/narrator';
import { CompanyRanking } from './CompanyRanking';
import { MarketBoard } from './MarketBoard';
import { Newspaper } from './Newspaper';

interface ManagementMarketProps {
  snapshot: MonthSnapshot;
  history: History;
  newspaper: NewspaperData;
  market: MarketId;
  onMarketChange: (market: MarketId) => void;
  playerId: string;
  initialKindById: Record<string, CompanyKind>;
}

const noop = () => undefined;

export function ManagementMarket({
  snapshot,
  history,
  newspaper,
  market,
  onMarketChange,
  playerId,
  initialKindById,
}: ManagementMarketProps) {
  const index = history.snapshots.length - 1;
  const previousSnapshot = history.snapshots[index - 1];
  return (
    <div className="management-market">
      <div className="management-market__paper">
        <Newspaper
          snapshot={snapshot}
          newspaper={newspaper}
          market={market}
          onMarketChange={onMarketChange}
          isFinal={false}
          onOpenFinale={noop}
        />
      </div>
      <aside className="management-market__side">
        <MarketBoard history={history} index={index} snapshot={snapshot} market={market} />
        <CompanyRanking
          snapshot={snapshot}
          previousSnapshot={previousSnapshot}
          focusId={playerId}
          initialKindById={initialKindById}
          market={market}
          readOnly
        />
      </aside>
    </div>
  );
}
