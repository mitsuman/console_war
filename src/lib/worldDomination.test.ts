import { describe, expect, it } from 'vitest';
import { MARKET_IDS } from '../sim/data';
import type { MarketId, MonthSnapshot } from '../sim/types';
import { getWorldDominationStatus } from './worldDomination';

function distribution(active: MarketId[]): Record<MarketId, number> {
  return Object.fromEntries(
    MARKET_IDS.map((market) => [market, active.includes(market) ? 60 : 0]),
  ) as Record<MarketId, number>;
}

describe('world domination status', () => {
  it('requires all markets and global firm-value leadership', () => {
    const companies = [
      {
        id: 'jp-company',
        home: 'jp',
        status: 'active',
        distribution: distribution(['jp']),
        firmValue: 100,
        totalRevenue: 50,
      },
      {
        id: 'eu-company',
        home: 'eu',
        status: 'active',
        distribution: distribution(['eu']),
        firmValue: 200,
        totalRevenue: 100,
      },
    ];
    const snapshot = { companies } as unknown as MonthSnapshot;
    const early = getWorldDominationStatus(snapshot, 'jp-company')!;
    expect(early.enteredCount).toBe(1);
    expect(early.nextMarkets).toContain('na');
    expect(early.conquered).toBe(false);

    const challenger = getWorldDominationStatus(snapshot, 'eu-company')!;
    expect(challenger.globalRank).toBe(1);

    const allDistribution = distribution(MARKET_IDS);
    const worldCompanies = [
      { ...companies[0], distribution: allDistribution, firmValue: 300, totalRevenue: 200 },
      companies[1],
    ];
    const completed = getWorldDominationStatus(
      { companies: worldCompanies } as unknown as MonthSnapshot,
      'jp-company',
    )!;
    expect(completed.enteredCount).toBe(MARKET_IDS.length);
    expect(completed.allMarketsEntered).toBe(true);
    expect(completed.globalLeader).toBe(true);
    expect(completed.conquered).toBe(true);

    const allButNotLeader = [
      { ...companies[0], distribution: allDistribution, firmValue: 50, totalRevenue: 50 },
      companies[1],
    ];
    const notLeader = getWorldDominationStatus(
      { companies: allButNotLeader } as unknown as MonthSnapshot,
      'jp-company',
    )!;
    expect(notLeader.allMarketsEntered).toBe(true);
    expect(notLeader.conquered).toBe(false);
  });
});
