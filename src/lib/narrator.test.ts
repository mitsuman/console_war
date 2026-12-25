import { describe, expect, it } from 'vitest';
import { runSimulation } from '../sim/engine';
import { MARKET_IDS, MARKETS } from '../sim/data';
import { buildNewspaper, getMarketStats } from './narrator';

describe('market-specific newspapers', () => {
  it('builds a separate local edition for each market with local leads and charts', () => {
    const history = runSimulation(37);
    const snapshot = history.snapshots[48];
    const papers = MARKET_IDS.map((market) => buildNewspaper(snapshot, history, market));
    const leads = new Set(papers.map((paper) => paper.lead.id));
    expect(leads.size).toBeGreaterThan(1);
    for (const paper of papers) {
      const market = paper.market;
      expect(paper.marketName).toBe(MARKETS[market].name);
      const expected = getMarketStats(snapshot, market);
      expect(paper.stats.hardwareUnits).toBe(expected.hardwareUnits);
      expect(paper.stats.softwareUnits).toBe(expected.softwareUnits);
      expect(paper.bestSellers.every((item) => item.marketUnits > 0)).toBe(true);
      for (let index = 1; index < paper.bestSellers.length; index += 1) {
        expect(paper.bestSellers[index - 1].marketUnits).toBeGreaterThanOrEqual(
          paper.bestSellers[index].marketUnits,
        );
      }
      const stories = [paper.lead, ...paper.briefs].filter((story) => story.eventId);
      for (const story of stories) {
        const event = snapshot.events.find((candidate) => candidate.id === story.eventId)!;
        const company = event.companyId
          ? snapshot.companies.find((candidate) => candidate.id === event.companyId)
          : undefined;
        const contributor = event.contributors
          .map((id) => snapshot.companies.find((candidate) => candidate.id === id))
          .find(Boolean);
        const eventMarket = event.market ?? company?.home ?? contributor?.home;
        expect(eventMarket).toBe(market);
      }
    }
    // The three editions do not merely repeat one global front page.
    expect(papers[0].stats.softwareUnits).not.toBe(papers[1].stats.softwareUnits);
    expect(new Set(papers.map((paper) => paper.stats.softwareUnits)).size).toBeGreaterThan(1);
  });
});
