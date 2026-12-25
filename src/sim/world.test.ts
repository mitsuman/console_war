import { describe, expect, it } from 'vitest';
import { MARKET_IDS } from './data';
import type { MarketId } from './types';
import {
  MARKET_CONNECTIONS,
  findWorldMarketRoute,
  getEnterableWorldMarkets,
  getWorldRouteRequirement,
} from './world';

function baseDistribution(): Record<MarketId, number> {
  return Object.fromEntries(MARKET_IDS.map((market) => [market, 0])) as Record<MarketId, number>;
}

describe('world market route network', () => {
  it('keeps connections symmetric and requires North America before Western Europe from Japan', () => {
    for (const market of MARKET_IDS) {
      for (const neighbor of MARKET_CONNECTIONS[market]) {
        expect(MARKET_CONNECTIONS[neighbor]).toContain(market);
      }
    }
    const jpCompany = {
      home: 'jp' as const,
      distribution: { ...baseDistribution(), jp: 80 },
    };
    expect(new Set(getEnterableWorldMarkets(jpCompany))).toEqual(
      new Set<MarketId>(['na', 'east_asia']),
    );
    const blocked = getWorldRouteRequirement(jpCompany, 'eu');
    expect(blocked.enterable).toBe(false);
    expect(blocked.requiredMarket).toBe('na');
    expect(findWorldMarketRoute('jp', 'eu')).toEqual(['jp', 'na', 'eu']);

    const withNorthAmerica = {
      ...jpCompany,
      distribution: { ...jpCompany.distribution, na: 70 },
    };
    expect(getEnterableWorldMarkets(withNorthAmerica)).toContain('eu');
    expect(getEnterableWorldMarkets(withNorthAmerica)).not.toContain('east_eu');
  });
});
