import { GENRES, GENRE_IDS, MARKETS, MARKET_IDS } from '../sim/data';
import { getLocalizationCost } from '../sim/engine';
import { interpolateYearly, isYearEndSeason, seasonIndex } from '../sim/time';
import type { GenreId, MarketId, MonthSnapshot } from '../sim/types';

export interface MarketGenreCondition {
  genre: GenreId;
  units: number;
  share: number;
  trend: number;
  affinity: number;
  heat: number;
}

export interface MarketConditions {
  market: MarketId;
  name: string;
  installedBase: number;
  hardwareUnits: number;
  softwareUnits: number;
  hardwareRevenue: number;
  softwareRevenue: number;
  topConsole?: {
    name: string;
    ownerName: string;
    units: number;
    share: number;
    mediaLabel: string;
  };
  topGame?: {
    title: string;
    ownerName: string;
    units: number;
    share: number;
  };
  topGenres: MarketGenreCondition[];
  trendGenres: MarketGenreCondition[];
  nextHardwareSeason: number;
  nextSoftwareSeason: number;
  nextIsYearEnd: boolean;
  localizationCosts: { small: number; medium: number; large: number };
}

export function getMarketConditions(snapshot: MonthSnapshot, market: MarketId): MarketConditions {
  const marketDef = MARKETS[market];
  const consoles = snapshot.consoles.filter((console) => console.active);
  const installedBase = consoles.reduce((sum, console) => sum + console.installedBase[market], 0);
  const hardwareUnits = consoles.reduce((sum, console) => sum + console.monthSales[market], 0);
  const hardwareRevenue = consoles.reduce(
    (sum, console) => sum + (console.monthSales[market] * console.price) / 100_000_000,
    0,
  );

  const games = snapshot.games.filter((game) => game.active);
  const softwareUnits = games.reduce((sum, game) => sum + game.month.salesByMarket[market], 0);
  const softwareRevenue = games.reduce(
    (sum, game) => sum + (game.month.salesByMarket[market] * game.price) / 100_000_000,
    0,
  );

  const topConsoleState = [...consoles].sort(
    (a, b) => b.monthSales[market] - a.monthSales[market] || b.installedBase[market] - a.installedBase[market],
  )[0];
  const topConsole =
    topConsoleState && (topConsoleState.monthSales[market] > 0 || topConsoleState.installedBase[market] > 0)
      ? {
          name: topConsoleState.name,
          ownerName:
            snapshot.companies.find((company) => company.id === topConsoleState.ownerId)?.shortName ??
            '不明',
          units: topConsoleState.monthSales[market],
          share: hardwareUnits > 0 ? topConsoleState.monthSales[market] / hardwareUnits : 0,
          mediaLabel: topConsoleState.design.media === 'cartridge'
            ? 'ROMカートリッジ'
            : topConsoleState.design.media === 'dvd'
              ? 'DVD-ROM'
              : 'CD-ROM',
        }
      : undefined;

  const topGameState = [...games].sort(
    (a, b) => b.month.salesByMarket[market] - a.month.salesByMarket[market],
  )[0];
  const topGame =
    topGameState && topGameState.month.salesByMarket[market] > 0
      ? {
          title: topGameState.title,
          ownerName:
            snapshot.companies.find((company) => company.id === topGameState.ownerId)?.shortName ??
            '不明',
          units: topGameState.month.salesByMarket[market],
          share: softwareUnits > 0 ? topGameState.month.salesByMarket[market] / softwareUnits : 0,
        }
      : undefined;

  const genreStats: MarketGenreCondition[] = GENRE_IDS.map((genre) => {
    const units = games
      .filter((game) => game.genre === genre)
      .reduce((sum, game) => sum + game.month.salesByMarket[market], 0);
    const trend = interpolateYearly(GENRES[genre].yearlyTrend, snapshot.index);
    const affinity = marketDef.genrePreference[genre];
    return {
      genre,
      units,
      share: softwareUnits > 0 ? units / softwareUnits : 0,
      trend,
      affinity,
      heat: trend * affinity,
    };
  });
  const topGenres = [...genreStats].sort(
    (a, b) => b.units - a.units || b.heat - a.heat,
  );
  const trendGenres = [...genreStats].sort((a, b) => b.heat - a.heat);
  const nextIndex = snapshot.index + 1;
  const season = seasonIndex(nextIndex);

  return {
    market,
    name: marketDef.name,
    installedBase,
    hardwareUnits,
    softwareUnits,
    hardwareRevenue,
    softwareRevenue,
    topConsole,
    topGame,
    topGenres,
    trendGenres,
    nextHardwareSeason: marketDef.seasonalityHardware[season],
    nextSoftwareSeason: marketDef.seasonalitySoftware[season],
    nextIsYearEnd: isYearEndSeason(nextIndex),
    localizationCosts: {
      small: getLocalizationCost(market, 'small'),
      medium: getLocalizationCost(market, 'medium'),
      large: getLocalizationCost(market, 'large'),
    },
  };
}

export function getMarketConditionsForAll(snapshot: MonthSnapshot): Record<MarketId, MarketConditions> {
  return Object.fromEntries(
    MARKET_IDS.map((market) => [market, getMarketConditions(snapshot, market)]),
  ) as Record<MarketId, MarketConditions>;
}
