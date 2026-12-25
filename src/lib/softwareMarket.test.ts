import { describe, expect, it } from 'vitest';
import type { History } from '../sim/types';
import { buildSoftwareMarket } from './softwareMarket';

describe('software market ledger', () => {
  it('aggregates cumulative software sales, observed revenue and current sales by title', () => {
    const history = {
      snapshots: [
        {
          companies: [
            { id: 'owner-a', name: 'A社', shortName: 'A', color: '#a00' },
            { id: 'owner-b', name: 'B社', shortName: 'B', color: '#00a' },
          ],
          consoles: [
            { id: 'console-a', name: 'A機', ownerId: 'owner-a' },
            { id: 'console-b', name: 'B機', ownerId: 'owner-b' },
          ],
          consoleProjects: [],
          games: [
            {
              id: 'game-a',
              title: 'Aタイトル',
              ownerId: 'owner-a',
              platformId: 'console-a',
              genre: 'action',
              releaseIndex: -6,
              quality: 70,
              price: 5800,
              active: true,
              isLegacy: true,
              isPort: false,
              lifetimeUnits: 1000,
              month: { units: 10 },
            },
            {
              id: 'game-b',
              title: 'Bタイトル',
              ownerId: 'owner-b',
              platformId: 'console-b',
              genre: 'rpg',
              releaseIndex: -2,
              quality: 65,
              price: 6800,
              active: true,
              isLegacy: false,
              isPort: false,
              lifetimeUnits: 200,
              month: { units: 4 },
            },
          ],
        },
        {
          companies: [
            { id: 'owner-a', name: 'A社', shortName: 'A', color: '#a00' },
            { id: 'owner-b', name: 'B社', shortName: 'B', color: '#00a' },
          ],
          consoles: [
            { id: 'console-a', name: 'A機', ownerId: 'owner-a' },
            { id: 'console-b', name: 'B機', ownerId: 'owner-b' },
          ],
          consoleProjects: [],
          games: [
            {
              id: 'game-a',
              title: 'Aタイトル',
              ownerId: 'owner-a',
              platformId: 'console-a',
              genre: 'action',
              releaseIndex: -6,
              quality: 70,
              price: 5800,
              active: true,
              isLegacy: true,
              isPort: false,
              lifetimeUnits: 1010,
              month: { units: 20 },
            },
            {
              id: 'game-b',
              title: 'Bタイトル',
              ownerId: 'owner-b',
              platformId: 'console-b',
              genre: 'rpg',
              releaseIndex: -2,
              quality: 65,
              price: 6800,
              active: true,
              isLegacy: false,
              isPort: false,
              lifetimeUnits: 204,
              month: { units: 5 },
            },
          ],
        },
      ],
    } as unknown as History;

    const data = buildSoftwareMarket(history, 1);
    expect(data.rows.map((row) => row.id)).toEqual(['game-a', 'game-b']);
    expect(data.summary).toMatchObject({
      totalUnits: 1214,
      currentUnits: 25,
      lifetimeRevenue: 0.002352,
      currentRevenue: 0.0015,
      activeTitles: 2,
      totalTitles: 2,
    });
    expect(data.rows.find((row) => row.id === 'game-a')).toMatchObject({
      ownerName: 'A',
      platformName: 'A機',
      totalUnits: 1010,
      currentUnits: 20,
      lifetimeRevenue: 0.00174,
      currentRevenue: 0.00116,
    });
  });
});
