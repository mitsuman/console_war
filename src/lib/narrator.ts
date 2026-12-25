import { GENRES, GENRE_IDS, MARKETS, isCdMedia, isDvdMedia } from '../sim/data';
import type {
  CompanyState,
  ConsoleState,
  EventKind,
  EventTone,
  GameState,
  History,
  MarketId,
  MonthSnapshot,
  SimEvent,
} from '../sim/types';
import { dateLabel } from '../sim/time';
import {
  formatOku,
  formatPercent,
  formatSignedPercent,
  formatUnits,
} from './format';

const EVENT_KICKERS: Record<EventKind, string> = {
  console_launch: 'ハード速報',
  console_announcement: 'ハード発表',
  console_rumor: 'ウワサ',
  console_development: '開発',
  hardware_entry: '業界再編',
  console_retire: 'ハード',
  price_cut: '価格戦略',
  game_release: '新作',
  port_release: '移植',
  hit: 'ヒット',
  million: 'ミリオン',
  sequel: '続編',
  market: '市場リポート',
  genre: 'トレンド',
  company_entry: '新規参入',
  market_entry: '海外進出',
  breakout: '大ヒット',
  platform_deal: '販売契約',
  platform_offer: '契約提案',
  bankruptcy: '経営破綻',
};

export interface NewsStory {
  id: string;
  headline: string;
  deck: string;
  body?: string;
  kicker: string;
  tone: EventTone;
  source: 'event' | 'editorial';
  eventId?: string;
  companyId?: string;
  consoleId?: string;
  importance: number;
}

export interface GameListItem {
  game: GameState;
  platformName: string;
  ownerName: string;
  ownerColor: string;
  genreName: string;
  /** この市場での今月の販売本数。 */
  marketUnits: number;
}

export interface MarketStats {
  hardwareUnits: number;
  softwareUnits: number;
  hardwareRevenue: number;
  softwareRevenue: number;
  cdHardwareUnits: number;
  dvdHardwareUnits: number;
  cdHardwareShare: number;
  dvdHardwareShare: number;
}

export interface NewspaperData {
  market: MarketId;
  marketName: string;
  stats: MarketStats;
  lead: NewsStory;
  briefs: NewsStory[];
  bestSellers: GameListItem[];
  newReleases: GameListItem[];
  topGenreName?: string;
}

function platformNameFor(snapshot: MonthSnapshot, platformId: string): string {
  return (
    snapshot.consoles.find((console) => console.id === platformId)?.name ??
    snapshot.consoleProjects.find((project) => project.consoleId === platformId)?.name ??
    '不明なハード'
  );
}

function ownerFor(snapshot: MonthSnapshot, ownerId: string): CompanyState | undefined {
  return snapshot.companies.find((company) => company.id === ownerId);
}

export function getMarketStats(snapshot: MonthSnapshot, market: MarketId): MarketStats {
  let hardwareUnits = 0;
  let hardwareRevenue = 0;
  let cdHardwareUnits = 0;
  let dvdHardwareUnits = 0;
  for (const console of snapshot.consoles) {
    const units = console.monthSales[market] ?? 0;
    hardwareUnits += units;
    hardwareRevenue += (units * console.price) / 100_000_000;
    if (isCdMedia(console.media)) cdHardwareUnits += units;
    if (isDvdMedia(console.media)) dvdHardwareUnits += units;
  }
  let softwareUnits = 0;
  let softwareRevenue = 0;
  for (const game of snapshot.games) {
    const units = game.month.salesByMarket[market] ?? 0;
    softwareUnits += units;
    softwareRevenue += (units * game.price) / 100_000_000;
  }
  return {
    hardwareUnits,
    softwareUnits,
    hardwareRevenue,
    softwareRevenue,
    cdHardwareUnits,
    dvdHardwareUnits,
    cdHardwareShare: hardwareUnits > 0 ? cdHardwareUnits / hardwareUnits : 0,
    dvdHardwareShare: hardwareUnits > 0 ? dvdHardwareUnits / hardwareUnits : 0,
  };
}

function toGameListItem(snapshot: MonthSnapshot, game: GameState, market: MarketId): GameListItem {
  const owner = ownerFor(snapshot, game.ownerId);
  return {
    game,
    platformName: platformNameFor(snapshot, game.platformId),
    ownerName: owner?.shortName ?? '不明',
    ownerColor: owner?.color ?? '#777',
    genreName: GENRES[game.genre].name,
    marketUnits: game.month.salesByMarket[market] ?? 0,
  };
}

function eventToStory(event: SimEvent): NewsStory {
  return {
    id: event.id,
    headline: event.headline,
    deck: event.deck,
    body: event.body,
    kicker: EVENT_KICKERS[event.kind],
    tone: event.tone,
    source: 'event',
    eventId: event.id,
    companyId: event.companyId,
    consoleId: event.consoleId,
    importance: event.importance,
  };
}

function hardwareLineCompanyCount(snapshot: MonthSnapshot, market: MarketId): number {
  return snapshot.companies.filter(
    (company) =>
      company.status === 'active' &&
      company.home === market &&
      (company.hardwareDevelopmentLines?.length ?? 0) > 0,
  ).length;
}

function topGameOfMonth(snapshot: MonthSnapshot, market: MarketId): GameState | undefined {
  return [...snapshot.games]
    .filter((game) => game.active && (game.month.salesByMarket[market] ?? 0) > 0)
    .sort((a, b) => b.month.salesByMarket[market] - a.month.salesByMarket[market])[0];
}

function topGenreOfMonth(
  snapshot: MonthSnapshot,
  market: MarketId,
): { id: string; units: number } | undefined {
  const ranked = GENRE_IDS.map((genre) => ({
    id: genre,
    units: snapshot.games
      .filter((game) => game.genre === genre)
      .reduce((sum, game) => sum + (game.month.salesByMarket[market] ?? 0), 0),
  })).sort((a, b) => b.units - a.units);
  return ranked.find((item) => item.units > 0);
}

function topConsoleOfMonth(snapshot: MonthSnapshot, market: MarketId): ConsoleState | undefined {
  return [...snapshot.consoles]
    .filter((console) => (console.monthSales[market] ?? 0) > 0)
    .sort((a, b) => b.monthSales[market] - a.monthSales[market])[0];
}

function previousMonth(history: History, snapshot: MonthSnapshot): MonthSnapshot | undefined {
  return snapshot.index > 0 ? history.snapshots[snapshot.index - 1] : undefined;
}

function sameMonthLastYear(history: History, snapshot: MonthSnapshot): MonthSnapshot | undefined {
  return snapshot.index >= 12 ? history.snapshots[snapshot.index - 12] : undefined;
}

function growth(current: number, previous: number): number | undefined {
  if (previous <= 0) return undefined;
  return (current / previous - 1) * 100;
}

function editorialFor(
  snapshot: MonthSnapshot,
  history: History,
  market: MarketId,
  stats: MarketStats,
): NewsStory {
  const marketName = MARKETS[market].name;
  const topGame = topGameOfMonth(snapshot, market);
  const topGenre = topGenreOfMonth(snapshot, market);
  const topConsole = topConsoleOfMonth(snapshot, market);
  const topGameItem = topGame ? toGameListItem(snapshot, topGame, market) : undefined;
  const prev = previousMonth(history, snapshot);
  const lastYear = sameMonthLastYear(history, snapshot);
  const softwareGrowth = prev
    ? growth(stats.softwareUnits, getMarketStats(prev, market).softwareUnits)
    : undefined;
  const yearlyGrowth = lastYear
    ? growth(stats.softwareUnits, getMarketStats(lastYear, market).softwareUnits)
    : undefined;
  const topGenreShare =
    topGenre && stats.softwareUnits > 0 ? topGenre.units / stats.softwareUnits : 0;
  const nearEntry = hardwareLineCompanyCount(snapshot, market);
  const variant = snapshot.index % 5;
  const cdShare = stats.cdHardwareShare;
  const dvdShare = stats.dvdHardwareShare;
  const discShare = cdShare + dvdShare;
  const mediaMix = `CD ${formatPercent(cdShare)} / DVD ${formatPercent(dvdShare)}`;
  const marketLabel = `${marketName}市場`;

  if ((snapshot.month === 12 || snapshot.month === 1) && topGame && topGameItem) {
    const isDecember = snapshot.month === 12;
    return {
      id: `editorial-${market}-${snapshot.index}`,
      headline: `${marketLabel}の${isDecember ? '年末商戦' : '正月商戦'}、${topGameItem.game.title}が首位`,
      deck: `${marketName}の${isDecember ? '12月' : '1月'}のソフト販売は${formatUnits(stats.softwareUnits, '本')}。${topGameItem.ownerName}の${topGameItem.genreName}が${formatUnits(topGameItem.marketUnits, '本')}を記録した。${yearlyGrowth !== undefined ? `前年同月比は${formatSignedPercent(yearlyGrowth)}。` : ''}`,
      kicker: isDecember ? '年末特集' : '正月特集',
      tone: 'positive',
      source: 'editorial',
      importance: 2,
    };
  }

  if (variant === 0 && topGame && topGameItem) {
    return {
      id: `editorial-${market}-${snapshot.index}`,
      headline: `${marketLabel}の首位は「${topGameItem.game.title}」`,
      deck: `今月の販売は${formatUnits(topGameItem.marketUnits, '本')}。市場全体は${formatUnits(stats.softwareUnits, '本')}${softwareGrowth !== undefined ? `（前月比${formatSignedPercent(softwareGrowth)}）` : ''}。累計は${formatUnits(topGame.lifetimeUnits, '本')}に達した。`,
      kicker: '市場リポート',
      tone: 'neutral',
      source: 'editorial',
      importance: 2,
    };
  }

  if (variant === 1 && topConsole) {
    const share = stats.hardwareUnits > 0 ? topConsole.monthSales[market] / stats.hardwareUnits : 0;
    return {
      id: `editorial-${market}-${snapshot.index}`,
      headline: `${marketLabel}のハード首位は${topConsole.name}`,
      deck: `月間販売は${formatUnits(topConsole.monthSales[market], '台')}、シェア${formatPercent(share)}。記録メディア比率は${mediaMix}。累計普及台数は${formatUnits(topConsole.installedBase[market], '台')}。`,
      kicker: 'ハード戦線',
      tone: 'neutral',
      source: 'editorial',
      importance: 2,
    };
  }

  if (variant === 2 && discShare > 0) {
    const dvdLeads = dvdShare > cdShare;
    return {
      id: `editorial-${market}-${snapshot.index}`,
      headline: dvdLeads
        ? `${marketLabel}、DVD機比率${formatPercent(dvdShare)}`
        : `${marketLabel}、CD機比率${formatPercent(cdShare)}`,
      deck: `今月のハード販売は${formatUnits(stats.hardwareUnits, '台')}。${mediaMix}。${dvdLeads ? 'DVD-ROMを前提にした大型ソフトの設計が、開発費とヒットの作り方を変えつつある。' : 'CD-ROMを前提にしたソフト設計が、開発費とヒットの作り方を変えつつある。'}`,
      kicker: '特集',
      tone: 'drama',
      source: 'editorial',
      importance: 2,
    };
  }

  if (variant === 2 && topGenre) {
    return {
      id: `editorial-${market}-${snapshot.index}`,
      headline: `${marketLabel}、${GENRES[topGenre.id as keyof typeof GENRES].name}が牽引`,
      deck: `今月のソフト販売${formatUnits(stats.softwareUnits, '本')}のうち、${formatPercent(topGenreShare)}を${GENRES[topGenre.id as keyof typeof GENRES].name}が占めた。`,
      kicker: 'トレンド',
      tone: 'neutral',
      source: 'editorial',
      importance: 2,
    };
  }

  if (variant === 3 && topGenre) {
    return {
      id: `editorial-${market}-${snapshot.index}`,
      headline: `${marketLabel}、${GENRES[topGenre.id as keyof typeof GENRES].name}がジャンル首位`,
      deck: `ジャンル別販売で${GENRES[topGenre.id as keyof typeof GENRES].name}がトップ。${topGenreShare > 0.25 ? '市場の四分の一を超える存在感。' : '各ジャンルが拮抗するなかでの首位。'}ハード首位は${topConsole?.name ?? '──'}。`,
      kicker: 'トレンド',
      tone: 'neutral',
      source: 'editorial',
      importance: 2,
    };
  }

  if (nearEntry > 0) {
    return {
      id: `editorial-${market}-${snapshot.index}`,
      headline: `${marketLabel}、ソフト会社のハード挑戦`,
      deck: `${marketName}のソフト会社では、ハード開発ラインを開設して家庭用ゲーム機市場への挑戦を準備する動きが出ている。現時点で${marketName}本拠のハード開発ライン開設企業は${nearEntry}社。`,
      kicker: '特集',
      tone: 'drama',
      source: 'editorial',
      importance: 2,
    };
  }

  const dvdLeads = dvdShare > cdShare && dvdShare > 0;
  return {
    id: `editorial-${market}-${snapshot.index}`,
    headline: discShare > 0
      ? dvdLeads
        ? `${marketLabel}、DVD-ROMの時代へ`
        : `${marketLabel}、ディスク機の時代へ`
      : `${marketLabel}、ROMカートリッジ機の時代`,
    deck: `${marketName}の今月のハード販売は${formatUnits(stats.hardwareUnits, '台')}、ソフトは${formatUnits(stats.softwareUnits, '本')}。${mediaMix}。${discShare > 0 ? `${dvdLeads ? 'DVD-ROM' : 'CD-ROM'}を前提にしたソフト設計が、開発費とヒットの作り方を変えつつある。` : '次世代の記録メディアを模索する動きが静かに進んでいる。'}`,
    kicker: '市場リポート',
    tone: 'neutral',
    source: 'editorial',
    importance: 2,
  };
}

function eventMarket(snapshot: MonthSnapshot, event: SimEvent): MarketId | undefined {
  if (event.market) return event.market;
  if (event.companyId) {
    const company = ownerFor(snapshot, event.companyId);
    if (company) return company.home;
  }
  if (event.consoleId) {
    const console =
      snapshot.consoles.find((item) => item.id === event.consoleId) ??
      snapshot.consoleProjects.find((item) => item.consoleId === event.consoleId);
    if (console) {
      const owner = ownerFor(snapshot, console.ownerId);
      if (owner) return owner.home;
    }
  }
  for (const contributor of event.contributors) {
    const company = ownerFor(snapshot, contributor);
    if (company) return company.home;
  }
  return undefined;
}

function pickLeadEvent(events: SimEvent[]): SimEvent | undefined {
  const sorted = [...events].sort((a, b) => b.importance - a.importance);
  const major = sorted.find((event) => event.importance >= 3);
  if (major) return major;
  const candidates = sorted
    .filter((event) => event.kind !== 'market')
    .sort((a, b) => leadPreference(b) - leadPreference(a));
  return candidates[0];
}

function leadPreference(event: SimEvent): number {
  switch (event.kind) {
    case 'breakout':
      return 6;
    case 'game_release':
    case 'sequel':
    case 'port_release':
      return 5;
    case 'console_rumor':
      return 4;
    case 'console_retire':
      return 3;
    case 'hit':
    case 'price_cut':
    case 'market_entry':
      return 2;
    case 'company_entry':
      return 3;
    default:
      return 1;
  }
}

export function buildNewspaper(
  snapshot: MonthSnapshot,
  history: History,
  market: MarketId,
): NewspaperData {
  const stats = getMarketStats(snapshot, market);
  const localEvents = snapshot.events.filter((event) => eventMarket(snapshot, event) === market);
  const leadEvent = pickLeadEvent(localEvents);
  const lead = leadEvent ? eventToStory(leadEvent) : editorialFor(snapshot, history, market, stats);
  const briefs = localEvents
    .filter((event) => event.id !== leadEvent?.id)
    .sort((a, b) => b.importance - a.importance)
    .slice(0, 4)
    .map(eventToStory);
  const bestSellers = [...snapshot.games]
    .filter((game) => game.active && (game.month.salesByMarket[market] ?? 0) > 0)
    .sort((a, b) => b.month.salesByMarket[market] - a.month.salesByMarket[market])
    .slice(0, 5)
    .map((game) => toGameListItem(snapshot, game, market));
  const newReleases = [...snapshot.games]
    .filter(
      (game) =>
        !game.isLegacy &&
        game.releaseIndex === snapshot.index &&
        (ownerFor(snapshot, game.ownerId)?.home === market ||
          (game.month.salesByMarket[market] ?? 0) > 0),
    )
    .sort((a, b) => b.quality + b.marketingBudget - (a.quality + a.marketingBudget))
    .slice(0, 6)
    .map((game) => toGameListItem(snapshot, game, market));
  const topGenre = topGenreOfMonth(snapshot, market);

  return {
    market,
    marketName: MARKETS[market].name,
    stats,
    lead,
    briefs,
    bestSellers,
    newReleases,
    topGenreName: topGenre ? GENRES[topGenre.id as keyof typeof GENRES].name : undefined,
  };
}

export function marketCommentary(snapshot: MonthSnapshot, market: MarketId): string {
  const stats = getMarketStats(snapshot, market);
  const topGame = topGameOfMonth(snapshot, market);
  const topConsole = topConsoleOfMonth(snapshot, market);
  const parts: string[] = [];
  if (topConsole) {
    parts.push(
      `ハードは${topConsole.name}が月間${formatUnits(topConsole.monthSales[market], '台')}で首位。`,
    );
  }
  parts.push(
    `記録メディア比率はCD ${formatPercent(stats.cdHardwareShare)} / DVD ${formatPercent(stats.dvdHardwareShare)}。`,
  );
  if (topGame) {
    parts.push(
      `ソフト首位は「${topGame.title}」、今月${formatUnits(topGame.month.salesByMarket[market] ?? 0, '本')}。`,
    );
  }
  parts.push(`ソフト市場の小売規模は${formatOku(stats.softwareRevenue, 0)}。`);
  return parts.join(' ');
}

export const MARKET_LABELS = Object.fromEntries(
  (Object.keys(MARKETS) as MarketId[]).map((market) => [market, MARKETS[market].shortName]),
) as Record<MarketId, string>;

export function storyDateLabel(monthIndex: number): string {
  return dateLabel(monthIndex);
}
