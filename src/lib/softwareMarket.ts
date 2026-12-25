import { GENRES } from '../sim/data';
import type { GenreId, History } from '../sim/types';

export interface SoftwareMarketRow {
  id: string;
  title: string;
  ownerId: string;
  ownerName: string;
  ownerColor: string;
  platformId: string;
  platformName: string;
  genre: GenreId;
  genreName: string;
  releaseIndex: number;
  active: boolean;
  isLegacy: boolean;
  isPort: boolean;
  /** 発売からの累計販売本数。開始時点の旧作を含む。 */
  totalUnits: number;
  currentUnits: number;
  /** 1986年1月以降の観測期間における小売売上。 */
  lifetimeRevenue: number;
  currentRevenue: number;
}

export interface SoftwareMarketSummary {
  totalUnits: number;
  currentUnits: number;
  lifetimeRevenue: number;
  currentRevenue: number;
  activeTitles: number;
  totalTitles: number;
}

export interface SoftwareMarketData {
  rows: SoftwareMarketRow[];
  summary: SoftwareMarketSummary;
}

/** 選択中の月までのソフト販売と、ソフト別の累計売上を集計する。 */
export function buildSoftwareMarket(history: History, index: number): SoftwareMarketData {
  const currentIndex = Math.max(0, Math.min(index, history.snapshots.length - 1));
  const current = history.snapshots[currentIndex];
  const cumulativeRevenue = new Map<string, number>();

  for (let month = 0; month <= currentIndex; month += 1) {
    for (const game of history.snapshots[month].games) {
      const retailRevenue = (game.month.units * game.price) / 100_000_000;
      cumulativeRevenue.set(game.id, (cumulativeRevenue.get(game.id) ?? 0) + retailRevenue);
    }
  }

  const rows: SoftwareMarketRow[] = current.games
    .map((game) => {
      const owner = current.companies.find((company) => company.id === game.ownerId);
      const platform =
        current.consoles.find((console) => console.id === game.platformId) ??
        current.consoleProjects.find((project) => project.consoleId === game.platformId);
      return {
        id: game.id,
        title: game.title,
        ownerId: game.ownerId,
        ownerName: owner?.shortName ?? owner?.name ?? '不明',
        ownerColor: owner?.color ?? '#888888',
        platformId: game.platformId,
        platformName: platform?.name ?? '不明なハード',
        genre: game.genre,
        genreName: GENRES[game.genre]?.name ?? game.genre,
        releaseIndex: game.releaseIndex,
        active: game.active,
        isLegacy: game.isLegacy,
        isPort: Boolean(game.isPort),
        totalUnits: game.lifetimeUnits,
        currentUnits: game.month.units,
        lifetimeRevenue: cumulativeRevenue.get(game.id) ?? 0,
        currentRevenue: (game.month.units * game.price) / 100_000_000,
      };
    })
    .sort(
      (a, b) =>
        b.totalUnits - a.totalUnits ||
        b.lifetimeRevenue - a.lifetimeRevenue ||
        a.releaseIndex - b.releaseIndex ||
        a.title.localeCompare(b.title, 'ja'),
    );

  return {
    rows,
    summary: {
      totalUnits: rows.reduce((sum, row) => sum + row.totalUnits, 0),
      currentUnits: rows.reduce((sum, row) => sum + row.currentUnits, 0),
      lifetimeRevenue: rows.reduce((sum, row) => sum + row.lifetimeRevenue, 0),
      currentRevenue: rows.reduce((sum, row) => sum + row.currentRevenue, 0),
      activeTitles: rows.filter((row) => row.active).length,
      totalTitles: rows.length,
    },
  };
}
