import { MARKET_IDS, MARKETS } from '../sim/data';
import type { CompanyState, MarketId, MonthSnapshot } from '../sim/types';
import { getEnterableWorldMarkets, hasMarketPresence } from '../sim/world';

export interface WorldDominationStatus {
  enteredMarkets: MarketId[];
  missingMarkets: MarketId[];
  enteredCount: number;
  marketCount: number;
  allMarketsEntered: boolean;
  globalRank: number;
  companyCount: number;
  globalLeader: boolean;
  globalRevenueShare: number;
  conquered: boolean;
  nextMarkets: MarketId[];
}

export function getWorldDominationStatus(
  snapshot: MonthSnapshot,
  companyId: string,
): WorldDominationStatus | null {
  const company = snapshot.companies.find((candidate) => candidate.id === companyId);
  if (!company) return null;
  const enteredMarkets = MARKET_IDS.filter((market) =>
    hasMarketPresence(
      {
        home: company.home,
        distribution: company.distribution,
      },
      market,
    ),
  );
  const missingMarkets = MARKET_IDS.filter((market) => !enteredMarkets.includes(market));
  const totalRevenue = snapshot.companies.reduce(
    (sum, candidate) => sum + Math.max(0, candidate.totalRevenue),
    0,
  );
  const ranked = [...snapshot.companies].sort(
    (a, b) => b.firmValue - a.firmValue || a.id.localeCompare(b.id),
  );
  const globalRank = ranked.findIndex((candidate) => candidate.id === companyId) + 1;
  const allMarketsEntered = enteredMarkets.length === MARKET_IDS.length;
  return {
    enteredMarkets,
    missingMarkets,
    enteredCount: enteredMarkets.length,
    marketCount: MARKET_IDS.length,
    allMarketsEntered,
    globalRank,
    companyCount: ranked.length,
    globalLeader: globalRank === 1,
    globalRevenueShare:
      totalRevenue > 0 ? Math.max(0, company.totalRevenue) / totalRevenue : 0,
    conquered:
      company.status === 'active' && allMarketsEntered && globalRank === 1,
    nextMarkets: getEnterableWorldMarkets({
      home: company.home,
      distribution: company.distribution,
    }),
  };
}

export function worldMarketNames(markets: MarketId[]): string {
  return markets.map((market) => MARKETS[market].name).join('・');
}
