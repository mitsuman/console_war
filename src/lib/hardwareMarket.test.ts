import { describe, expect, it } from 'vitest';
import type { History } from '../sim/types';
import { buildHardwareMarket } from './hardwareMarket';

describe('hardware market ledger', () => {
  it('aggregates cumulative hardware sales, installed base and software sales by hardware', () => {
    const history = {
      snapshots: [
        {
          companies: [{ id: 'owner-a', name: 'A社', shortName: 'A' }],
          consoles: [
            {
              id: 'console-a',
              name: 'A機',
              ownerId: 'owner-a',
              color: '#a00',
              generation: 1,
              launchIndex: 0,
              active: true,
              lifetimeUnits: 100,
              installedBase: { jp: 60, na: 30, eu: 10 },
              month: { hardwareUnits: 2, softwareUnits: 10, softwareRevenue: 5 },
            },
          ],
        },
        {
          companies: [{ id: 'owner-a', name: 'A社', shortName: 'A' }],
          consoles: [
            {
              id: 'console-a',
              name: 'A機',
              ownerId: 'owner-a',
              color: '#a00',
              generation: 1,
              launchIndex: 0,
              active: true,
              lifetimeUnits: 100,
              installedBase: { jp: 60, na: 30, eu: 10 },
              month: { hardwareUnits: 3, softwareUnits: 20, softwareRevenue: 12 },
            },
            {
              id: 'console-b',
              name: 'B機',
              ownerId: 'owner-a',
              color: '#0a0',
              generation: 2,
              launchIndex: 1,
              active: true,
              lifetimeUnits: 50,
              installedBase: { jp: 20, na: 20, eu: 10 },
              month: { hardwareUnits: 1, softwareUnits: 7, softwareRevenue: 4 },
            },
          ],
        },
      ],
    } as unknown as History;

    const data = buildHardwareMarket(history, 1);
    expect(data.rows.map((row) => row.id)).toEqual(['console-a', 'console-b']);
    expect(data.summary).toMatchObject({
      totalSold: 150,
      installedBase: 150,
      currentHardwareUnits: 4,
      lifetimeSoftwareUnits: 37,
      lifetimeSoftwareRevenue: 21,
      currentSoftwareUnits: 27,
      currentSoftwareRevenue: 16,
    });
    expect(data.rows.find((row) => row.id === 'console-a')).toMatchObject({
      totalSold: 100,
      installedBase: 100,
      lifetimeSoftwareUnits: 30,
      lifetimeSoftwareRevenue: 17,
      currentSoftwareUnits: 20,
      currentSoftwareRevenue: 12,
    });
  });
});
