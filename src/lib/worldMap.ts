import { GAMING_HOUSEHOLD_CONSOLE_LIMIT, MARKETS, MARKET_IDS } from '../sim/data';
import { getMarketStats } from './narrator';
import { MARKET_CONNECTIONS } from '../sim/world';
import type { MarketId, MonthSnapshot } from '../sim/types';

export interface WorldPlatformLeader {
  name: string;
  ownerName: string;
  color: string;
  installedBase: number;
  share: number;
}

export interface WorldGameLeader {
  title: string;
  ownerName: string;
  units: number;
}

export interface WorldMarketSummary {
  market: MarketId;
  name: string;
  shortName: string;
  nameEn: string;
  households: number;
  capacity: number;
  activeConsoles: number;
  householdAverage: number;
  topPlatform?: WorldPlatformLeader;
  topGame?: WorldGameLeader;
  hardwareUnits: number;
  hardwareRevenue: number;
  softwareUnits: number;
  softwareRevenue: number;
  companyCount: number;
  hardwareCompanyCount: number;
  softwareCompanyCount: number;
  connections: MarketId[];
}

export interface WorldMapData {
  summaries: WorldMarketSummary[];
  totalHouseholds: number;
  totalCapacity: number;
  totalActiveConsoles: number;
  totalCompanies: number;
  totalHardwareCompanies: number;
  totalSoftwareCompanies: number;
  totalHardwareUnits: number;
  totalSoftwareUnits: number;
  totalSoftwareRevenue: number;
}

export function buildWorldMapData(snapshot: MonthSnapshot): WorldMapData {
  const summaries = MARKET_IDS.map((market) => {
    const stats = getMarketStats(snapshot, market);
    const installedBase = snapshot.consoles.reduce(
      (sum, console) => sum + (console.installedBase[market] ?? 0),
      0,
    );
    const topConsole = [...snapshot.consoles]
      .filter((console) => (console.installedBase[market] ?? 0) > 0)
      .sort(
        (a, b) =>
          (b.installedBase[market] ?? 0) - (a.installedBase[market] ?? 0) ||
          a.name.localeCompare(b.name, 'ja'),
      )[0];
    const topConsoleOwner = topConsole
      ? snapshot.companies.find((company) => company.id === topConsole.ownerId)
      : undefined;
    const topGameState = [...snapshot.games]
      .filter((game) => game.active && (game.month.salesByMarket[market] ?? 0) > 0)
      .sort(
        (a, b) =>
          (b.month.salesByMarket[market] ?? 0) - (a.month.salesByMarket[market] ?? 0) ||
          a.title.localeCompare(b.title, 'ja'),
      )[0];
    const topGameOwner = topGameState
      ? snapshot.companies.find((company) => company.id === topGameState.ownerId)
      : undefined;
    const companies = snapshot.companies.filter(
      (company) => company.status === 'active' && company.home === market,
    );
    const households = snapshot.gamingHouseholds?.[market] ?? 0;
    const hardwareCompanyCount = companies.filter(
      (company) => company.kind === 'hardware',
    ).length;
    return {
      market,
      name: MARKETS[market].name,
      shortName: MARKETS[market].shortName,
      nameEn: MARKETS[market].nameEn,
      households,
      capacity: households * GAMING_HOUSEHOLD_CONSOLE_LIMIT,
      activeConsoles: installedBase,
      householdAverage: households > 0 ? installedBase / households : 0,
      topPlatform: topConsole
        ? {
            name: topConsole.name,
            ownerName: topConsoleOwner?.shortName ?? '不明',
            color: topConsole.color,
            installedBase: topConsole.installedBase[market] ?? 0,
            share: installedBase > 0 ? (topConsole.installedBase[market] ?? 0) / installedBase : 0,
          }
        : undefined,
      topGame: topGameState
        ? {
            title: topGameState.title,
            ownerName: topGameOwner?.shortName ?? '不明',
            units: topGameState.month.salesByMarket[market] ?? 0,
          }
        : undefined,
      hardwareUnits: stats.hardwareUnits,
      hardwareRevenue: stats.hardwareRevenue,
      softwareUnits: stats.softwareUnits,
      softwareRevenue: stats.softwareRevenue,
      companyCount: companies.length,
      hardwareCompanyCount,
      softwareCompanyCount: companies.length - hardwareCompanyCount,
      connections: MARKET_CONNECTIONS[market],
    } satisfies WorldMarketSummary;
  });

  return {
    summaries,
    totalHouseholds: summaries.reduce((sum, item) => sum + item.households, 0),
    totalCapacity: summaries.reduce((sum, item) => sum + item.capacity, 0),
    totalActiveConsoles: summaries.reduce((sum, item) => sum + item.activeConsoles, 0),
    totalCompanies: summaries.reduce((sum, item) => sum + item.companyCount, 0),
    totalHardwareCompanies: summaries.reduce(
      (sum, item) => sum + item.hardwareCompanyCount,
      0,
    ),
    totalSoftwareCompanies: summaries.reduce(
      (sum, item) => sum + item.softwareCompanyCount,
      0,
    ),
    totalHardwareUnits: summaries.reduce((sum, item) => sum + item.hardwareUnits, 0),
    totalSoftwareUnits: summaries.reduce((sum, item) => sum + item.softwareUnits, 0),
    totalSoftwareRevenue: summaries.reduce((sum, item) => sum + item.softwareRevenue, 0),
  };
}
