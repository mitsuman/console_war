import type { History, MarketId } from '../sim/types';
import { GAMING_HOUSEHOLD_CONSOLE_LIMIT, MARKET_IDS } from '../sim/data';

export interface HardwareMarketRow {
  id: string;
  name: string;
  ownerName: string;
  color: string;
  generation: number;
  launchIndex: number;
  active: boolean;
  /** 発売からの累計販売台数（開始時点の既存普及を含む）。 */
  totalSold: number;
  /** 経年劣化と後継機への買い替えを反映した現在の実稼働台数。 */
  installedBase: number;
  currentHardwareUnits: number;
  /** 1986年1月以降の観測期間で、このハード向けに売れたソフト。 */
  lifetimeSoftwareUnits: number;
  lifetimeSoftwareRevenue: number;
  currentSoftwareUnits: number;
  currentSoftwareRevenue: number;
  systemSellerTitle?: string;
  systemSellerMomentum: number;
}

export interface HardwareMarketSummary {
  totalSold: number;
  installedBase: number;
  currentHardwareUnits: number;
  lifetimeSoftwareUnits: number;
  lifetimeSoftwareRevenue: number;
  currentSoftwareUnits: number;
  currentSoftwareRevenue: number;
}

export interface HardwareHouseholdData {
  householdsByMarket: Record<MarketId, number>;
  capacityByMarket: Record<MarketId, number>;
  activeByMarket: Record<MarketId, number>;
  discardByMarket: Record<MarketId, number>;
  lifetimeDiscardByMarket: Record<MarketId, number>;
}

export interface HardwareMarketData {
  rows: HardwareMarketRow[];
  summary: HardwareMarketSummary;
  households: HardwareHouseholdData;
}

function installedBaseTotal(console: {
  installedBase: Record<string, number>;
}): number {
  return Object.values(console.installedBase).reduce((sum, value) => sum + value, 0);
}

/** 選択中の月までのハード販売・普及台数と、ハード別のソフト販売を集計する。 */
export function buildHardwareMarket(history: History, index: number): HardwareMarketData {
  const currentIndex = Math.max(0, Math.min(index, history.snapshots.length - 1));
  const current = history.snapshots[currentIndex];
  const cumulativeSoftware = new Map<string, { units: number; revenue: number }>();
  const lifetimeDiscardByMarket = Object.fromEntries(
    MARKET_IDS.map((market) => [market, 0]),
  ) as Record<MarketId, number>;

  for (let month = 0; month <= currentIndex; month += 1) {
    const snapshot = history.snapshots[month];
    for (const market of MARKET_IDS) {
      lifetimeDiscardByMarket[market] += snapshot.market?.householdDiscardUnits?.[market] ?? 0;
    }
    for (const console of snapshot.consoles) {
      const total = cumulativeSoftware.get(console.id) ?? { units: 0, revenue: 0 };
      total.units += console.month.softwareUnits;
      total.revenue += console.month.softwareRevenue;
      cumulativeSoftware.set(console.id, total);
    }
  }

  const rows: HardwareMarketRow[] = current.consoles
    .map((console) => {
      const owner = current.companies.find((company) => company.id === console.ownerId);
      const software = cumulativeSoftware.get(console.id) ?? { units: 0, revenue: 0 };
      return {
        id: console.id,
        name: console.name,
        ownerName: owner?.shortName ?? owner?.name ?? '不明',
        color: console.color,
        generation: console.generation,
        launchIndex: console.launchIndex,
        active: console.active,
        totalSold: console.lifetimeUnits,
        installedBase: installedBaseTotal(console),
        currentHardwareUnits: console.month.hardwareUnits,
        lifetimeSoftwareUnits: software.units,
        lifetimeSoftwareRevenue: software.revenue,
        currentSoftwareUnits: console.month.softwareUnits,
        currentSoftwareRevenue: console.month.softwareRevenue,
        systemSellerTitle: console.systemSellerTitle,
        systemSellerMomentum: console.systemSellerMomentum ?? 0,
      };
    })
    .sort(
      (a, b) =>
        b.installedBase - a.installedBase ||
        b.totalSold - a.totalSold ||
        b.launchIndex - a.launchIndex ||
        a.name.localeCompare(b.name, 'ja'),
    );

  const householdsByMarket = Object.fromEntries(
    MARKET_IDS.map((market) => [market, current.gamingHouseholds?.[market] ?? 0]),
  ) as Record<MarketId, number>;
  const capacityByMarket = Object.fromEntries(
    MARKET_IDS.map((market) => [
      market,
      householdsByMarket[market] * GAMING_HOUSEHOLD_CONSOLE_LIMIT,
    ]),
  ) as Record<MarketId, number>;
  const activeByMarket = Object.fromEntries(
    MARKET_IDS.map((market) => [market, 0]),
  ) as Record<MarketId, number>;
  for (const console of current.consoles) {
    for (const market of MARKET_IDS) activeByMarket[market] += console.installedBase[market];
  }
  const discardByMarket = Object.fromEntries(
    MARKET_IDS.map((market) => [
      market,
      current.market?.householdDiscardUnits?.[market] ?? 0,
    ]),
  ) as Record<MarketId, number>;

  return {
    rows,
    summary: {
      totalSold: rows.reduce((sum, row) => sum + row.totalSold, 0),
      installedBase: rows.reduce((sum, row) => sum + row.installedBase, 0),
      currentHardwareUnits: rows.reduce((sum, row) => sum + row.currentHardwareUnits, 0),
      lifetimeSoftwareUnits: rows.reduce((sum, row) => sum + row.lifetimeSoftwareUnits, 0),
      lifetimeSoftwareRevenue: rows.reduce((sum, row) => sum + row.lifetimeSoftwareRevenue, 0),
      currentSoftwareUnits: rows.reduce((sum, row) => sum + row.currentSoftwareUnits, 0),
      currentSoftwareRevenue: rows.reduce((sum, row) => sum + row.currentSoftwareRevenue, 0),
    },
    households: {
      householdsByMarket,
      capacityByMarket,
      activeByMarket,
      discardByMarket,
      lifetimeDiscardByMarket,
    },
  };
}
