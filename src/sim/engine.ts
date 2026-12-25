import {
  COMPANY_SEEDS,
  CONSOLE_BOM_SCALE,
  CONSOLE_COLORS,
  CONSOLE_NAMES,
  CPU_PARTS,
  GENRES,
  GENRE_IDS,
  GAMING_HOUSEHOLDS_BY_MARKET,
  GAMING_HOUSEHOLD_CONSOLE_LIMIT,
  MARKET_HUE_OFFSETS,
  HARDWARE_CYCLE_BY_YEAR,
  INITIAL_CONSOLE_PROJECTS,
  MEDIA_AVAILABLE_FROM,
  isCdMedia,
  isDvdMedia,
  isMediaAvailable,
  INITIAL_GAME_PROJECTS,
  LEGACY_CONSOLES,
  LEGACY_GAMES,
  MARKETS,
  MARKET_IDS,
  MEDIA_PARTS,
  SERIES_SUFFIXES,
  STARTUP_NAME_PREFIXES,
  STARTUP_NAME_SUFFIXES,
  THREE_D_ADOPTION_BY_YEAR,
  TITLE_PREFIXES,
  TITLE_SUFFIXES,
  VIDEO_PARTS,
  RAM_PARTS,
  computeConsoleBom,
  computeConsoleDevMonths,
  computeConsoleRndBudget,
  computeConsoleSpecs,
  type CompanySeedData,
} from './data';
import { Rng } from './rng';
import {
  getEnterableWorldMarkets,
  getWorldRouteRequirement,
} from './world';
import {
  FX_HEDGE_COST,
  FX_HEDGE_MONTHS,
  SOURCING_SPECS,
  TRADE_MODE_OPTIONS,
  getEffectiveFxCostIndex,
  getForeignMarkets,
  getFxCostIndex,
  getTradeDemandFactor,
  getTradeFeeRate,
  getTradeMonthlyFixed,
  getTradeSetupCost,
} from './trade';
import {
  SIMULATION_MONTHS,
  START_MONTH,
  END_YEAR,
  SIMULATION_YEARS,
  START_YEAR,
  dateLabel,
  interpolateYearly,
  monthOf,
  seasonIndex,
  yearOf,
} from './time';
import type {
  CompanyKind,
  CompanyState,
  ConsoleDesign,
  ConsolePlan,
  ConsoleProjectState,
  ConsoleSpecs,
  ConsoleState,
  DevelopmentLineState,
  EventImportance,
  EventKind,
  EventTone,
  GamePlan,
  GameProjectState,
  GameState,
  HardwareDevelopmentLineState,
  HardwareProductionLineCapacity,
  HardwareProductionLineOperation,
  HardwareProductionLineState,
  GenreId,
  History,
  ManagementAdvanceResult,
  ManagementCommand,
  ManagementCommandResult,
  ManagementDifficulty,
  ManagementRoomAdvanceResult,
  MarketId,
  MarketLaunchMode,
  MarketSummary,
  MarketingLevel,
  MediaId,
  MonthSnapshot,
  PlatformContractMethod,
  PlatformContractOffer,
  PlatformExclusivityContract,
  PortPlan,
  PlayerConsolePreview,
  PlayerGamePreview,
  PlayerPortPreview,
  PromotionTier,
  Scale,
  SequelChoice,
  SimEvent,
  SourcingMode,
  TradeMode,
} from './types';

const GAME_WHOLESALE_FACTOR = 0.55;
const CONSOLE_WHOLESALE_FACTOR = 0.82;
const DISC_COST = 420;
export const BANK_INTEREST_RATE_MONTHLY = 0.006;
const CATALOG_SHARE = 0.32;

/** 経営モード：1か月に使える経営アクション数。 */
export const ACTIONS_PER_MONTH = 3;

export const MAX_DEVELOPMENT_LINES = 8;
export const MIN_DEVELOPMENT_LINES = 1;
export const DEVELOPMENT_LINE_OPEN_COST = 8;
export const DEVELOPMENT_LINE_CLOSE_COST = 1.5;
export const DEVELOPMENT_LINE_MAINTENANCE = 0.15;

/** ハード開発ライン。ハードを作る場合は先に1本開設する。 */
export const MAX_HARDWARE_LINES = 1;
export const MIN_HARDWARE_LINES = 0;
export const HARDWARE_LINE_OPEN_COST = 20;
/** COMがハード開発ラインを開設・本体開発へ踏み出す前に確保する手元資金の目安（AIの判断）。 */
export const AI_HARDWARE_ENTRY_CASH_RESERVE = 200;
/** COMが研究開発費を支払ったあとに残しておく運転資金の目安。 */
export const AI_HARDWARE_PROJECT_CASH_RESERVE = 100;
export const HARDWARE_LINE_CLOSE_COST = 4;
export const HARDWARE_LINE_MAINTENANCE = 0.4;

/** ハードの生産ライン。月産台数ごとに容量と費用が異なる。 */
export const HARDWARE_PRODUCTION_LINE_CAPACITIES: HardwareProductionLineCapacity[] = [
  10_000,
  30_000,
  100_000,
];
export const HARDWARE_PRODUCTION_LINE_OPEN_COSTS: Record<HardwareProductionLineCapacity, number> = {
  10_000: 5,
  30_000: 12,
  100_000: 35,
};
/** 休止中のラインも含めて毎月かかる固定費。 */
export const HARDWARE_PRODUCTION_LINE_MAINTENANCE: Record<
  HardwareProductionLineCapacity,
  number
> = {
  10_000: 0.1,
  30_000: 0.25,
  100_000: 0.7,
};

/** 生産ラインの時代倍率。3D期以降は設備・量産立ち上げが高騰する。 */
function hardwareProductionLineEraMultiplier(monthIndex: number): number {
  return interpolateYearly(
    [
      1.0, 1.0, 1.05, 1.1, 1.2, 1.3, 1.45, 1.6, 1.8, 2.0, 2.2, 2.4, 2.6, 2.8, 3.0,
      3.2, 3.4, 3.6, 3.8, 4.0, 4.1, 4.2, 4.3, 4.4, 4.5,
    ],
    Math.max(0, monthIndex),
  );
}

export function getHardwareProductionLineOpenCost(
  capacity: HardwareProductionLineCapacity,
  monthIndex: number,
): number {
  return Math.round(HARDWARE_PRODUCTION_LINE_OPEN_COSTS[capacity] * hardwareProductionLineEraMultiplier(monthIndex) * 10) / 10;
}

export function getHardwareProductionLineMaintenanceCost(
  capacity: HardwareProductionLineCapacity,
  builtIndex: number,
): number {
  return Math.round(HARDWARE_PRODUCTION_LINE_MAINTENANCE[capacity] * hardwareProductionLineEraMultiplier(builtIndex) * 100) / 100;
}

/** 全社共通の基本維持費。いったん0にして、開発ライン固定費だけを残す。 */
const BASE_COMPANY_SGA = 0;
/** ソフト開発力に応じて加算する基本維持費。いったん0。 */
const SOFTWARE_STRENGTH_SGA_FACTOR = 0;
/** ハード事業の固定費（基本部分）。いったん0。 */
const HARDWARE_BUSINESS_SGA_BASE = 0;
/** ハード事業の固定費（ブランド比例部分）。いったん0。 */
const HARDWARE_BUSINESS_SGA_BRAND_FACTOR = 0;
/** ハード事業の固定費（稼働中の自社ハード1台あたり）。いったん0。 */
const HARDWARE_BUSINESS_SGA_PER_ACTIVE_CONSOLE = 0;
/** ハード事業の固定費（開発中の本体1件あたり）。いったん0。 */
const HARDWARE_BUSINESS_SGA_PER_ACTIVE_PROJECT = 0;

/** 新会社の参入: 各市場で毎月10%の確率で弱小ソフト会社が起業する。 */
export const MONTHLY_STARTUP_CHANCE_PER_MARKET = 0.1;

/** 業界全体の純利益率に応じて、月次の新規起業確率を調整する。 */
export function startupChanceForIndustryMargin(margin: number): number {
  if (margin < 0) {
    return MONTHLY_STARTUP_CHANCE_PER_MARKET * clamp(0.9 + margin * 3, 0.1, 0.9);
  }
  return MONTHLY_STARTUP_CHANCE_PER_MARKET * clamp(1 + margin * 3, 1, 2.2);
}

/** 小さい市場では起業頻度も低くし、日本・北米・西欧州に企業が集まる初期構造を保つ。 */
export function startupChanceForMarket(market: MarketId, margin: number): number {
  const marketScale = clamp(
    MARKETS[market].baseHardwareBuyers / MARKETS.jp.baseHardwareBuyers,
    0.15,
    1,
  );
  return startupChanceForIndustryMargin(margin) * marketScale;
}
/** 各市場で複数社が競えるよう、需要と初期普及台数を調整する市場別係数。 */
const MARKET_DEMAND_MULTIPLIER: Record<MarketId, number> = {
  jp: 1.5,
  na: 1.0,
  eu: 1.2,
  east_eu: 1.2,
  china: 1.3,
  east_asia: 1.25,
  india: 1.15,
  russia: 1.18,
  middle_east: 1.12,
  africa: 1.08,
  south_america: 1.2,
};
/** 開発当初は誰も海外展開しない。COMの海外進出はこの年から徐々に始まる。 */
export const AI_OVERSEAS_EXPANSION_START_YEAR = 1988;
/** 新規IPが発売時にブレイクする確率。 */
export const NEW_IP_BREAKOUT_CHANCE = 0.03;

export const PROMOTION_COSTS: Record<PromotionTier, number> = {
  light: 1.5,
  standard: 3,
  heavy: 6,
};

const PLAYER_GAME_DEV_MONTHS: Record<Scale, number> = {
  small: 7,
  medium: 14,
  large: 20,
};

const PLAYER_GAME_BUDGETS: Record<Scale, number> = {
  small: 1.9,
  medium: 4.8,
  large: 10.5,
};

/** 既存タイトルの移植。原作の規模を引き継ぎ、新作より短い期間・低い開発費で作る。 */
export const PORT_GAME_DEV_MONTHS: Record<Scale, number> = {
  small: 4,
  medium: 8,
  large: 12,
};

export const PORT_GAME_BUDGETS: Record<Scale, number> = {
  small: 1.1,
  medium: 2.8,
  large: 6.0,
};

const LOCALIZATION_COST_BY_SCALE: Record<Scale, number> = {
  small: 0.45,
  medium: 0.8,
  large: 1.25,
};

/** 現地化せずそのまま輸出した場合の需要倍率。 */
const NON_LOCALIZED_EXPORT_DEMAND = 0.65;
export const MAX_INITIAL_PRINT = 10_000_000;

export function getLocalizationCost(market: MarketId, scale: Scale): number {
  return LOCALIZATION_COST_BY_SCALE[scale] * MARKETS[market].localizationCost;
}

const PLAYER_MARKETING_BASE: Record<Scale, number> = {
  small: 0.6,
  medium: 1.3,
  large: 2.9,
};

const MARKETING_LEVEL_MULTIPLIER: Record<MarketingLevel, number> = {
  low: 0.65,
  normal: 1,
  high: 1.6,
};

/**
 * ソフト会社がハードに参入するときの「最低限の蓄え」。
 * UI の参入条件表示にも使う。
 */

const MIN_NEW_CONSOLE_PRICE = 19_800;
const MIN_OLD_CONSOLE_PRICE = 9_800;

export const MANAGEMENT_GAME_PRICES = [4_800, 5_800, 6_800, 7_800] as const;
export const MANAGEMENT_GAME_PRICE_MIN = 1_000;
export const MANAGEMENT_GAME_PRICE_MAX = 15_000;
export const MANAGEMENT_GAME_ADVERTISING_MAX = 20;
export const MANAGEMENT_CONSOLE_MARKETING_MAX = 10;
export const MANAGEMENT_CONSOLE_PRICE_MIN = MIN_NEW_CONSOLE_PRICE;
export const MANAGEMENT_CONSOLE_PRICE_MAX = 49_800;
export const CONSOLE_MARKETING_MONTHS = 7;

export interface ConsoleStyleChoice {
  style: 'premium' | 'balanced' | 'value';
  design: ConsoleDesign;
  priceMultiplier: number;
}

interface SimMemory {
  flags: Record<string, boolean>;
  usedTitles: Set<string>;
  nextConsoleId: number;
  nextConsoleProjectId: number;
  nextGameProjectId: number;
  nextIpId: number;
  nextPlatformContractId: number;
  nextPlatformOfferId: number;
  startupCounts: Record<MarketId, number>;
  /** 前月の全社合計から算出した業界の純利益率。新規起業の確率に使う。 */
  industryProfitMargin: number;
  lastHardwareShare: Record<string, number>;
  lastInstalledLeaderId?: string;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundConsolePrice(value: number, minimum = MIN_NEW_CONSOLE_PRICE): number {
  return Math.max(minimum, Math.round(value / 1000) * 1000 - 200);
}

function zeroMarketRecord(): Record<MarketId, number> {
  return Object.fromEntries(MARKET_IDS.map((market) => [market, 0])) as Record<
    MarketId,
    number
  >;
}

function foreignTradeDefaults(home: MarketId): Record<MarketId, TradeMode> {
  const modes = Object.fromEntries(
    MARKET_IDS.map((market) => [market, 'closed' as TradeMode]),
  ) as Record<MarketId, TradeMode>;
  modes[home] = 'domestic';
  return modes;
}

/** 開発当初は全社が本拠地のみ。海外展開は distribution と tradeModes で表す。 */
function localDistribution(home: MarketId, homeValue: number): Record<MarketId, number> {
  const distribution = zeroMarketRecord();
  distribution[home] = Math.max(1, Math.min(100, homeValue));
  return distribution;
}

function companyHasMarketAccess(company: CompanyState, market: MarketId, human = false): boolean {
  if (company.home === market) return true;
  if (human) {
    return company.tradeModes[market] !== 'closed' && company.tradeModes[market] !== 'domestic';
  }
  return company.distribution[market] > 0;
}

function emptyCompanyMonth() {
  return {
    revenue: { hardware: 0, software: 0, royalty: 0, platformSupport: 0, total: 0 },
    costs: {
      cogs: 0,
      gameDev: 0,
      consoleRnd: 0,
      marketing: 0,
      sga: 0,
      productionLine: 0,
      platformDeal: 0,
      interest: 0,
      trade: 0,
      inventory: 0,
      royalty: 0,
      localization: 0,
      organization: 0,
      total: 0,
    },
    netProfit: 0,
    cashChange: 0,
    capitalFlow: 0,
    cashEnd: 0,
    softwareUnits: 0,
    hardwareUnits: 0,
    marketRevenue: zeroMarketRecord(),
    marketTradeCost: zeroMarketRecord(),
  };
}

function emptyConsoleMonth() {
  return {
    hardwareUnits: 0,
    hardwareRevenue: 0,
    hardwareCogs: 0,
    softwareUnits: 0,
    softwareRevenue: 0,
    royaltyRevenue: 0,
    marketingSpend: 0,
    installedBaseTotal: 0,
    production: 0,
    inventoryEnd: 0,
    productionCost: 0,
    inventoryCost: 0,
    tradeCost: 0,
    usedUnits: 0,
    stockoutUnits: 0,
  };
}

function emptyGameMonth() {
  return {
    units: 0,
    salesByMarket: zeroMarketRecord(),
    grossRevenue: 0,
    netRevenue: 0,
    royalty: 0,
    cogs: 0,
    marketing: 0,
    profit: 0,
    production: 0,
    inventoryEnd: 0,
    productionCost: 0,
    inventoryCost: 0,
    tradeCost: 0,
    usedUnits: 0,
    stockoutUnits: 0,
  };
}

function emptyMarketSummary(): MarketSummary {
  return {
    hardwareUnits: 0,
    hardwareRevenue: 0,
    softwareUnits: 0,
    softwareRevenue: 0,
    cdHardwareUnits: 0,
    cdHardwareShare: 0,
    cdSoftwareUnits: 0,
    cdSoftwareShare: 0,
    dvdHardwareUnits: 0,
    dvdHardwareShare: 0,
    dvdSoftwareUnits: 0,
    dvdSoftwareShare: 0,
    installedBaseUnits: 0,
    householdDiscardUnits: zeroMarketRecord(),
    digitalShare: 0,
    usedHardwareUnits: 0,
    usedSoftwareUnits: 0,
  };
}

function totalInstalledBase(console: ConsoleState): number {
  return MARKET_IDS.reduce((sum, market) => sum + console.installedBase[market], 0);
}

function findCompany(state: MonthSnapshot, id: string): CompanyState | undefined {
  return state.companies.find((company) => company.id === id);
}

function findConsole(state: MonthSnapshot, id: string): ConsoleState | undefined {
  return state.consoles.find((console) => console.id === id);
}

function findConsoleProjectByConsoleId(
  state: MonthSnapshot,
  consoleId: string,
): ConsoleProjectState | undefined {
  return state.consoleProjects.find(
    (project) => project.consoleId === consoleId && project.status === 'active',
  );
}

function findGame(state: MonthSnapshot, id: string): GameState | undefined {
  return state.games.find((game) => game.id === id);
}

function platformName(state: MonthSnapshot, platformId: string): string {
  return (
    findConsole(state, platformId)?.name ??
    state.consoleProjects.find((project) => project.consoleId === platformId)?.name ??
    '不明なハード'
  );
}

function platformSpecs(state: MonthSnapshot, platformId: string): ConsoleSpecs | undefined {
  return (
    findConsole(state, platformId)?.specs ??
    state.consoleProjects.find((project) => project.consoleId === platformId)?.specs
  );
}

function formatUnits(units: number, suffix: string): string {
  if (units >= 100_000_000) return `${(units / 100_000_000).toFixed(1)}億${suffix}`;
  if (units >= 10_000) {
    const man = units / 10_000;
    const digits = man >= 100 ? 0 : man >= 10 ? 1 : 2;
    return `${man.toFixed(digits).replace(/\.0+$/, '')}万${suffix}`;
  }
  return `${Math.round(units).toLocaleString('ja-JP')}${suffix}`;
}

function formatYen(value: number): string {
  return `${Math.round(value).toLocaleString('ja-JP')}円`;
}

function makeCompany(seed: CompanySeedData): CompanyState {
  const creditLine =
    seed.kind === 'hardware' ? 260 + seed.brand * 1.5 : 35 + seed.brand * 0.6;
  return {
    ...seed,
    home: seed.home,
    kind: seed.kind,
    status: 'active',
    creditLine,
    trailingRevenue: 0,
    firmValue: 0,
    previousFirmValue: 0,
    totalRevenue: 0,
    totalProfit: 0,
    consoleIds: [],
    month: emptyCompanyMonth(),
    distribution: localDistribution(seed.home, seed.distribution[seed.home] ?? 60),
    tradeModes: foreignTradeDefaults(seed.home),
    fxHedgeMonths: 0,
    genreAffinity: { ...seed.genreAffinity },
  };
}

function makeLegacyConsole(
  seed: (typeof LEGACY_CONSOLES)[number],
  home: MarketId,
): ConsoleState {
  const owner = seed.ownerId;
  const installedBase = zeroMarketRecord();
  for (const market of MARKET_IDS) {
    installedBase[market] = Math.round(
      (seed.installedBase[market] ?? 0) * MARKET_DEMAND_MULTIPLIER[market],
    );
  }
  const design: ConsoleDesign = {
    cpu: 'legacy16',
    video: 'sprite',
    media: 'cartridge',
    ram: 'low',
    backwardCompatible: false,
    regionLock: true,
  };
  const specs = computeConsoleSpecs(design);
  return {
    id: seed.id,
    ownerId: owner,
    name: seed.name,
    generation: 1,
    design,
    specs,
    media: design.media,
    launchIndex: seed.launchIndex,
    active: true,
    price: seed.price,
    launchPrice: seed.price,
    bom: Math.round((seed.bom * CONSOLE_BOM_SCALE) / 100) * 100,
    royaltyRate: 0.12,
    installedBase,
    monthSales: zeroMarketRecord(),
    lifetimeUnits: MARKET_IDS.reduce((sum, market) => sum + installedBase[market], 0),
    legacyLibrary: seed.legacyLibrary,
    color: seed.color,
    launchMarketing: 0,
    marketingMonthly: 0,
    marketingMonthsLeft: 0,
    priceCutCount: 0,
    libraryScore: 0,
    sourcing: 'domestic',
    inventory: 0,
    productionPlan: null,
    month: emptyConsoleMonth(),
  };
}

function makeLegacyGame(
  seed: (typeof LEGACY_GAMES)[number],
  owner: CompanyState,
  memory: SimMemory,
): GameState {
  const lifetimeSalesByMarket: Record<MarketId, number> = zeroMarketRecord();
  lifetimeSalesByMarket[owner.home] = seed.lifetimeUnits;
  const scale = seed.lifetimeUnits >= 800_000 ? 'large' : seed.lifetimeUnits >= 300_000 ? 'medium' : 'small';
  memory.usedTitles.add(seed.title);
  return {
    id: seed.id,
    ownerId: owner.id,
    title: seed.title,
    genre: seed.genre,
    platformId: seed.platformId,
    releaseIndex: seed.releaseIndex,
    quality: seed.quality,
    price: seed.price,
    marketingBudget: seed.marketingBudget,
    scale,
    ipId: `ip-${seed.id}`,
    ipTitle: seed.title,
    seriesNumber: 1,
    ipBonus: 1,
    isLegacy: true,
    isLaunchTitle: false,
    isSequel: false,
    active: true,
    lifetimeUnits: seed.lifetimeUnits,
    lifetimeSalesByMarket,
    lastMonthUnits: 0,
    milestones: {
      m300: seed.lifetimeUnits >= 300_000,
      m500: seed.lifetimeUnits >= 500_000,
      m1000: seed.lifetimeUnits >= 1_000_000,
      m2000: seed.lifetimeUnits >= 2_000_000,
    },
    inventory: 0,
    productionPlan: null,
    month: emptyGameMonth(),
  };
}

function createMemory(): SimMemory {
  return {
    flags: {},
    usedTitles: new Set<string>(),
    nextConsoleId: 1,
    nextConsoleProjectId: 1,
    nextGameProjectId: 1,
    nextIpId: 1,
    nextPlatformContractId: 1,
    nextPlatformOfferId: 1,
    startupCounts: zeroMarketRecord(),
    industryProfitMargin: 0,
    lastHardwareShare: {},
  };
}

function makeInitialState(rng: Rng, memory: SimMemory): MonthSnapshot {
  const state: MonthSnapshot = {
    index: 0,
    year: START_YEAR,
    month: START_MONTH,
    companies: [],
    consoles: [],
    consoleProjects: [],
    games: [],
    gameProjects: [],
    events: [],
    platformContracts: [],
    platformOffers: [],
    market: emptyMarketSummary(),
    gamingHouseholds: gamingHouseholdsAt(0),
    topGameIds: [],
    topConsoleIds: [],
  };

  state.companies = COMPANY_SEEDS.map((seed) => makeCompany(seed));
  for (const company of state.companies) {
    if (company.kind === 'hardware') {
      company.hardwareDevelopmentLines = createInitialHardwareLines(company);
    }
  }

  for (const seed of LEGACY_CONSOLES) {
    const owner = findCompany(state, seed.ownerId);
    const console = makeLegacyConsole(seed, owner?.home ?? 'jp');
    state.consoles.push(console);
    owner?.consoleIds.push(console.id);
  }
  for (const company of state.companies) {
    if (company.kind === 'hardware') {
      company.hardwareProductionLines = createInitialHardwareProductionLines(company, state);
    }
  }
  for (const seed of LEGACY_GAMES) {
    const owner = findCompany(state, seed.ownerId);
    if (!owner) continue;
    state.games.push(makeLegacyGame(seed, owner, memory));
  }

  for (const company of state.companies) {
    const owned = state.games.filter((game) => game.ownerId === company.id);
    company.hitCount = owned.filter((game) => game.lifetimeUnits >= 500_000).length;
    company.hasMillionSeller = owned.some((game) => game.lifetimeUnits >= 1_000_000);
    const newestConsole = company.consoleIds
      .map((id) => findConsole(state, id))
      .filter((console): console is ConsoleState => Boolean(console))
      .sort((a, b) => b.launchIndex - a.launchIndex)[0];
    company.flagshipConsoleId = newestConsole?.id;
  }

  for (const seed of INITIAL_CONSOLE_PROJECTS) {
    const owner = findCompany(state, seed.ownerId);
    if (!owner) continue;
    const design = seed.design;
    const specs = computeConsoleSpecs(design);
    const bom = computeConsoleBom(design);
    const generation = 1 + owner.consoleIds.length + state.consoleProjects.length;
    const color = CONSOLE_COLORS[(state.consoles.length + state.consoleProjects.length) % CONSOLE_COLORS.length];
    addConsoleProject(
      state,
      memory,
      {
        owner,
        name: seed.name,
        generation,
        design,
        specs,
        targetLaunchIndex: seed.targetLaunchIndex,
        price: roundConsolePrice(bom * seed.priceMultiplier),
        bom,
        royaltyRate: seed.royaltyRate,
        launchMarketing: seed.launchMarketing,
        marketingMonthly: seed.marketingMonthly,
        marketingMonthsLeft: seed.marketingMonths,
        isEntrant: false,
        color,
        flagshipCount: 1,
      },
      rng,
      [],
      false,
    );
  }

  for (const seed of INITIAL_GAME_PROJECTS) {
    const owner = findCompany(state, seed.ownerId);
    if (!owner) continue;
    const identity = chooseGameIdentity(state, memory, owner, seed.genre, 0, rng, false);
    const platform = platformSpecs(state, seed.platformId);
    const quality = computeGameQuality(
      owner,
      seed.genre,
      seed.scale,
      platform,
      false,
      identity.isSequel,
      rng,
      aiQualityBonus(owner),
      seed.startIndex,
    );
    const totalBudget = gameScaleBudget(seed.scale, rng) * (identity.isSequel ? 1.1 : 1);
    const marketingBudget = gameScaleMarketing(seed.scale, owner, rng) * (identity.isSequel ? 1.2 : 1);
    addGameProject(state, memory, {
      owner,
      title: identity.title,
      genre: seed.genre,
      platformId: seed.platformId,
      scale: seed.scale,
      startIndex: seed.startIndex,
      totalMonths: seed.releaseIndex - seed.startIndex,
      releaseIndex: seed.releaseIndex,
      quality,
      price: gameScalePrice(seed.scale) + (identity.isSequel ? 300 : 0),
      marketingBudget,
      totalBudget,
      ipId: identity.ipId,
      ipTitle: identity.ipTitle,
      seriesNumber: identity.seriesNumber,
      ipBonus: identity.ipBonus,
      isLaunchTitle: false,
      isSequel: identity.isSequel,
    });
  }

  for (const company of state.companies) {
    company.trailingRevenue = 0;
    company.firmValue = computeFirmValue(company, state);
    company.previousFirmValue = company.firmValue;
  }

  return state;
}

function computeFirmValue(company: CompanyState, state: MonthSnapshot): number {
  const installedBase = state.consoles
    .filter((console) => console.ownerId === company.id && console.active)
    .reduce((sum, console) => sum + totalInstalledBase(console), 0);
  const softwareCatalog = state.games
    .filter((game) => game.ownerId === company.id)
    .reduce((sum, game) => sum + game.lifetimeUnits, 0);
  const equityAssets = (company.equityHoldings ?? []).reduce(
    (sum, holding) => sum + holding.invested,
    0,
  );
  return (
    company.cash -
    company.debt +
    company.trailingRevenue * 1.5 +
    installedBase * 0.000012 +
    softwareCatalog * 0.000008 +
    equityAssets
  );
}

export interface DevelopmentLineCosts {
  software: number;
  hardware: number;
  total: number;
}

/** 開発ラインの固定費。软件开发中のラインは1.2倍、ハード開発中は2倍。 */
export function getDevelopmentLineCosts(
  company: CompanyState,
  state: MonthSnapshot,
): DevelopmentLineCosts {
  const activeSoftwareProjects = state.gameProjects.filter(
    (project) => project.ownerId === company.id && project.status === 'active',
  ).length;
  const busySoftwareLines = Math.min(company.devSlots, activeSoftwareProjects);
  const software =
    company.devSlots * DEVELOPMENT_LINE_MAINTENANCE +
    busySoftwareLines * DEVELOPMENT_LINE_MAINTENANCE * 0.2;
  const hasActiveConsoleProject = state.consoleProjects.some(
    (project) => project.ownerId === company.id && project.status === 'active',
  );
  const hardware =
    (company.hardwareDevelopmentLines?.length ?? 0) *
    HARDWARE_LINE_MAINTENANCE *
    (hasActiveConsoleProject ? 2 : 1);
  return { software, hardware, total: software + hardware };
}

export function getHardwareProductionLineMaintenance(company: CompanyState): number {
  return (company.hardwareProductionLines ?? []).reduce(
    (sum, line) => sum + getHardwareProductionLineMaintenanceCost(line.capacity, line.builtIndex ?? 0),
    0,
  );
}

function createInitialHardwareProductionLines(
  company: CompanyState,
  state: MonthSnapshot,
): HardwareProductionLineState[] {
  const newestConsole = state.consoles
    .filter((console) => console.ownerId === company.id)
    .sort((a, b) => b.launchIndex - a.launchIndex)[0];
  const capacities: HardwareProductionLineCapacity[] = [100_000, 30_000];
  return capacities.map((capacity, index) => ({
    id: `${company.id}-production-line-${index + 1}`,
    capacity,
    assignedConsoleId: newestConsole?.id,
    paused: false,
    builtIndex: 0,
  }));
}

function chargeProductionLineMaintenance(state: MonthSnapshot): void {
  for (const company of state.companies) {
    if (company.status !== 'active') continue;
    const cost = getHardwareProductionLineMaintenance(company);
    if (cost > 0) company.month.costs.productionLine += cost;
  }
}

function getCompanySga(company: CompanyState, state: MonthSnapshot): number {
  const activeConsoles = state.consoles.filter(
    (console) => console.ownerId === company.id && console.active,
  ).length;
  const activeProjects = state.consoleProjects.filter(
    (project) => project.ownerId === company.id && project.status === 'active',
  ).length;
  const lineCosts = getDevelopmentLineCosts(company, state);
  let sga =
    BASE_COMPANY_SGA +
    company.softwareStrength * SOFTWARE_STRENGTH_SGA_FACTOR +
    lineCosts.software +
    lineCosts.hardware;
  if (company.kind === 'hardware' || activeConsoles > 0 || activeProjects > 0) {
    sga +=
      HARDWARE_BUSINESS_SGA_BASE +
      company.brand * HARDWARE_BUSINESS_SGA_BRAND_FACTOR +
      activeConsoles * HARDWARE_BUSINESS_SGA_PER_ACTIVE_CONSOLE +
      activeProjects * HARDWARE_BUSINESS_SGA_PER_ACTIVE_PROJECT;
  }
  return sga * (company.sgaModifier ?? 1);
}

function getCompanyReserve(company: CompanyState, state: MonthSnapshot): number {
  const sga = getCompanySga(company, state);
  const consoleRnd = state.consoleProjects
    .filter((project) => project.ownerId === company.id && project.status === 'active')
    .reduce((sum, project) => sum + project.monthlyBudget, 0);
  return sga * 6 + consoleRnd * 6 + getHardwareProductionLineMaintenance(company) * 6 + 20;
}

function hasActiveConsoleProject(state: MonthSnapshot, companyId: string): boolean {
  return state.consoleProjects.some(
    (project) => project.ownerId === companyId && project.status === 'active',
  );
}

function activeConsolesOwned(state: MonthSnapshot, companyId: string): ConsoleState[] {
  return state.consoles.filter((console) => console.ownerId === companyId && console.active);
}

function getLatestRegularProjectCount(state: MonthSnapshot, companyId: string): number {
  return state.gameProjects.filter(
    (project) =>
      project.ownerId === companyId &&
      project.status === 'active' &&
      !project.isLaunchTitle,
  ).length;
}

function getUsedConsoleNames(state: MonthSnapshot): Set<string> {
  return new Set([
    ...state.consoles.map((console) => console.name),
    ...state.consoleProjects.filter((project) => project.status === 'active').map((project) => project.name),
  ]);
}

function nextConsoleName(company: CompanyState, state: MonthSnapshot): string {
  const used = getUsedConsoleNames(state);
  const names = CONSOLE_NAMES[company.id] ?? [];
  const unused = names.find((name) => !used.has(name));
  if (unused) return unused;
  return `${company.shortName}・ネクスト${state.consoles.filter((console) => console.ownerId === company.id).length + 1}`;
}

function nextConsoleGeneration(company: CompanyState, state: MonthSnapshot): number {
  return (
    1 +
    state.consoles.filter((console) => console.ownerId === company.id).length +
    state.consoleProjects.filter((project) => project.ownerId === company.id).length
  );
}

/**
 * ハード研究開発費の時代倍率。8bit期を基準に、16bit/32bit/3D期へ
 * 世代が進むほど研究開発・試作・量産立ち上げの費用が急増する。
 */
function consoleRndEraMultiplier(startIndex: number): number {
  return interpolateYearly(
    [
      1.5, 1.55, 1.65, 1.8, 2.0, 2.2, 2.5, 2.8, 3.0, 3.3, 3.6, 3.9, 4.2, 4.45,
      4.7, 4.9, 5.1, 5.3, 5.5, 5.65, 5.8, 5.9, 6.0, 6.05, 6.1,
    ],
    Math.max(0, startIndex),
  );
}

export function getHardwareDevelopmentBudget(design: ConsoleDesign, startIndex: number): number {
  return Math.round(computeConsoleRndBudget(design) * consoleRndEraMultiplier(startIndex));
}

function chooseMediaForAi(
  style: 'premium' | 'balanced' | 'value',
  year: number,
  rng: Rng,
): MediaId {
  const choices: Array<{ value: MediaId; weight: number }> = [];
  if (year < 1988) {
    choices.push({ value: 'cartridge', weight: 1 });
  } else if (year < 1991) {
    choices.push({ value: 'cartridge', weight: style === 'value' ? 0.8 : 0.45 });
    choices.push({ value: 'cd1x', weight: style === 'premium' ? 1 : 0.65 });
  } else if (year < 1994) {
    choices.push({ value: 'cartridge', weight: style === 'value' ? 0.35 : 0.1 });
    choices.push({ value: 'cd1x', weight: style === 'value' ? 0.9 : 0.45 });
    if (year >= 1991) choices.push({ value: 'cd2x', weight: style === 'value' ? 0.55 : 1 });
  } else if (year < 1999) {
    choices.push({ value: 'cd1x', weight: style === 'value' ? 0.35 : 0.08 });
    choices.push({ value: 'cd2x', weight: style === 'value' ? 1 : 0.7 });
    if (year >= 1994) choices.push({ value: 'cd4x', weight: style === 'value' ? 0.5 : 1 });
  } else if (year < 2003) {
    choices.push({ value: 'cd2x', weight: style === 'value' ? 0.25 : 0.05 });
    choices.push({ value: 'cd4x', weight: style === 'value' ? 1 : 0.5 });
    if (year >= 1999) choices.push({ value: 'dvd', weight: style === 'value' ? 0.35 : 0.9 });
  } else {
    choices.push({ value: 'cd4x', weight: style === 'value' ? 0.7 : 0.2 });
    choices.push({ value: 'dvd', weight: style === 'value' ? 0.7 : 1 });
  }
  const available = choices.filter((choice) => isMediaAvailable(choice.value, year));
  if (available.length === 0) return 'cartridge';
  return rng.weighted(available);
}

function buildConsoleDesignForStyle(
  style: 'premium' | 'balanced' | 'value',
  company: CompanyState,
  isEntrant: boolean,
  rng: Rng,
  year: number,
): ConsoleDesign {
  const media = chooseMediaForAi(style, year, rng);
  const isIncumbent = company.kind === 'hardware';
  if (style === 'premium') {
    return {
      cpu: isEntrant ? 'licensed32' : 'custom32',
      video: rng.chance(0.68) ? 'polygon' : 'hybrid',
      media,
      ram: rng.chance(0.58) ? 'high' : 'mid',
      backwardCompatible: isIncumbent && rng.chance(0.22),
      regionLock: rng.chance(0.82),
    };
  }
  if (style === 'value') {
    return {
      cpu: 'licensed32',
      video: rng.chance(0.68) ? 'hybrid' : 'sprite',
      media,
      ram: rng.chance(0.58) ? 'low' : 'mid',
      backwardCompatible: isIncumbent && rng.chance(0.12),
      regionLock: rng.chance(0.55),
    };
  }
  return {
    cpu: 'licensed32',
    video: rng.chance(0.8) ? 'hybrid' : 'polygon',
    media,
    ram: rng.chance(0.72) ? 'mid' : 'high',
    backwardCompatible: isIncumbent && rng.chance(0.5),
    regionLock: rng.chance(0.8),
  };
}

function chooseConsoleStyleAndDesign(
  company: CompanyState,
  isEntrant: boolean,
  rng: Rng,
  year: number,
  startIndex: number,
): ConsoleStyleChoice | null {
  const premiumWeight = isEntrant
    ? clamp(0.52 + (company.risk - 50) / 400, 0.35, 0.78)
    : clamp(0.22 + (company.tech - 50) / 250 + (company.risk - 50) / 500, 0.08, 0.55);
  const valueWeight = isEntrant ? 0 : clamp(0.2 - (company.risk - 50) / 700, 0.08, 0.4);
  const balancedWeight = Math.max(0.2, 1 - premiumWeight - valueWeight);

  const styleOrder: ('premium' | 'balanced' | 'value')[] = isEntrant
    ? ['premium', 'balanced']
    : ['premium', 'balanced', 'value'];
  const preferred = rng.weighted([
    { value: 'premium' as const, weight: premiumWeight },
    { value: 'balanced' as const, weight: balancedWeight },
    { value: 'value' as const, weight: valueWeight },
  ]);
  const candidates = [preferred, ...styleOrder.filter((style) => style !== preferred)];

  for (const style of candidates) {
    const design = buildConsoleDesignForStyle(style, company, isEntrant, rng, year);
    const budget = getHardwareDevelopmentBudget(design, startIndex);
    const reserve = AI_HARDWARE_PROJECT_CASH_RESERVE;
    const priceMultiplier =
      (style === 'premium' ? 1.36 : style === 'balanced' ? 1.27 : 1.18) -
      (company.risk - 50) / 1200 -
      (isEntrant ? 0.02 : 0);
    if (company.cash >= budget + reserve) {
      return { style, design, priceMultiplier };
    }
  }
  return null;
}

function chooseConsoleStyleForEntrant(
  company: CompanyState,
  rng: Rng,
  year: number,
  startIndex: number,
): ConsoleStyleChoice | null {
  return chooseConsoleStyleAndDesign(company, true, rng, year, startIndex);
}

interface ConsoleProjectInput {
  owner: CompanyState;
  name: string;
  generation: number;
  design: ConsoleDesign;
  specs: ConsoleSpecs;
  targetLaunchIndex: number;
  price: number;
  bom: number;
  royaltyRate: number;
  launchMarketing: number;
  marketingMonthly: number;
  marketingMonthsLeft: number;
  isEntrant: boolean;
  color: string;
  flagshipCount: number;
  sourcing?: SourcingMode;
  totalBudget?: number;
}

function addConsoleProject(
  state: MonthSnapshot,
  memory: SimMemory,
  input: ConsoleProjectInput,
  rng: Rng,
  events: SimEvent[],
  emitDevelopmentEvent: boolean,
  skipSupportIds: ReadonlySet<string> = new Set(),
): ConsoleProjectState {
  const startIndex = state.index;
  const totalMonths = input.targetLaunchIndex - startIndex;
  const totalBudget = input.totalBudget ?? getHardwareDevelopmentBudget(input.design, startIndex);
  const project: ConsoleProjectState = {
    id: `cp-${memory.nextConsoleProjectId++}`,
    consoleId: `c-${memory.nextConsoleId++}`,
    ownerId: input.owner.id,
    name: input.name,
    generation: input.generation,
    startIndex,
    design: input.design,
    specs: input.specs,
    targetLaunchIndex: input.targetLaunchIndex,
    totalMonths,
    totalBudget,
    monthlyBudget: totalBudget / Math.max(1, totalMonths),
    spent: 0,
    bom: input.bom,
    price: input.price,
    royaltyRate: input.royaltyRate,
    isEntrant: input.isEntrant,
    sourcing: input.sourcing ?? 'domestic',
    launchMarketing: input.launchMarketing,
    marketingMonthly: input.marketingMonthly,
    marketingMonthsLeft: input.marketingMonthsLeft,
    flagshipGameIds: [],
    announced: false,
    rumorSent: false,
    status: 'active',
    color: input.color,
  };

  state.consoleProjects.push(project);
  if (input.owner.kind !== 'hardware') {
    input.owner.kind = 'hardware';
    input.owner.creditLine += 100;
  }

  let flagshipGenre: GenreId | undefined;
  for (let index = 0; index < input.flagshipCount; index += 1) {
    const gameProject = createFlagshipGameProject(state, memory, input.owner, project, rng);
    if (gameProject) {
      project.flagshipGameIds.push(gameProject.id);
      flagshipGenre = flagshipGenre ?? gameProject.genre;
    }
  }

  if (input.isEntrant) {
    createEntrantSupportTitles(state, memory, input.owner, project, flagshipGenre, rng, skipSupportIds);
  }

  if (emitDevelopmentEvent) {
    const sourcingNote =
      (input.sourcing ?? 'domestic') !== 'domestic'
        ? ` 生産は${SOURCING_SPECS[input.sourcing ?? 'domestic'].label}。`
        : '';
    if (input.isEntrant) {
      pushEvent(state, events, {
        kind: 'hardware_entry',
        importance: 4,
        headline: `${input.owner.name}、家庭用ゲーム機市場へ参入`,
        deck: `「${input.name}」を${dateLabel(input.targetLaunchIndex)}に投入へ。ソフト会社からハードメーカーへの転身。${sourcingNote}`,
        companyId: input.owner.id,
        contributors: [input.owner.id],
        tone: 'drama',
      });
    } else {
      pushEvent(state, events, {
        kind: 'console_development',
        importance: 2,
        headline: `${input.owner.shortName}、次世代機「${input.name}」の開発を開始`,
        deck: `${dateLabel(input.targetLaunchIndex)}の発売を目指す。${MEDIA_PARTS[input.design.media].label}採用。${sourcingNote}`,
        companyId: input.owner.id,
        contributors: [input.owner.id],
        tone: 'neutral',
      });
    }
  }

  return project;
}

function pushEvent(
  state: MonthSnapshot,
  events: SimEvent[],
  input: {
    kind: EventKind;
    importance: EventImportance;
    headline: string;
    deck: string;
    body?: string;
    companyId?: string;
    consoleId?: string;
    market?: MarketId;
    contributors?: string[];
    tone?: EventTone;
  },
): SimEvent {
  const event: SimEvent = {
    id: `e-${state.index}-${events.length + 1}`,
    monthIndex: state.index,
    kind: input.kind,
    importance: input.importance,
    headline: input.headline,
    deck: input.deck,
    body: input.body,
    companyId: input.companyId,
    consoleId: input.consoleId,
    market: input.market,
    contributors: input.contributors ?? (input.companyId ? [input.companyId] : []),
    tone: input.tone ?? 'neutral',
  };
  events.push(event);
  return event;
}

interface LatestIpEntry {
  ipId: string;
  ipTitle: string;
  genre: GenreId;
  seriesNumber: number;
  kind: 'game' | 'project';
  game?: GameState;
  project?: GameProjectState;
}

function collectLatestIpEntries(state: MonthSnapshot, companyId: string, genre: GenreId): LatestIpEntry[] {
  const latest = new Map<string, LatestIpEntry>();

  const consider = (entry: LatestIpEntry) => {
    const existing = latest.get(entry.ipId);
    if (!existing || entry.seriesNumber > existing.seriesNumber) {
      latest.set(entry.ipId, entry);
    } else if (entry.kind === 'project' && existing.kind === 'game' && entry.seriesNumber >= existing.seriesNumber) {
      latest.set(entry.ipId, entry);
    }
  };

  for (const game of state.games) {
    if (game.ownerId !== companyId || game.genre !== genre) continue;
    consider({
      ipId: game.ipId,
      ipTitle: game.ipTitle,
      genre: game.genre,
      seriesNumber: game.seriesNumber,
      kind: 'game',
      game,
    });
  }
  for (const project of state.gameProjects) {
    if (project.ownerId !== companyId || project.genre !== genre || project.status !== 'active') continue;
    consider({
      ipId: project.ipId,
      ipTitle: project.ipTitle,
      genre: project.genre,
      seriesNumber: project.seriesNumber,
      kind: 'project',
      project,
    });
  }

  return [...latest.values()];
}

function canContinueFranchise(
  state: MonthSnapshot,
  ownerId: string,
  ipId: string,
  latestUnits: number,
): boolean {
  if (latestUnits >= 500_000) return true;
  const cumulative = franchiseCumulativeUnits(state, ownerId, ipId);
  return cumulative >= 3_000_000 && latestUnits >= 150_000;
}

function franchiseCumulativeUnits(
  state: MonthSnapshot,
  ownerId: string,
  ipId: string,
): number {
  return state.games
    .filter((game) => game.ownerId === ownerId && game.ipId === ipId)
    .reduce((sum, game) => sum + game.lifetimeUnits, 0);
}

function sequelIpBonus(seriesNumber: number, cumulativeUnits: number): number {
  return clamp(
    1 + 0.04 * (seriesNumber - 1) + Math.min(0.4, (cumulativeUnits / 1_000_000) * 0.05),
    1,
    1.8,
  );
}

export interface FranchiseSummary {
  ipId: string;
  ipTitle: string;
  ownerId: string;
  ownerName: string;
  genre: GenreId;
  latestGameId: string;
  latestTitle: string;
  latestReleaseIndex: number;
  latestQuality: number;
  latestPrice: number;
  latestRetailRevenue: number;
  cumulativeUnits: number;
  seriesNumber: number;
  hasActiveProject: boolean;
  canSignNextSequel: boolean;
  /** ハードメーカーが独占契約を提案できるか。実績が少し小さいIPも対象。 */
  canCourtNextSequel: boolean;
}

export interface PlatformDealQuote {
  franchise: FranchiseSummary;
  hardwareId: string;
  softwareId: string;
  platformId: string;
  platformName: string;
  installments: number;
  targetInstalledBase: number;
  bestAlternativeInstalledBase: number;
  platformGap: number;
  requiredCompensation: number;
  funding: number;
  royaltyDiscount: number;
  royaltyAvailable: boolean;
  maxRoyaltyDiscount: number;
  equityInvestment: number;
  equityStake: number;
  equityAvailable: boolean;
  maxEquityStake: number;
}

function getFranchiseSummaries(state: MonthSnapshot): FranchiseSummary[] {
  const latestByIp = new Map<string, { game: GameState; cumulative: number }>();
  for (const game of state.games) {
    if (game.isLegacy) continue;
    const key = `${game.ownerId}:${game.ipId}`;
    const current = latestByIp.get(key);
    const cumulative = (current?.cumulative ?? 0) + game.lifetimeUnits;
    if (
      !current ||
      game.seriesNumber > current.game.seriesNumber ||
      (game.seriesNumber === current.game.seriesNumber &&
        game.releaseIndex > current.game.releaseIndex)
    ) {
      latestByIp.set(key, { game, cumulative });
    } else {
      latestByIp.set(key, { game: current.game, cumulative });
    }
  }
  const summaries: FranchiseSummary[] = [];
  for (const { game, cumulative } of latestByIp.values()) {
    const owner = findCompany(state, game.ownerId);
    if (!owner || owner.status !== 'active') continue;
    const hasActiveProject = state.gameProjects.some(
      (project) =>
        project.ownerId === game.ownerId &&
        project.ipId === game.ipId &&
        project.status === 'active',
    );
    const canSignNextSequel =
      game.active &&
      !isYearTitle(game.ipTitle) &&
      game.seriesNumber < SERIES_SUFFIXES.length + 1 &&
      canContinueFranchise(state, game.ownerId, game.ipId, game.lifetimeUnits) &&
      !hasActiveProject;
    const canCourtNextSequel =
      game.active &&
      !isYearTitle(game.ipTitle) &&
      game.seriesNumber < SERIES_SUFFIXES.length + 1 &&
      !hasActiveProject &&
      (canSignNextSequel || game.lifetimeUnits >= 250_000 || cumulative >= 400_000);
    summaries.push({
      ipId: game.ipId,
      ipTitle: game.ipTitle,
      ownerId: game.ownerId,
      ownerName: owner.shortName,
      genre: game.genre,
      latestGameId: game.id,
      latestTitle: game.title,
      latestReleaseIndex: game.releaseIndex,
      latestQuality: game.quality,
      latestPrice: game.price,
      latestRetailRevenue: (game.lifetimeUnits * game.price) / 100_000_000,
      cumulativeUnits: cumulative,
      seriesNumber: game.seriesNumber,
      hasActiveProject,
      canSignNextSequel,
      canCourtNextSequel,
    });
  }
  return summaries.sort(
    (a, b) =>
      b.latestRetailRevenue - a.latestRetailRevenue ||
      b.cumulativeUnits - a.cumulativeUnits ||
      a.ipTitle.localeCompare(b.ipTitle, 'ja'),
  );
}

function activePlatformContracts(state: MonthSnapshot, monthIndex?: number): PlatformExclusivityContract[] {
  return (state.platformContracts ?? []).filter(
    (contract) =>
      contract.installmentsRemaining > 0 &&
      contract.endIndex >= (monthIndex ?? state.index) &&
      Boolean(findConsole(state, contract.platformId)?.active),
  );
}

export function getFranchiseList(state: MonthSnapshot): FranchiseSummary[] {
  return getFranchiseSummaries(state);
}

export function getPlatformDealQuote(
  state: MonthSnapshot,
  hardwareId: string,
  platformId: string,
  softwareId: string,
  ipId: string,
  installments: number,
  allowCourtship = false,
): PlatformDealQuote | null {
  if (!Number.isInteger(installments) || installments < 1 || installments > 3) return null;
  const hardware = findCompany(state, hardwareId);
  const software = findCompany(state, softwareId);
  const target = state.consoles.find(
    (console) =>
      console.id === platformId && console.active && console.ownerId === hardwareId,
  );
  if (!hardware || !software || hardware.status !== 'active' || software.status !== 'active' || !target) {
    return null;
  }
  if (software.kind !== 'software' || hardwareId === softwareId) return null;
  if (effectivePlatformBase(software, target) <= 0) return null;
  const franchise = getFranchiseSummaries(state).find(
    (item) => item.ownerId === softwareId && item.ipId === ipId,
  );
  if (
    !franchise ||
    !(allowCourtship ? franchise.canCourtNextSequel : franchise.canSignNextSequel)
  ) {
    return null;
  }
  if (activePlatformContracts(state).some((contract) => contract.ipId === ipId)) return null;
  const targetInstalledBase = totalInstalledBase(target);
  const alternatives = state.consoles.filter(
    (console) =>
      console.active &&
      console.id !== target.id &&
      effectivePlatformBase(software, console) > 0,
  );
  const bestAlternativeInstalledBase = alternatives.reduce(
    (max, console) => Math.max(max, totalInstalledBase(console)),
    0,
  );
  const platformGap = clamp(
    (bestAlternativeInstalledBase - targetInstalledBase) /
      Math.max(1, bestAlternativeInstalledBase, targetInstalledBase),
    0,
    1,
  );
  const requiredCompensation =
    Math.round(
      Math.max(3, franchise.latestRetailRevenue * (0.04 + 0.25 * platformGap)) *
        installments *
        10,
    ) / 10;
  const royaltyDiscount =
    franchise.latestRetailRevenue > 0
      ? requiredCompensation / (franchise.latestRetailRevenue * installments)
      : 1;
  const maxRoyaltyDiscount = Math.max(0, target.royaltyRate);
  const royaltyAvailable =
    franchise.latestRetailRevenue > 0 &&
    royaltyDiscount > 0 &&
    royaltyDiscount <= maxRoyaltyDiscount + 1e-9;
  const existingEquity = state.companies.reduce(
    (sum, company) =>
      sum +
      (company.equityHoldings ?? [])
        .filter((holding) => holding.companyId === softwareId)
        .reduce((holdingSum, holding) => holdingSum + holding.percent, 0),
    0,
  );
  const maxEquityStake = Math.max(0, 0.35 - existingEquity);
  const equityInvestment = Math.round(requiredCompensation * 1.2 * 10) / 10;
  const equityStake = equityInvestment / Math.max(1, software.firmValue);
  return {
    franchise,
    hardwareId,
    softwareId,
    platformId,
    platformName: target.name,
    installments,
    targetInstalledBase,
    bestAlternativeInstalledBase,
    platformGap,
    requiredCompensation,
    funding: requiredCompensation,
    royaltyDiscount,
    royaltyAvailable,
    maxRoyaltyDiscount,
    equityInvestment,
    equityStake,
    equityAvailable: equityStake > 0 && equityStake <= maxEquityStake + 1e-9,
    maxEquityStake,
  };
}

function activePlatformOffers(
  state: MonthSnapshot,
  monthIndex: number,
): PlatformContractOffer[] {
  const activeContracts = activePlatformContracts(state, monthIndex);
  return (state.platformOffers ?? []).filter((offer) => {
    if (offer.expiresIndex < monthIndex) return false;
    const hardware = findCompany(state, offer.hardwareCompanyId);
    const software = findCompany(state, offer.softwareCompanyId);
    const platform = findConsole(state, offer.platformId);
    if (!hardware || hardware.status !== 'active' || !software || software.status !== 'active') {
      return false;
    }
    if (software.kind !== 'software') return false;
    if (!platform || !platform.active) return false;
    if (activeContracts.some((contract) => contract.ipId === offer.ipId)) return false;
    return true;
  });
}

function expirePlatformOffers(state: MonthSnapshot, monthIndex: number): void {
  state.platformOffers = activePlatformOffers(state, monthIndex);
}

function createPlatformOffer(
  state: MonthSnapshot,
  memory: SimMemory,
  quote: PlatformDealQuote,
  method: PlatformContractMethod,
  monthIndex: number,
  events: SimEvent[],
): PlatformContractOffer {
  const offer: PlatformContractOffer = {
    id: `po-${memory.nextPlatformOfferId++}`,
    hardwareCompanyId: quote.hardwareId,
    softwareCompanyId: quote.softwareId,
    platformId: quote.platformId,
    ipId: quote.franchise.ipId,
    ipTitle: quote.franchise.ipTitle,
    method,
    installments: quote.installments,
    createdAt: monthIndex,
    expiresIndex: monthIndex + 3,
    funding: method === 'funding' ? quote.funding : 0,
    royaltyDiscount: method === 'royalty' ? quote.royaltyDiscount : 0,
    equityStake: method === 'equity' ? quote.equityStake : 0,
    equityInvestment: method === 'equity' ? quote.equityInvestment : 0,
  };
  state.platformOffers.push(offer);
  const methodDetail =
    method === 'funding'
      ? `資金援助 ${quote.funding.toFixed(1)}億円`
      : method === 'royalty'
        ? `ロイヤルティ${(quote.royaltyDiscount * 100).toFixed(1)}ポイント減免`
        : `株式${(quote.equityStake * 100).toFixed(1)}%を${quote.equityInvestment.toFixed(1)}億円で取得`;
  pushEvent(state, events, {
    kind: 'platform_offer',
    importance: 2,
    headline: `${findCompany(state, quote.hardwareId)?.shortName ?? 'ハード'}、「${quote.franchise.ipTitle}」の次回作を自社ハードへ提案`,
    deck: `「${quote.platformName}」向けに次${quote.installments}作の独占契約。${platformDealMethodLabel(method)}：${methodDetail}。`,
    companyId: quote.hardwareId,
    consoleId: quote.platformId,
    contributors: [quote.hardwareId, quote.softwareId],
    tone: 'neutral',
  });
  return offer;
}

function quoteFromPlatformOffer(
  state: MonthSnapshot,
  offer: PlatformContractOffer,
): PlatformDealQuote | null {
  const base = getPlatformDealQuote(
    state,
    offer.hardwareCompanyId,
    offer.platformId,
    offer.softwareCompanyId,
    offer.ipId,
    offer.installments,
    true,
  );
  if (!base) return null;
  return {
    ...base,
    funding: offer.funding,
    royaltyDiscount: offer.royaltyDiscount,
    royaltyAvailable: offer.method === 'royalty',
    equityInvestment: offer.equityInvestment,
    equityStake: offer.equityStake,
    equityAvailable: offer.method === 'equity',
  };
}

function expirePlatformContracts(state: MonthSnapshot, monthIndex: number): void {
  state.platformContracts = (state.platformContracts ?? []).filter(
    (contract) =>
      contract.installmentsRemaining > 0 &&
      contract.endIndex >= monthIndex &&
      Boolean(findConsole(state, contract.platformId)?.active),
  );
}

function findActivePlatformContractForIp(
  state: MonthSnapshot,
  softwareCompanyId: string,
  ipId: string,
  monthIndex: number,
): PlatformExclusivityContract | undefined {
  return activePlatformContracts(state, monthIndex).find(
    (contract) =>
      contract.softwareCompanyId === softwareCompanyId && contract.ipId === ipId,
  );
}

function consumePlatformContractInstallment(
  state: MonthSnapshot,
  softwareCompanyId: string,
  ipId: string,
  monthIndex: number,
): void {
  const contract = findActivePlatformContractForIp(state, softwareCompanyId, ipId, monthIndex);
  if (!contract) return;
  contract.installmentsRemaining = Math.max(0, contract.installmentsRemaining - 1);
}

function platformDealMethodLabel(method: PlatformContractMethod): string {
  return method === 'funding'
    ? '開発資金援助'
    : method === 'royalty'
      ? 'ロイヤルティ優遇'
      : '資本提携';
}

export function applyPlatformContract(
  state: MonthSnapshot,
  memory: SimMemory,
  quote: PlatformDealQuote,
  method: PlatformContractMethod,
  monthIndex: number,
  events: SimEvent[],
): PlatformExclusivityContract | null {
  const hardware = findCompany(state, quote.hardwareId);
  const software = findCompany(state, quote.softwareId);
  const platform = findConsole(state, quote.platformId);
  if (!hardware || !software || !platform) return null;
  const cashCost =
    method === 'funding'
      ? quote.funding
      : method === 'equity'
        ? quote.equityInvestment
        : 0;
  if (hardware.cash < cashCost) return null;
  if (method === 'royalty' && !quote.royaltyAvailable) return null;
  if (method === 'equity' && !quote.equityAvailable) return null;
  const contract: PlatformExclusivityContract = {
    id: `pc-${memory.nextPlatformContractId++}`,
    hardwareCompanyId: quote.hardwareId,
    softwareCompanyId: quote.softwareId,
    platformId: quote.platformId,
    ipId: quote.franchise.ipId,
    ipTitle: quote.franchise.ipTitle,
    method,
    startIndex: monthIndex,
    endIndex: monthIndex + 120,
    installmentsRemaining: quote.installments,
    installmentsTotal: quote.installments,
    funding: method === 'funding' ? quote.funding : 0,
    royaltyDiscount: method === 'royalty' ? quote.royaltyDiscount : 0,
    equityStake: method === 'equity' ? quote.equityStake : 0,
    equityInvestment: method === 'equity' ? quote.equityInvestment : 0,
  };
  if (method === 'funding') {
    hardware.month.costs.platformDeal += quote.funding;
    software.month.revenue.platformSupport += quote.funding;
  } else if (method === 'equity') {
    hardware.month.capitalFlow -= quote.equityInvestment;
    software.month.capitalFlow += quote.equityInvestment;
    const holdings = hardware.equityHoldings ?? [];
    const existing = holdings.find((holding) => holding.companyId === software.id);
    if (existing) {
      existing.percent += quote.equityStake;
      existing.invested += quote.equityInvestment;
    } else {
      holdings.push({
        companyId: software.id,
        percent: quote.equityStake,
        invested: quote.equityInvestment,
      });
    }
    hardware.equityHoldings = holdings;
  }
  state.platformContracts.push(contract);
  const methodDetail =
    method === 'funding'
      ? `資金援助 ${quote.funding.toFixed(1)}億円`
      : method === 'royalty'
        ? `プラットフォーム・ロイヤルティを${(quote.royaltyDiscount * 100).toFixed(1)}ポイント減免`
        : `株式${(quote.equityStake * 100).toFixed(1)}%を${quote.equityInvestment.toFixed(1)}億円で取得`;
  pushEvent(state, events, {
    kind: 'platform_deal',
    importance: 3,
    headline: `${hardware.shortName}、「${quote.franchise.ipTitle}」の次回作を自社ハードへ`,
    deck: `「${platform.name}」向けに次${quote.installments}作の独占契約。${platformDealMethodLabel(method)}：${methodDetail}。`,
    companyId: hardware.id,
    consoleId: platform.id,
    contributors: [hardware.id, software.id],
    tone: 'positive',
  });
  return contract;
}

function platformContractForRoyalty(
  state: MonthSnapshot,
  softwareCompanyId: string,
  ipId: string,
  platformId: string,
  monthIndex: number,
): PlatformExclusivityContract | undefined {
  return activePlatformContracts(state, monthIndex).find(
    (contract) =>
      contract.softwareCompanyId === softwareCompanyId &&
      contract.platformId === platformId &&
      contract.ipId === ipId,
  );
}

function isYearTitle(title: string): boolean {
  return /['’]\d{2}|\d{4}$/.test(title);
}

function uniqueTitle(base: string, memory: SimMemory, fallbackSuffix: string): string {
  if (!memory.usedTitles.has(base)) return base;
  for (let attempt = 1; attempt < 20; attempt += 1) {
    const candidate = `${base}${fallbackSuffix}${attempt > 1 ? ` ${attempt}` : ''}`;
    if (!memory.usedTitles.has(candidate)) return candidate;
  }
  return `${base}${fallbackSuffix}${Date.now()}`;
}

function generateNewTitle(genre: GenreId, memory: SimMemory, rng: Rng): string {
  const prefixes = TITLE_PREFIXES[genre];
  const suffixes = TITLE_SUFFIXES[genre];
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const title = `${rng.pick(prefixes)}${rng.pick(suffixes)}`;
    if (!memory.usedTitles.has(title)) return title;
  }
  return uniqueTitle(`${rng.pick(prefixes)}${rng.pick(suffixes)}`, memory, '・改');
}

interface GameIdentity {
  title: string;
  ipId: string;
  ipTitle: string;
  seriesNumber: number;
  ipBonus: number;
  isSequel: boolean;
}

function chooseGameIdentity(
  state: MonthSnapshot,
  memory: SimMemory,
  company: CompanyState,
  genre: GenreId,
  monthIndex: number,
  rng: Rng,
  launchTitle: boolean,
  allowedPlatformId?: string,
): GameIdentity {
  const entries = collectLatestIpEntries(state, company.id, genre);
  const eligible = entries.filter((entry) => {
    if (entry.kind !== 'game' || !entry.game) return false;
    const game = entry.game;
    if (isYearTitle(entry.ipTitle)) return false;
    if (entry.seriesNumber >= SERIES_SUFFIXES.length + 1) return false;
    if (!canContinueFranchise(state, company.id, entry.ipId, game.lifetimeUnits)) return false;
    if (monthIndex - game.releaseIndex < (launchTitle ? 2 : 6)) return false;
    if (allowedPlatformId) {
      const contract = findActivePlatformContractForIp(state, company.id, entry.ipId, monthIndex);
      if (contract && contract.platformId !== allowedPlatformId) return false;
    }
    return true;
  });

  const topFranchiseUnits = eligible.reduce(
    (max, entry) =>
      Math.max(max, franchiseCumulativeUnits(state, company.id, entry.ipId)),
    0,
  );
  const sequelChance = launchTitle
    ? 0.95
    : clamp(0.4 + (topFranchiseUnits / 2_000_000) * 0.45, 0.4, 0.9);
  if (eligible.length > 0 && rng.chance(sequelChance)) {
    const chosen = rng.weighted(
      eligible.map((entry) => ({
        value: entry,
        weight: Math.max(1, (entry.game?.lifetimeUnits ?? 0) / 20_000),
      })),
    );
    const previousGame = chosen.game;
    if (previousGame) {
      const nextSeries = Math.min(SERIES_SUFFIXES.length + 1, chosen.seriesNumber + 1);
      const suffix = SERIES_SUFFIXES[nextSeries - 2] ?? 'X';
      const title = uniqueTitle(`${chosen.ipTitle}${suffix}`, memory, '・続');
      const ipBonus = sequelIpBonus(
        nextSeries,
        franchiseCumulativeUnits(state, company.id, chosen.ipId),
      );
      return {
        title,
        ipId: chosen.ipId,
        ipTitle: chosen.ipTitle,
        seriesNumber: nextSeries,
        ipBonus,
        isSequel: true,
      };
    }
  }

  const title = generateNewTitle(genre, memory, rng);
  return {
    title,
    ipId: `ip-${memory.nextIpId++}`,
    ipTitle: title,
    seriesNumber: 1,
    ipBonus: 1,
    isSequel: false,
  };
}

function hasHitInGenre(state: MonthSnapshot, companyId: string, genre: GenreId): boolean {
  return state.games.some(
    (game) => game.ownerId === companyId && game.genre === genre && game.lifetimeUnits >= 500_000,
  );
}

function getFlagshipContinuationGenre(
  state: MonthSnapshot,
  companyId: string,
  monthIndex: number,
): GenreId | undefined {
  let bestGenre: GenreId | undefined;
  let bestScore = 0;
  for (const genre of GENRE_IDS) {
    for (const entry of collectLatestIpEntries(state, companyId, genre)) {
      if (entry.kind !== 'game' || !entry.game) continue;
      const game = entry.game;
      if (!game.active || isYearTitle(entry.ipTitle)) continue;
      if (entry.seriesNumber >= SERIES_SUFFIXES.length + 1) continue;
      if (!canContinueFranchise(state, companyId, entry.ipId, game.lifetimeUnits)) continue;
      if (monthIndex - game.releaseIndex < 6) continue;
      const score =
        franchiseCumulativeUnits(state, companyId, entry.ipId) *
        (1 + Math.min(0.5, entry.seriesNumber * 0.03));
      if (score > bestScore) {
        bestScore = score;
        bestGenre = genre;
      }
    }
  }
  return bestGenre;
}

function chooseGenre(
  state: MonthSnapshot,
  company: CompanyState,
  monthIndex: number,
  rng: Rng,
  preferHit: boolean,
  avoidGenre?: GenreId,
): GenreId {
  const distributionTotal = MARKET_IDS.reduce((sum, market) => sum + company.distribution[market], 0);
  const flagshipGenre = getFlagshipContinuationGenre(state, company.id, monthIndex);
  return rng.weighted(
    GENRE_IDS.map((genre) => {
      const trend = interpolateYearly(GENRES[genre].yearlyTrend, monthIndex);
      let marketFit = 0;
      for (const market of MARKET_IDS) {
        marketFit += (company.distribution[market] / Math.max(1, distributionTotal)) * MARKETS[market].genrePreference[genre];
      }
      let weight = Math.pow(company.genreAffinity[genre], 2.1) * trend * marketFit;
      if (hasHitInGenre(state, company.id, genre)) {
        const bestHit = state.games
          .filter(
            (game) =>
              game.ownerId === company.id && game.genre === genre && game.lifetimeUnits >= 500_000,
          )
          .reduce((max, game) => Math.max(max, game.lifetimeUnits), 0);
        weight *= 1 + Math.min(0.75, (bestHit / 5_000_000) * 0.65);
      }
      if (preferHit && hasHitInGenre(state, company.id, genre)) weight *= 1.45;
      if (genre === flagshipGenre) weight *= 2.2;
      if (avoidGenre && genre === avoidGenre) weight *= 0.25;
      if (company.kind === 'hardware') {
        weight *= 1.08;
      }
      return { value: genre, weight: weight * (0.78 + rng.next() * 0.44) };
    }),
  );
}

function chooseGameScale(company: CompanyState, rng: Rng): 'small' | 'medium' | 'large' {
  const cash = company.cash;
  const largeBase = cash < 40 ? 0.03 : cash < 80 ? 0.1 : cash < 150 ? 0.25 : cash < 300 ? 0.4 : 0.5;
  const smallBase = cash < 40 ? 0.5 : cash < 80 ? 0.3 : cash < 150 ? 0.15 : 0.1;
  const large = clamp(largeBase + (company.risk - 50) / 500, 0, 0.68);
  const small = clamp(smallBase, 0.05, 0.55);
  const medium = Math.max(0.08, 1 - large - small);
  return rng.weighted([
    { value: 'small' as const, weight: small },
    { value: 'medium' as const, weight: medium },
    { value: 'large' as const, weight: large },
  ]);
}

/** 1980年代は開発環境が単純で、ソフトの開発期間が短い。 */
export function softwareDevelopmentMonths(baseMonths: number, startIndex: number): number {
  return Math.max(3, Math.round(baseMonths * (yearOf(startIndex) <= 1989 ? 0.75 : 1)));
}

function gameScaleDuration(scale: 'small' | 'medium' | 'large', rng: Rng, startIndex = 0): number {
  let base: number;
  if (scale === 'small') base = 6 + rng.int(3);
  else if (scale === 'medium') base = 12 + rng.int(5);
  else base = 18 + rng.int(5);
  return softwareDevelopmentMonths(base, startIndex);
}

/** ハードの世代が上がるほど、設計・検証に時間がかかる。 */
export function consoleDevelopmentMonths(
  design: ConsoleDesign,
  generation: number,
  startIndex: number,
  isEntrant: boolean,
): number {
  const base = computeConsoleDevMonths(design);
  const eraFactor = yearOf(startIndex) <= 1989 ? 0.75 : 1;
  const generationFactor = 1 + Math.max(0, generation - 1) * 0.12;
  const entrantDiscount = isEntrant ? 4 : 0;
  return Math.max(12, Math.round(base * eraFactor * generationFactor) - entrantDiscount);
}

function gameScaleBudget(scale: 'small' | 'medium' | 'large', rng: Rng): number {
  if (scale === 'small') return 1.4 + rng.next() * 0.8;
  if (scale === 'medium') return 3.2 + rng.next() * 2.4;
  return 7.5 + rng.next() * 4.5;
}

function gameScalePrice(scale: 'small' | 'medium' | 'large'): number {
  if (scale === 'small') return 4_800;
  if (scale === 'medium') return 5_800;
  return 6_800;
}

/** COMが利益を狙う価格。規模・品質・発売からの年数で見直す。 */
export function aiGamePriceTarget(
  scale: Scale,
  quality: number,
  ageMonths: number,
  isSequel: boolean,
): number {
  const base = scale === 'small' ? 6_400 : scale === 'medium' ? 7_400 : 8_400;
  const qualityAdjust = clamp((quality - 65) * 20, -600, 600);
  const ageFactor = ageMonths >= 48 ? 0.8 : ageMonths >= 24 ? 0.9 : 1;
  const sequelAdjust = isSequel ? 300 : 0;
  const raw = (base + qualityAdjust + sequelAdjust) * ageFactor;
  return clamp(Math.round(raw / 100) * 100, 2_800, 12_000);
}

function gameScaleMarketing(scale: 'small' | 'medium' | 'large', company: CompanyState, rng: Rng): number {
  const base = scale === 'small' ? 0.4 : scale === 'medium' ? 1.0 : 2.4;
  const power = 0.7 + (company.marketingPower / 100) * 0.6;
  return clamp(base * power * (0.82 + rng.next() * 0.36), 0.2, 6);
}

/** COM企業の制作力。人間の開発ライン補正と同等の競争力を持たせるための補正。 */
function aiQualityBonus(company: CompanyState): number {
  return clamp(1.8 + company.brand / 55, 1.5, 5);
}

export interface PlatformPerformance {
  /** 0〜1.1の体験性能スコア。高いほどゲームの品質と市場需要を押し上げる。 */
  score: number;
  /** グラフィック・音・ロード性能を重み付けした生スコア。 */
  experience: number;
  /** そのジャンル・規模でのレビュー品質ボーナス。 */
  qualityBonus: number;
}

/**
 * 高性能ハードほど、ソフトのグラフィック・サウンド・ロード性能を使った
 * 体験価値が高まり、品質と市場での売れ行きに反映される。
 */
export function getPlatformPerformance(
  specs: ConsoleSpecs | undefined,
  genre: GenreId,
  scale: Scale,
  monthIndex: number,
): PlatformPerformance {
  if (!specs) {
    return { score: 0, experience: 0, qualityBonus: 0 };
  }
  const genreDef = GENRES[genre];
  const threeDAdoption = interpolateYearly(THREE_D_ADOPTION_BY_YEAR, Math.max(0, monthIndex));
  const threeDWeight = clamp(threeDAdoption * (genreDef?.threeDAffinity ?? 0.5), 0.05, 0.95);
  const graphics = specs.twoD * (1 - threeDWeight) + specs.threeD * threeDWeight;
  const experience = graphics * 0.68 + specs.audio * 0.17 + specs.load * 0.15;
  const score = clamp((experience - 55) / 20, 0, 1.1);
  const qualityScale = scale === 'small' ? 0.7 : scale === 'large' ? 1.3 : 1;
  return {
    score,
    experience,
    qualityBonus: Math.round(score * 5 * qualityScale),
  };
}

/**
 * 高性能ハードのユーザーはソフトにより高い体験価値を求めるため、
 * 同じ普及台数でもソフト需要が増える。ジャンルに依存しない市場全体の倍率。
 */
export function getPlatformSoftwareDemandFactor(
  specs: ConsoleSpecs | undefined,
  monthIndex: number,
): number {
  if (!specs) return 1;
  const threeDAdoption = interpolateYearly(THREE_D_ADOPTION_BY_YEAR, Math.max(0, monthIndex));
  const threeDWeight = clamp(threeDAdoption, 0.05, 0.95);
  const graphics = specs.twoD * (1 - threeDWeight) + specs.threeD * threeDWeight;
  const experience = graphics * 0.68 + specs.audio * 0.17 + specs.load * 0.15;
  const score = clamp((experience - 55) / 20, 0, 1.1);
  return 1 + score * 0.3;
}

function computeGameQuality(
  company: CompanyState,
  genre: GenreId,
  scale: 'small' | 'medium' | 'large',
  platformSpecsValue: ConsoleSpecs | undefined,
  isLaunchTitle: boolean,
  isSequel: boolean,
  rng: Rng,
  bonus = 0,
  monthIndex = 0,
): number {
  const base =
    42 +
    company.softwareStrength * 0.32 +
    (company.genreAffinity[genre] - 1) * 32 +
    (company.morale - 70) * 0.05;
  const scaleBonus = scale === 'small' ? -4 : scale === 'medium' ? 0 : 5;
  const launchBonus = isLaunchTitle ? 3 : 0;
  const sequelBonus = isSequel ? 2 : 0;
  const difficultyPenalty = platformSpecsValue
    ? platformSpecsValue.devDifficulty > 65
      ? -3
      : platformSpecsValue.devDifficulty > 45
        ? -1
        : 0
    : 0;
  const platformBonus = platformSpecsValue
    ? getPlatformPerformance(platformSpecsValue, genre, scale, monthIndex).qualityBonus
    : 0;
  return clamp(
    Math.round(
      base +
        scaleBonus +
        launchBonus +
        sequelBonus +
        difficultyPenalty +
        platformBonus +
        rng.normal(0, 5.5) +
        bonus,
    ),
    25,
    96,
  );
}

interface GameDraft {
  owner: CompanyState;
  title: string;
  genre: GenreId;
  platformId: string;
  scale: 'small' | 'medium' | 'large';
  startIndex: number;
  totalMonths: number;
  releaseIndex: number;
  quality: number;
  price: number;
  marketingBudget: number;
  totalBudget: number;
  ipId: string;
  ipTitle: string;
  seriesNumber: number;
  ipBonus: number;
  lineId?: string;
  markets?: Partial<Record<MarketId, MarketLaunchMode>>;
  initialPrint?: number | null;
  isLaunchTitle: boolean;
  isSequel: boolean;
  isPort?: boolean;
  isBreakout?: boolean;
  portedFromGameId?: string;
  funderId?: string;
}

function addGameProject(
  state: MonthSnapshot,
  memory: SimMemory,
  draft: GameDraft,
): GameProjectState {
  const project: GameProjectState = {
    id: `gp-${memory.nextGameProjectId++}`,
    ownerId: draft.owner.id,
    title: draft.title,
    genre: draft.genre,
    platformId: draft.platformId,
    scale: draft.scale,
    startIndex: draft.startIndex,
    totalBudget: draft.totalBudget,
    monthlyBudget: draft.totalBudget / Math.max(1, draft.totalMonths),
    spent: 0,
    releaseIndex: draft.releaseIndex,
    totalMonths: draft.totalMonths,
    quality: draft.quality,
    marketingBudget: draft.marketingBudget,
    price: draft.price,
    ipId: draft.ipId,
    ipTitle: draft.ipTitle,
    seriesNumber: draft.seriesNumber,
    ipBonus: draft.ipBonus,
    lineId: draft.lineId,
    markets: draft.markets,
    initialPrint: draft.initialPrint ?? null,
    isLaunchTitle: draft.isLaunchTitle,
    isSequel: draft.isSequel,
    isPort: draft.isPort,
    isBreakout: draft.isBreakout,
    portedFromGameId: draft.portedFromGameId,
    funderId: draft.funderId,
    status: 'active',
  };
  memory.usedTitles.add(draft.title);
  state.gameProjects.push(project);
  return project;
}

function createFlagshipGameProject(
  state: MonthSnapshot,
  memory: SimMemory,
  owner: CompanyState,
  consoleProject: ConsoleProjectState,
  rng: Rng,
): GameProjectState | null {
  const genre = chooseGenre(state, owner, state.index, rng, true);
  const identity = chooseGameIdentity(
    state,
    memory,
    owner,
    genre,
    state.index,
    rng,
    true,
    consoleProject.consoleId,
  );
  const devMonths = Math.max(12, consoleProject.targetLaunchIndex - state.index - 1);
  const totalBudget = clamp(9.5 + rng.next() * 5.5 + (owner.softwareStrength / 100) * 1.5, 9, 17);
  const marketingBudget = clamp(
    (consoleProject.isEntrant ? 3.4 : 4.3) + (owner.marketingPower / 100) * 1.8 + rng.next() * 2,
    2,
    7.5,
  );
  const quality = computeGameQuality(
    owner,
    genre,
    'large',
    consoleProject.specs,
    true,
    identity.isSequel,
    rng,
    aiQualityBonus(owner),
    state.index,
  );
  return addGameProject(state, memory, {
    owner,
    title: identity.title,
    genre,
    platformId: consoleProject.consoleId,
    scale: 'large',
    startIndex: state.index,
    totalMonths: devMonths,
    releaseIndex: consoleProject.targetLaunchIndex,
    quality,
    price: 6_800,
    marketingBudget,
    totalBudget,
    ipId: identity.ipId,
    ipTitle: identity.ipTitle,
    seriesNumber: identity.seriesNumber,
    ipBonus: identity.ipBonus,
    isLaunchTitle: true,
    isSequel: identity.isSequel,
  });
}

function adjustReleaseForSeason(
  completionIndex: number,
  company: CompanyState,
): number {
  const baseScore = seasonScore(completionIndex, company);
  let bestIndex = completionIndex;
  let bestScore = baseScore;
  for (let shift = 1; shift <= 2; shift += 1) {
    const candidate = Math.min(SIMULATION_MONTHS - 1, completionIndex + shift);
    const score = seasonScore(candidate, company);
    if (score > bestScore) {
      bestScore = score;
      bestIndex = candidate;
    }
  }
  return bestScore > baseScore * 1.07 ? bestIndex : completionIndex;
}

function seasonScore(monthIndex: number, company: CompanyState): number {
  const season = seasonIndex(monthIndex);
  let score = 0;
  let total = 0;
  for (const market of MARKET_IDS) {
    const weight = Math.max(0.05, company.distribution[market] / 100);
    score += weight * MARKETS[market].seasonalitySoftware[season];
    total += weight;
  }
  return score / Math.max(0.01, total);
}

interface PlatformCandidate {
  consoleId: string;
  specs: ConsoleSpecs;
  ownerId: string;
  price: number;
  royaltyRate: number;
  installedBase: number;
  launchIndex: number;
  targetLaunchIndex?: number;
  isFuture: boolean;
  isOwn: boolean;
  announced: boolean;
}

function effectivePlatformBase(
  company: CompanyState,
  console: Pick<ConsoleState, 'installedBase'>,
): number {
  let total = 0;
  for (const market of MARKET_IDS) {
    if (!companyHasMarketAccess(company, market, false)) continue;
    total += console.installedBase[market] * (0.4 + company.distribution[market] / 190);
  }
  return total;
}

function projectedPlatformBase(
  company: CompanyState,
  owner: CompanyState,
  console: { installedBase?: Record<MarketId, number> },
): number {
  if (console.installedBase) {
    return effectivePlatformBase(company, { installedBase: console.installedBase });
  }
  let sharedMarkets = 0;
  for (const market of MARKET_IDS) {
    if (
      companyHasMarketAccess(company, market, false) &&
      (owner.home === market || owner.distribution[market] > 0)
    ) {
      sharedMarkets += 1;
    }
  }
  if (sharedMarkets === 0) return 0;
  // まだ発売前の本体は、オーナーのブランドと実績から期待値を置く。
  const projected =
    owner.brand * 20_000 +
    (owner.kind === 'hardware' ? 200_000 : 0) +
    (owner.hasMillionSeller ? 80_000 : 0) +
    owner.softwareStrength * 1_500;
  return projected * 0.7 * sharedMarkets;
}

function findPlatformCandidates(
  state: MonthSnapshot,
  company: CompanyState,
  genre: GenreId,
  monthIndex: number,
  approxDuration: number,
): PlatformCandidate[] {
  const candidates: PlatformCandidate[] = [];

  for (const console of state.consoles) {
    if (!console.active) continue;
    const owner = findCompany(state, console.ownerId);
    if (!owner) continue;
    if (monthIndex - console.launchIndex > 72) continue;
    if (effectivePlatformBase(company, console) <= 0) continue;
    candidates.push({
      consoleId: console.id,
      specs: console.specs,
      ownerId: console.ownerId,
      price: console.price,
      royaltyRate: console.royaltyRate,
      installedBase: effectivePlatformBase(company, console),
      launchIndex: console.launchIndex,
      isFuture: false,
      isOwn: console.ownerId === company.id,
      announced: true,
    });
  }

  for (const project of state.consoleProjects) {
    if (project.status !== 'active') continue;
    if (project.targetLaunchIndex > SIMULATION_MONTHS - 1) continue;
    if (project.targetLaunchIndex - monthIndex > approxDuration + 10) continue;
    const owner = findCompany(state, project.ownerId);
    if (!owner) continue;
    if (projectedPlatformBase(company, owner, {}) <= 0) continue;
    candidates.push({
      consoleId: project.consoleId,
      specs: project.specs,
      ownerId: project.ownerId,
      price: project.price,
      royaltyRate: project.royaltyRate,
      installedBase: projectedPlatformBase(company, owner, {}),
      launchIndex: project.targetLaunchIndex,
      targetLaunchIndex: project.targetLaunchIndex,
      isFuture: true,
      isOwn: project.ownerId === company.id,
      announced: project.announced,
    });
  }

  return candidates;
}

function choosePlatformForGame(
  state: MonthSnapshot,
  company: CompanyState,
  genre: GenreId,
  scale: 'small' | 'medium' | 'large',
  monthIndex: number,
  rng: Rng,
  forcedConsoleId?: string,
): PlatformCandidate | null {
  const approxDuration = gameScaleDuration(scale, rng, monthIndex);
  const candidates = findPlatformCandidates(state, company, genre, monthIndex, approxDuration);
  if (forcedConsoleId) {
    const forced = candidates.find((candidate) => candidate.consoleId === forcedConsoleId);
    if (forced) return forced;
    const forcedConsole = state.consoles.find(
      (console) => console.id === forcedConsoleId && console.active,
    );
    const forcedOwner = forcedConsole ? findCompany(state, forcedConsole.ownerId) : undefined;
    if (forcedConsole && forcedOwner) {
      return {
        consoleId: forcedConsole.id,
        specs: forcedConsole.specs,
        ownerId: forcedConsole.ownerId,
        price: forcedConsole.price,
        royaltyRate: forcedConsole.royaltyRate,
        installedBase: effectivePlatformBase(company, forcedConsole),
        launchIndex: forcedConsole.launchIndex,
        isFuture: false,
        isOwn: forcedConsole.ownerId === company.id,
        announced: true,
      };
    }
  }
  if (candidates.length === 0) return null;

  const genreDef = GENRES[genre];
  const threeDWeight = clamp(
    interpolateYearly(THREE_D_ADOPTION_BY_YEAR, monthIndex) + MARKETS[company.home].threeDModifier,
    0.05,
    0.95,
  );
  const techWeight = clamp(threeDWeight * genreDef.threeDAffinity, 0.08, 0.9);

  let best: PlatformCandidate | null = null;
  let bestScore = -Infinity;
  for (const candidate of candidates) {
    const techFit = (candidate.specs.twoD * (1 - techWeight) + candidate.specs.threeD * techWeight) / 100;
    const priceValue = clamp((24_800 - candidate.price) / 24_800, -1.2, 0.8);
    const ownBias = candidate.isOwn ? (company.kind === 'hardware' ? 0.38 : 0.28) : 0;
    const futurePenalty = candidate.isFuture ? 0.14 : 0;
    const announcementBonus = candidate.isFuture && candidate.announced ? 0.05 : 0;
    const age = candidate.isFuture
      ? -1
      : monthIndex - (findConsole(state, candidate.consoleId)?.launchIndex ?? monthIndex);
    const agePenalty = age > 84 ? 0.3 : age > 60 ? 0.18 : 0;
    const platformPerformance = getPlatformPerformance(candidate.specs, genre, scale, monthIndex);
    const score =
      Math.log10(1 + Math.max(0, candidate.installedBase)) * 1.25 +
      techFit * 0.62 +
      platformPerformance.score * 0.3 +
      (findCompany(state, candidate.ownerId)?.brand ?? 50) / 100 * 0.22 +
      priceValue * 0.14 -
      candidate.royaltyRate * 1.2 +
      ownBias -
      futurePenalty +
      announcementBonus -
      agePenalty +
      rng.normal(0, 0.12);
    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }
  return best;
}

function addReleaseEvent(
  state: MonthSnapshot,
  monthIndex: number,
  events: SimEvent[],
): void {
  const releases = state.games.filter(
    (game) => !game.isLegacy && game.releaseIndex === monthIndex && !game.isLaunchTitle,
  );
  if (releases.length === 0) return;
  const sorted = [...releases].sort((a, b) => {
    const score = (game: GameState) =>
      game.quality +
      (game.scale === 'large' ? 8 : game.scale === 'medium' ? 2 : 0) +
      (game.isSequel ? 4 : 0) +
      game.marketingBudget * 2;
    return score(b) - score(a);
  });
  const game = sorted[0];
  const owner = findCompany(state, game.ownerId);
  if (!owner) return;
  const extra = sorted.length > 1 ? ` ほか${sorted.length - 1}本。` : '';
  const source = game.isPort
    ? state.games.find((candidate) => candidate.id === game.portedFromGameId)
    : undefined;
  const headline = game.isPort
    ? `移植「${game.title}」、${platformName(state, game.platformId)}で発売`
    : `${game.quality >= 83 ? '高評価' : '新作'}「${game.title}」、${platformName(state, game.platformId)}で発売`;
  const sellerNote =
    systemSellerGameScore(game, monthIndex) > 0.9 ? ' シリーズ人気がハード販売を牽引する。' : '';
  const deck = game.isPort
    ? `${owner.shortName}の${GENRES[game.genre].name}。${source ? `${platformName(state, source.platformId)}から` : ''}移植し、レビューは${game.quality}点。${extra}${sellerNote}`
    : `${owner.shortName}の${GENRES[game.genre].name}。レビューは${game.quality}点。${extra}${sellerNote}`;
  pushEvent(state, events, {
    kind: game.isPort ? 'port_release' : game.isSequel ? 'sequel' : 'game_release',
    importance: game.quality >= 83 || (game.isSequel && game.scale === 'large') ? 3 : 2,
    headline,
    deck,
    companyId: owner.id,
    contributors: [owner.id],
    tone: 'positive',
  });

  // 新作の陰になっても、移植版の発売は別報として残す。
  const port = releases
    .filter((candidate) => candidate.isPort && candidate.id !== game.id)
    .sort((a, b) => b.quality - a.quality)[0];
  if (port) {
    const portOwner = findCompany(state, port.ownerId);
    if (portOwner) {
      pushEvent(state, events, {
        kind: 'port_release',
        importance: 2,
        headline: `移植「${port.title}」、${platformName(state, port.platformId)}で発売`,
        deck: `${portOwner.shortName}の${GENRES[port.genre].name}。レビューは${port.quality}点。`,
        companyId: portOwner.id,
        contributors: [portOwner.id],
        tone: 'positive',
      });
    }
  }
}

function maybeStartRegularGameProject(
  state: MonthSnapshot,
  memory: SimMemory,
  company: CompanyState,
  monthIndex: number,
  rng: Rng,
): boolean {
  if (company.status !== 'active') return false;
  const activeRegular = getLatestRegularProjectCount(state, company.id);
  if (activeRegular >= company.devSlots) return false;
  const chance = activeRegular === 0 ? 1 : 0.62;
  if (!rng.chance(chance)) return false;
  if (monthIndex > SIMULATION_MONTHS - 7) return false;

  let scale = chooseGameScale(company, rng);
  const reserve = getCompanyReserve(company, state);
  const budgets: Record<'small' | 'medium' | 'large', number> = { small: 2.3, medium: 6.0, large: 13.0 };

  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (company.cash < reserve + budgets[scale]) {
      scale = scale === 'large' ? 'medium' : 'small';
      continue;
    }
    break;
  }
  if (company.cash < reserve + budgets[scale]) return false;

  const genre = chooseGenre(state, company, monthIndex, rng, false);
  const identity = chooseGameIdentity(state, memory, company, genre, monthIndex, rng, false);
  const exclusiveContract = findActivePlatformContractForIp(
    state,
    company.id,
    identity.ipId,
    monthIndex,
  );
  const platform = choosePlatformForGame(
    state,
    company,
    genre,
    scale,
    monthIndex,
    rng,
    exclusiveContract?.platformId,
  );
  if (!platform) return false;

  const devMonths = gameScaleDuration(scale, rng, monthIndex);
  const completion = monthIndex + devMonths;
  let releaseIndex = completion;

  const futureProject = platform.isFuture
    ? state.consoleProjects.find((project) => project.consoleId === platform.consoleId && project.status === 'active')
    : undefined;
  if (futureProject) {
    releaseIndex = Math.max(completion, futureProject.targetLaunchIndex + rng.int(3));
  } else {
    releaseIndex = adjustReleaseForSeason(completion, company);
  }
  if (releaseIndex > SIMULATION_MONTHS - 1) return false;
  const quality = computeGameQuality(
    company,
    genre,
    scale,
    platform.specs,
    false,
    identity.isSequel,
    rng,
    aiQualityBonus(company),
    monthIndex,
  );
  const totalBudget = gameScaleBudget(scale, rng) * (identity.isSequel ? 1.1 : 1);
  const marketingBudget = gameScaleMarketing(scale, company, rng) * (identity.isSequel ? 1.2 : 1);
  const price = aiGamePriceTarget(scale, quality, 0, identity.isSequel);

  addGameProject(state, memory, {
    owner: company,
    title: identity.title,
    genre,
    platformId: platform.consoleId,
    scale,
    startIndex: monthIndex,
    totalMonths: devMonths,
    releaseIndex,
    quality,
    price,
    marketingBudget,
    totalBudget,
    ipId: identity.ipId,
    ipTitle: identity.ipTitle,
    seriesNumber: identity.seriesNumber,
    ipBonus: identity.ipBonus,
    isLaunchTitle: false,
    isSequel: identity.isSequel,
  });
  if (exclusiveContract && exclusiveContract.platformId === platform.consoleId) {
    consumePlatformContractInstallment(state, company.id, identity.ipId, monthIndex);
  }
  return true;
}

function maybeStartGameProjects(
  state: MonthSnapshot,
  memory: SimMemory,
  monthIndex: number,
  rng: Rng,
  events: SimEvent[],
  skipCompanyIds: ReadonlySet<string> = new Set(),
): void {
  for (const company of state.companies) {
    if (company.status !== 'active' || skipCompanyIds.has(company.id)) continue;
    maybeStartRegularGameProject(state, memory, company, monthIndex, rng);
  }
}

function createEntrantSupportTitles(
  state: MonthSnapshot,
  memory: SimMemory,
  platformOwner: CompanyState,
  project: ConsoleProjectState,
  flagshipGenre: GenreId | undefined,
  rng: Rng,
  skipCompanyIds: ReadonlySet<string> = new Set(),
): void {
  const partners = state.companies
    .filter(
      (company) =>
        company.status === 'active' &&
        company.id !== platformOwner.id &&
        !skipCompanyIds.has(company.id) &&
        company.kind === 'software',
    )
    .sort((a, b) => b.softwareStrength - a.softwareStrength);

  const fallbackPartners = state.companies
    .filter(
      (company) =>
        company.status === 'active' &&
        company.id !== platformOwner.id &&
        !skipCompanyIds.has(company.id) &&
        company.kind === 'hardware',
    )
    .sort((a, b) => b.brand - a.brand);

  const selected = [...partners, ...fallbackPartners].slice(0, 2);
  for (const partner of selected) {
    const genre = chooseGenre(state, partner, state.index, rng, true, flagshipGenre);
    const identity = chooseGameIdentity(
      state,
      memory,
      partner,
      genre,
      state.index,
      rng,
      true,
      project.consoleId,
    );
    const releaseIndex = Math.min(
      SIMULATION_MONTHS - 1,
      project.targetLaunchIndex + rng.int(2),
    );
    const devMonths = Math.max(12, releaseIndex - state.index);
    const totalBudget = clamp(
      7.5 + rng.next() * 4 + (partner.softwareStrength / 100) * 2,
      7,
      14,
    );
    const marketingBudget = clamp(1.6 + rng.next() * 1.8, 1.2, 4.2);
    const quality = computeGameQuality(
      partner,
      genre,
      'large',
      project.specs,
      true,
      identity.isSequel,
      rng,
      aiQualityBonus(partner),
      state.index,
    );
    addGameProject(state, memory, {
      owner: partner,
      title: identity.title,
      genre,
      platformId: project.consoleId,
      scale: 'large',
      startIndex: state.index,
      totalMonths: devMonths,
      releaseIndex,
      quality,
      price: 6_800,
      marketingBudget,
      totalBudget,
      ipId: identity.ipId,
      ipTitle: identity.ipTitle,
      seriesNumber: identity.seriesNumber,
      ipBonus: identity.ipBonus,
      isLaunchTitle: true,
      isSequel: identity.isSequel,
      funderId: platformOwner.id,
    });
    const contract = findActivePlatformContractForIp(
      state,
      partner.id,
      identity.ipId,
      state.index,
    );
    if (contract && contract.platformId === project.consoleId) {
      consumePlatformContractInstallment(state, partner.id, identity.ipId, state.index);
    }
  }
}

function startupCompanyName(
  state: MonthSnapshot,
  market: MarketId,
  rng: Rng,
): string {
  const prefixes = STARTUP_NAME_PREFIXES[market];
  const suffixes = STARTUP_NAME_SUFFIXES[market];
  for (let attempt = 0; attempt < 400; attempt += 1) {
    const prefix = rng.pick(prefixes);
    const suffix = rng.pick(suffixes);
    const name = market === 'jp' ? `${prefix}${suffix}` : `${prefix} ${suffix}`;
    if (!state.companies.some((company) => company.name === name || company.shortName === name)) {
      return name;
    }
  }
  let n = 2;
  while (true) {
    const name = `${rng.pick(prefixes)}${market === 'jp' ? '' : ' '}${rng.pick(suffixes)} ${n}`;
    if (!state.companies.some((company) => company.name === name || company.shortName === name)) {
      return name;
    }
    n += 1;
  }
}

function createStartupCompany(
  state: MonthSnapshot,
  memory: SimMemory,
  market: MarketId,
  rng: Rng,
): CompanyState {
  memory.startupCounts[market] += 1;
  const serial = memory.startupCounts[market];
  const id = `startup-${market}-${serial}`;
  const name = startupCompanyName(state, market, rng);
  const preference = MARKETS[market].genrePreference;
  const primary = rng.weighted(
    GENRE_IDS.map((genre) => ({ value: genre, weight: preference[genre] })),
  );
  const secondary = rng.weighted(
    GENRE_IDS.filter((genre) => genre !== primary).map((genre) => ({
      value: genre,
      weight: preference[genre],
    })),
  );
  const affinity: Record<GenreId, number> = {
    rpg: 0.86 + rng.next() * 0.2,
    action: 0.86 + rng.next() * 0.2,
    sports: 0.86 + rng.next() * 0.2,
    sim: 0.86 + rng.next() * 0.2,
    family: 0.86 + rng.next() * 0.2,
    puzzle: 0.86 + rng.next() * 0.2,
    shooter: 0.86 + rng.next() * 0.2,
    adventure: 0.86 + rng.next() * 0.2,
  };
  affinity[primary] = 1.2 + rng.next() * 0.18;
  affinity[secondary] = 1.08 + rng.next() * 0.1;
  const seed: CompanySeedData = {
    id,
    name,
    shortName: name,
    nameEn: name.toUpperCase(),
    color: `hsl(${(serial * 47 + MARKET_HUE_OFFSETS[market]) % 360} 38% 46%)`,
    home: market,
    kind: 'software',
    cash: Math.round((17 + rng.next() * 17) * 10) / 10,
    debt: 1 + rng.int(5),
    brand: Math.round((8 + rng.next() * 13) * 10) / 10,
    tech: Math.round((16 + rng.next() * 17) * 10) / 10,
    softwareStrength: Math.round((30 + rng.next() * 17) * 10) / 10,
    marketingPower: Math.round((20 + rng.next() * 19) * 10) / 10,
    morale: Math.round((68 + rng.next() * 20) * 10) / 10,
    risk: Math.round((45 + rng.next() * 30) * 10) / 10,
    hardwareAmbition: Math.round((25 + rng.next() * 41) * 10) / 10,
    distribution: localDistribution(market, Math.round(42 + rng.next() * 25)),
    genreAffinity: affinity,
    devSlots: rng.chance(0.25) ? 3 : 2,
    hasMillionSeller: false,
    hitCount: 0,
    profile: `${MARKETS[market].name}で創業したばかりの小規模ソフト会社。${GENRES[primary].name}を得意とし、資金と販売網はまだ乏しい。`,
  };
  return makeCompany(seed);
}

function maybeAddNewEntrants(
  state: MonthSnapshot,
  memory: SimMemory,
  monthIndex: number,
  rng: Rng,
  events: SimEvent[],
): void {
  // 1986年1月の初期状態は、各市場10社のソフト会社と2〜3社のハードメーカーで固定する。
  if (monthIndex === 0) return;
  for (const market of MARKET_IDS) {
    const chance = startupChanceForMarket(market, memory.industryProfitMargin);
    if (!rng.chance(chance)) continue;
    const company = createStartupCompany(state, memory, market, rng);
    state.companies.push(company);
    memory.flags[`entrant:${company.id}`] = true;
    const topGenre = [...GENRE_IDS].sort(
      (a, b) => company.genreAffinity[b] - company.genreAffinity[a],
    )[0];
    pushEvent(state, events, {
      kind: 'company_entry',
      importance: 2,
      headline: `${company.name}、${MARKETS[market].name}でソフト会社を創業`,
      deck: `少人数の新興スタジオ。${topGenre ? GENRES[topGenre].name : 'ゲーム'}を得意とし、資金力は乏しいが次のヒットを狙う。`,
      companyId: company.id,
      contributors: [company.id],
      tone: 'positive',
    });
  }
}

function maybeExpandAiCompanies(
  state: MonthSnapshot,
  monthIndex: number,
  rng: Rng,
  events: SimEvent[],
  humanIds: ReadonlySet<string>,
): void {
  if (monthOf(monthIndex) !== 1) return;
  if (yearOf(monthIndex) < AI_OVERSEAS_EXPANSION_START_YEAR) return;
  for (const company of state.companies) {
    if (company.status !== 'active' || humanIds.has(company.id)) continue;
    if (company.cash < 20 || company.brand < 20) continue;
    const foreignMarkets = getEnterableWorldMarkets(company);
    if (foreignMarkets.length === 0) continue;
    const chance = clamp(
      0.25 + company.brand / 1500 + Math.max(0, company.cash - 40) / 5000,
      0.15,
      0.6,
    );
    if (!rng.chance(chance)) continue;
    const market = rng.pick(foreignMarkets);
    const mode = company.cash > 160 && company.brand > 55
      ? rng.weighted([
          { value: 'subsidiary' as const, weight: 0.45 },
          { value: 'agent' as const, weight: 0.35 },
          { value: 'export' as const, weight: 0.2 },
        ])
      : rng.weighted([
          { value: 'export' as const, weight: 0.55 },
          { value: 'agent' as const, weight: 0.3 },
          { value: 'oem' as const, weight: 0.15 },
        ]);
    company.distribution[market] = clamp(
      Math.round(28 + company.brand * 0.45 + rng.next() * 22),
      25,
      82,
    );
    company.tradeModes[market] = mode;
    pushEvent(state, events, {
      kind: 'market_entry',
      importance: 3,
      headline: `${company.name}、${MARKETS[market].name}市場へ進出`,
      deck: `${company.kind === 'hardware' ? '本体とソフト' : 'ソフト'}の販売を${MARKETS[market].name}で始める。本拠地以外の市場に打って出る動きが広がる。`,
      companyId: company.id,
      market,
      contributors: [company.id],
      tone: 'positive',
    });
  }
}

function choosePlatformContractMethod(
  quote: PlatformDealQuote,
  hardware: CompanyState,
  reserve: number,
): PlatformContractMethod | null {
  const canFunding = hardware.cash > quote.funding + reserve;
  const canEquity =
    quote.equityAvailable && hardware.cash > quote.equityInvestment + reserve;
  const styleSeed = [...hardware.id].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 3;
  const preference: PlatformContractMethod[] =
    styleSeed === 0
      ? ['equity', 'funding', 'royalty']
      : styleSeed === 1
        ? ['royalty', 'funding', 'equity']
        : ['funding', 'equity', 'royalty'];
  for (const method of preference) {
    if (method === 'royalty' && quote.royaltyAvailable) return method;
    if (method === 'funding' && canFunding) return method;
    if (method === 'equity' && canEquity) return method;
  }
  return null;
}

function processAiPlatformContracts(
  state: MonthSnapshot,
  memory: SimMemory,
  monthIndex: number,
  events: SimEvent[],
  humanIds: ReadonlySet<string>,
): void {
  if (monthIndex % 12 !== 0 || monthIndex === 0) return;
  const franchises = getFranchiseSummaries(state).filter(
    (franchise) =>
      findCompany(state, franchise.ownerId)?.kind === 'software' &&
      (humanIds.has(franchise.ownerId)
        ? franchise.canCourtNextSequel &&
          (franchise.latestRetailRevenue >= 25 || franchise.cumulativeUnits >= 1_000_000)
        : franchise.canSignNextSequel &&
          (franchise.latestRetailRevenue >= 70 || franchise.cumulativeUnits >= 3_000_000)),
  );
  if (franchises.length === 0) return;
  const activeContracts = activePlatformContracts(state, monthIndex);

  const hardwareCompanies = state.companies
    .filter(
      (company) =>
        company.status === 'active' &&
        !humanIds.has(company.id) &&
        activeConsolesOwned(state, company.id).length > 0,
    )
    .sort((a, b) => b.cash - a.cash);

  for (const hardware of hardwareCompanies) {
    const ownContracts = activeContracts.filter(
      (contract) => contract.hardwareCompanyId === hardware.id,
    );
    if (ownContracts.length >= 2) continue;
    if (ownContracts.some((contract) => monthIndex - contract.startIndex < 12)) continue;
    if (
      activePlatformOffers(state, monthIndex).some(
        (offer) => offer.hardwareCompanyId === hardware.id,
      )
    ) {
      continue;
    }
    const target = activeConsolesOwned(state, hardware.id).sort(
      (a, b) => totalInstalledBase(b) - totalInstalledBase(a),
    )[0];
    if (!target) continue;
    const reserve = getCompanyReserve(hardware, state);
    let acted = false;
    for (const franchise of franchises) {
      if (franchise.ownerId === hardware.id) continue;
      if (activeContracts.some((contract) => contract.ipId === franchise.ipId)) continue;
      const installmentsOptions = franchise.latestRetailRevenue >= 100 ? [2, 1] : [1];
      for (const installments of installmentsOptions) {
        const quote = getPlatformDealQuote(
          state,
          hardware.id,
          target.id,
          franchise.ownerId,
          franchise.ipId,
          installments,
          humanIds.has(franchise.ownerId),
        );
        if (!quote) continue;
        const method = choosePlatformContractMethod(quote, hardware, reserve);
        if (!method) continue;
        if (humanIds.has(franchise.ownerId)) {
          const rivalOffers = activePlatformOffers(state, monthIndex).filter(
            (offer) => offer.ipId === franchise.ipId,
          ).length;
          if (rivalOffers >= 2) continue;
          createPlatformOffer(state, memory, quote, method, monthIndex, events);
          acted = true;
          break;
        }
        const applied = applyPlatformContract(
          state,
          memory,
          quote,
          method,
          monthIndex,
          events,
        );
        if (applied) {
          activeContracts.push(applied);
          acted = true;
          break;
        }
      }
      if (acted) break;
    }
  }
}

function maybeStartConsoleProjects(
  state: MonthSnapshot,
  memory: SimMemory,
  monthIndex: number,
  rng: Rng,
  events: SimEvent[],
  skipCompanyIds: ReadonlySet<string> = new Set(),
): void {
  for (const company of state.companies) {
    if (company.status !== 'active' || skipCompanyIds.has(company.id)) continue;
    if (hasActiveConsoleProject(state, company.id)) continue;
    if (monthIndex > SIMULATION_MONTHS - 25) continue;

    const activeConsoles = activeConsolesOwned(state, company.id);
    const newestConsole = [...activeConsoles].sort((a, b) => b.launchIndex - a.launchIndex)[0];
    const isEntrant = company.kind === 'software';
    const startChance = isEntrant ? 0.28 : 0.45;
    let shouldConsider = false;

    if (isEntrant) {
      if (company.consoleIds.length > 0) continue;
      if (monthIndex < 6) continue;
      if (company.hardwareAmbition < 35) continue;
      const hardwareLines = company.hardwareDevelopmentLines ?? [];
      if (hardwareLines.length === 0) {
        if (company.cash < AI_HARDWARE_ENTRY_CASH_RESERVE + HARDWARE_LINE_OPEN_COST) continue;
        if (!rng.chance(startChance)) continue;
        company.hardwareDevelopmentLines = [
          { id: `${company.id}-hardware-line-1`, name: 'ハード開発ライン' },
        ];
        company.month.costs.organization += HARDWARE_LINE_OPEN_COST;
        continue;
      }
      if (company.cash < AI_HARDWARE_ENTRY_CASH_RESERVE) continue;
      shouldConsider = true;
    } else {
      if (newestConsole) {
        const age = monthIndex - newestConsole.launchIndex;
        if (age < 24) continue;
        shouldConsider = true;
      } else {
        // 一度ハードを出した会社が、次の柱を探している場合。
        if (company.cash > 200) shouldConsider = true;
      }
    }

    if (!shouldConsider) continue;
    if ((company.hardwareDevelopmentLines?.length ?? 0) === 0) continue;
    if (!rng.chance(startChance)) continue;

    const designYear = yearOf(monthIndex) + 2;
    const designChoice = isEntrant
      ? chooseConsoleStyleForEntrant(company, rng, designYear, monthIndex)
      : chooseConsoleStyleAndDesign(company, false, rng, designYear, monthIndex);
    if (!designChoice) continue;

    const generation = nextConsoleGeneration(company, state);
    const devMonths = consoleDevelopmentMonths(
      designChoice.design,
      generation,
      monthIndex,
      isEntrant,
    );
    const targetLaunchIndex = monthIndex + devMonths;
    if (targetLaunchIndex > SIMULATION_MONTHS - 1) continue;

    const specs = computeConsoleSpecs(designChoice.design);
    const bom = computeConsoleBom(designChoice.design);
    const price = roundConsolePrice(bom * designChoice.priceMultiplier);
    const launchMarketing = clamp(
      (designChoice.style === 'premium' ? 20 : designChoice.style === 'balanced' ? 14 : 9) +
        company.brand * 0.04 +
        rng.next() * 4,
      6,
      28,
    );
    const marketingMonthly = clamp(launchMarketing * 0.18, 1.5, 4.5);
    const name = nextConsoleName(company, state);
    const color =
      CONSOLE_COLORS[(state.consoles.length + state.consoleProjects.length) % CONSOLE_COLORS.length];

    const project = addConsoleProject(
      state,
      memory,
      {
        owner: company,
        name,
        generation,
        design: designChoice.design,
        specs,
        targetLaunchIndex,
        price,
        bom,
        royaltyRate: isEntrant ? 0.1 : 0.12,
        launchMarketing,
        marketingMonthly,
        marketingMonthsLeft: 6 + rng.int(3),
        isEntrant,
        color,
        flagshipCount: 1,
      },
      rng,
      events,
      true,
      skipCompanyIds,
    );
    company.lastConsoleStartIndex = monthIndex;
    company.flagshipConsoleId = company.flagshipConsoleId ?? project.consoleId;
  }
}

function processConsoleAnnouncements(
  state: MonthSnapshot,
  monthIndex: number,
  events: SimEvent[],
  humanIds: ReadonlySet<string> = new Set(),
): void {
  for (const project of state.consoleProjects) {
    if (project.status !== 'active') continue;
    const owner = findCompany(state, project.ownerId);
    if (!owner) continue;
    const monthsLeft = project.targetLaunchIndex - monthIndex;
    if (!project.rumorSent && monthsLeft <= 18) {
      project.rumorSent = true;
      const humansCanJoin = [...humanIds].some((id) => {
        const entrant = findCompany(state, id);
        return entrant?.status === 'active' && entrant.kind === 'software';
      });
      pushEvent(state, events, {
        kind: 'console_rumor',
        importance: 2,
        headline: `噂：${owner.shortName}が新型ゲーム機を開発中`,
        deck: `関係者によると、${dateLabel(project.targetLaunchIndex)}ごろの発売を目指しているもよう。詳細は不明。${humansCanJoin ? ' ソフト会社向けには、新機種の立ち上げに参加するかの案内も届いている。' : ''}`,
        companyId: owner.id,
        contributors: [owner.id],
        tone: 'neutral',
      });
    }
    if (!project.announced && monthsLeft <= 9) {
      project.announced = true;
      pushEvent(state, events, {
        kind: 'console_announcement',
        importance: 4,
        headline: `${owner.shortName}、新型機「${project.name}」を発表`,
        deck: `${MEDIA_PARTS[project.design.media].label}搭載。${dateLabel(project.targetLaunchIndex)}発売予定。価格は発売時に発表。`,
        companyId: owner.id,
        consoleId: project.consoleId,
        contributors: [owner.id],
        tone: 'positive',
      });
    }
  }
}

function gamingHouseholdsAt(monthIndex: number): Record<MarketId, number> {
  const households = zeroMarketRecord();
  for (const market of MARKET_IDS) {
    households[market] = Math.round(
      interpolateYearly(GAMING_HOUSEHOLDS_BY_MARKET[market], Math.max(0, monthIndex)),
    );
  }
  return households;
}

function updateGamingHouseholds(state: MonthSnapshot, monthIndex: number): void {
  state.gamingHouseholds = gamingHouseholdsAt(monthIndex);
}

function totalHardwareDemandIndex(monthIndex: number): number {
  const yearIndex = Math.min(HARDWARE_CYCLE_BY_YEAR.length - 1, Math.floor(monthIndex / 12));
  const cycle = HARDWARE_CYCLE_BY_YEAR[yearIndex];
  const season = seasonIndex(monthIndex);
  return MARKET_IDS.reduce(
    (sum, market) =>
      sum +
      MARKETS[market].baseHardwareBuyers *
        cycle *
        MARKETS[market].seasonalityHardware[season] *
        MARKET_DEMAND_MULTIPLIER[market],
    0,
  );
}

function processAiHardwareProduction(
  state: MonthSnapshot,
  monthIndex: number,
  snapshots: MonthSnapshot[],
  humanIds: ReadonlySet<string>,
): void {
  if (monthIndex === 0) return;
  const previous = snapshots[snapshots.length - 1];
  const previousDemandIndex = totalHardwareDemandIndex(Math.max(0, monthIndex - 1));
  const currentDemandIndex = totalHardwareDemandIndex(monthIndex);
  const demandRatio = previousDemandIndex > 0 ? currentDemandIndex / previousDemandIndex : 1;

  for (const company of state.companies) {
    if (company.status !== 'active' || humanIds.has(company.id)) continue;
    const activeConsoles = state.consoles.filter(
      (console) => console.ownerId === company.id && console.active,
    );
    if (activeConsoles.length === 0) continue;
    const lines = [...(company.hardwareProductionLines ?? [])];

    const forecasts = activeConsoles.map((console) => {
      const prev = previous?.consoles.find((candidate) => candidate.id === console.id);
      const targetBase: ConsoleDemandTarget = {
        id: console.id,
        owner: company,
        specs: console.specs,
        libraryScore: console.libraryScore,
        price: console.price,
        launchIndex: console.launchIndex,
        marketingSpend: console.marketingMonthsLeft > 0 ? console.marketingMonthly : 0,
      };
      let currentForecast: number;
      let averageForecast: number;
      if (prev) {
        const previousDemand = prev.month.hardwareUnits + prev.month.stockoutUnits;
        currentForecast = Math.round(previousDemand * demandRatio);
        const recent = snapshots.slice(-12);
        let demandTotal = 0;
        let observedMonths = 0;
        for (const snapshot of recent) {
          const observed = snapshot.consoles.find((candidate) => candidate.id === console.id);
          if (!observed) continue;
          demandTotal += observed.month.hardwareUnits + observed.month.stockoutUnits;
          observedMonths += 1;
        }
        averageForecast =
          observedMonths > 0
            ? Math.round(demandTotal / observedMonths)
            : currentForecast;
      } else {
        currentForecast = Math.round(
          estimateConsoleMonthlyDemand(state, targetBase, monthIndex, humanIds),
        );
        averageForecast = Math.round(
          estimateConsoleMonthlyDemand(state, targetBase, monthIndex, humanIds, true),
        );
      }
      const inventory = console.inventory;
      const capacityNeed = Math.max(0, Math.round(averageForecast * 1.1) - inventory);
      const productionTarget =
        inventory >= averageForecast * 2
          ? Math.round(currentForecast * 1.1)
          : Math.round(Math.max(currentForecast, averageForecast) * 1.1);
      const need = Math.max(0, productionTarget - inventory);
      return { console, need, capacityNeed };
    });
    const totalNeed = forecasts.reduce((sum, item) => sum + item.capacityNeed, 0);
    let totalCapacity = lines.reduce((sum, line) => sum + line.capacity, 0);
    const reserve = getCompanyReserve(company, state);
    let openingSpent = 0;

    while (totalCapacity < totalNeed) {
      const deficit = totalNeed - totalCapacity;
      const capacity: HardwareProductionLineCapacity | undefined =
        deficit >= 100_000 && HARDWARE_PRODUCTION_LINE_OPEN_COSTS[100_000] !== undefined
          ? 100_000
          : deficit >= 30_000
            ? 30_000
            : deficit >= 10_000
              ? 10_000
              : undefined;
      if (!capacity) break;
      const cost = getHardwareProductionLineOpenCost(capacity, monthIndex);
      const monthly = getHardwareProductionLineMaintenanceCost(capacity, monthIndex);
      if (company.cash <= reserve + openingSpent + cost + monthly * 6) break;
      const line: HardwareProductionLineState = {
        id: `${company.id}-production-line-${nextHardwareProductionLineNumber({
          ...company,
          hardwareProductionLines: lines,
        })}`,
        capacity,
        paused: true,
        builtIndex: monthIndex,
      };
      lines.push(line);
      totalCapacity += capacity;
      openingSpent += cost;
    }
    if (openingSpent > 0) company.month.costs.productionLine += openingSpent;

    for (const line of lines) {
      line.assignedConsoleId = undefined;
      line.paused = true;
    }

    const availableLines = [...lines].sort((a, b) => b.capacity - a.capacity);
    for (const item of [...forecasts].sort((a, b) => b.need - a.need)) {
      let remaining = item.need;
      while (remaining > 0 && availableLines.length > 0) {
        const fitting = availableLines
          .filter((line) => line.capacity <= remaining)
          .sort((a, b) => b.capacity - a.capacity)[0];
        let chosen = fitting;
        if (!chosen) {
          const smallest = [...availableLines].sort((a, b) => a.capacity - b.capacity)[0];
          if (smallest && remaining >= smallest.capacity * 0.6) chosen = smallest;
        }
        if (!chosen) break;
        const index = availableLines.findIndex((line) => line.id === chosen!.id);
        availableLines.splice(index, 1);
        chosen.assignedConsoleId = item.console.id;
        chosen.paused = false;
        remaining -= chosen.capacity;
      }
    }
    company.hardwareProductionLines = lines;
  }
}

function processAiProductStrategy(
  state: MonthSnapshot,
  memory: SimMemory,
  monthIndex: number,
  humanIds: ReadonlySet<string>,
): void {
  for (const company of state.companies) {
    if (company.status !== 'active' || humanIds.has(company.id)) continue;
    const reserve = getCompanyReserve(company, state);

    for (const game of state.games) {
      if (!game.active || game.ownerId !== company.id || game.isLegacy) continue;
      const age = Math.max(0, monthIndex - game.releaseIndex);
      if (age < 3) continue;

      if (
        age <= 18 &&
        game.quality >= 67 &&
        game.lastMonthUnits > 0 &&
        (game.lastMarketingChangeIndex === undefined ||
          monthIndex - game.lastMarketingChangeIndex >= 6)
      ) {
        const amount = game.scale === 'small' ? 0.5 : game.scale === 'medium' ? 1 : 1.5;
        if (company.cash > reserve + amount) {
          game.marketingBudget += amount;
          game.lastMarketingChangeIndex = monthIndex;
          company.month.costs.marketing += amount;
        }
      }
    }

    for (const console of state.consoles) {
      if (!console.active || console.ownerId !== company.id) continue;
      if (console.marketingMonthsLeft > 0) continue;
      const age = Math.max(0, monthIndex - console.launchIndex);
      if (age < 6 || age > 48) continue;
      const share = memory.lastHardwareShare[console.id] ?? 0;
      if (share >= 0.22) continue;
      if (
        console.lastMarketingChangeIndex !== undefined &&
        monthIndex - console.lastMarketingChangeIndex < 12
      ) {
        continue;
      }
      const monthly = clamp(1 + (company.marketingPower / 100) * 1.5, 1, 3.5);
      if (company.cash <= reserve + monthly * 6) continue;
      console.marketingMonthly = monthly;
      console.marketingMonthsLeft = 6;
      console.lastMarketingChangeIndex = monthIndex;
    }
  }
}

function processRetirements(
  state: MonthSnapshot,
  memory: SimMemory,
  monthIndex: number,
  events: SimEvent[],
): void {
  for (const console of state.consoles) {
    if (!console.active) continue;
    const owner = findCompany(state, console.ownerId);
    if (!owner) continue;
    const newerConsole = state.consoles
      .filter(
        (candidate) =>
          candidate.ownerId === console.ownerId &&
          candidate.active &&
          candidate.launchIndex > console.launchIndex,
      )
      .sort((a, b) => b.launchIndex - a.launchIndex)[0];

    const age = monthIndex - console.launchIndex;
    const successorAge = newerConsole ? monthIndex - newerConsole.launchIndex : 0;
    const outOfGas = owner.status !== 'active';
    const successorReady = Boolean(newerConsole && successorAge >= 14 && age >= 48);
    const veryOld = age >= 96 && (memory.lastHardwareShare[console.id] ?? 0) < 0.025;

    if (!outOfGas && !successorReady && !veryOld) continue;

    console.active = false;
    console.retiredIndex = monthIndex;
    pushEvent(state, events, {
      kind: 'console_retire',
      importance: outOfGas ? 2 : 2,
      headline: `${owner.shortName}、「${console.name}」の生産を終了`,
      deck: `発売から${Math.max(0, age)}か月。累計${formatUnits(console.lifetimeUnits, '台')}。`,
      companyId: owner.id,
      consoleId: console.id,
      contributors: [owner.id],
      tone: 'neutral',
    });
  }
}

function launchDueConsoleProjects(
  state: MonthSnapshot,
  memory: SimMemory,
  monthIndex: number,
  events: SimEvent[],
  humanIds: ReadonlySet<string>,
): void {
  const launchedProjects = state.consoleProjects.filter(
    (project) => project.status === 'active' && project.targetLaunchIndex === monthIndex,
  );
  for (const project of launchedProjects) {
    const owner = findCompany(state, project.ownerId);
    if (!owner) continue;
    const launchTitles = state.gameProjects
      .filter(
        (gameProject) =>
          gameProject.status === 'active' &&
          gameProject.platformId === project.consoleId &&
          gameProject.releaseIndex === monthIndex,
      )
      .map((gameProject) => `「${gameProject.title}」`);

    const price = humanIds.has(project.ownerId)
      ? project.price
      : chooseAiConsoleLaunchPrice(state, project, owner, monthIndex, humanIds);
    project.price = price;

    const console: ConsoleState = {
      id: project.consoleId,
      ownerId: project.ownerId,
      name: project.name,
      generation: project.generation,
      design: project.design,
      specs: project.specs,
      media: project.design.media,
      launchIndex: monthIndex,
      active: true,
      price,
      launchPrice: price,
      bom: project.bom,
      royaltyRate: project.royaltyRate,
      installedBase: zeroMarketRecord(),
      monthSales: zeroMarketRecord(),
      lifetimeUnits: 0,
      legacyLibrary: 0,
      color: project.color,
      launchMarketing: project.launchMarketing,
      marketingMonthly: project.marketingMonthly,
      marketingMonthsLeft: project.marketingMonthsLeft,
      priceCutCount: 0,
      libraryScore: 0,
      sourcing: project.sourcing,
      inventory: 0,
      productionPlan: null,
      month: emptyConsoleMonth(),
    };
    state.consoles.push(console);
    owner.consoleIds.push(console.id);
    owner.flagshipConsoleId = console.id;
    owner.brand = clamp(owner.brand + 1.5, 0, 100);
    owner.month.costs.marketing += project.launchMarketing;

    if (project.isEntrant) {
      pushEvent(state, events, {
        kind: 'console_launch',
        importance: 5,
        headline: `${owner.name}、参入第1弾「${project.name}」を発売`,
        deck: `${formatYen(price)}。${launchTitles.length > 0 ? `同時発売は${launchTitles.join('、')}。` : ''}${project.specs.threeD >= 60 ? '3D性能に強み。' : ''}`,
        companyId: owner.id,
        consoleId: console.id,
        contributors: [owner.id],
        tone: 'drama',
      });
    } else {
      pushEvent(state, events, {
        kind: 'console_launch',
        importance: 5,
        headline: `${owner.shortName}、新型機「${project.name}」を発売`,
        deck: `${formatYen(price)}。${launchTitles.length > 0 ? `同時発売は${launchTitles.join('、')}。` : ''}${MEDIA_PARTS[project.design.media].label}搭載。`,
        companyId: owner.id,
        consoleId: console.id,
        contributors: [owner.id],
        tone: 'positive',
      });
    }

    // 延滞・発売ずれを避けるため、プロジェクトはここで終了。
    project.status = 'launched';
  }
  state.consoleProjects = state.consoleProjects.filter((project) => project.status === 'active');
}

function chargeOngoingProjectCosts(
  state: MonthSnapshot,
  monthIndex: number,
  events: SimEvent[],
): void {
  for (const company of state.companies) {
    if (company.status !== 'active') continue;
    company.month.costs.sga += getCompanySga(company, state);
  }

  for (const project of state.consoleProjects) {
    if (project.status !== 'active') continue;
    const owner = findCompany(state, project.ownerId);
    if (!owner || owner.status !== 'active') continue;
    if (monthIndex >= project.startIndex && monthIndex < project.startIndex + project.totalMonths) {
      project.spent += project.monthlyBudget;
      owner.month.costs.consoleRnd += project.monthlyBudget;
    }
  }

  for (const project of state.gameProjects) {
    if (project.status !== 'active') continue;
    const owner = findCompany(state, project.ownerId);
    if (!owner || owner.status !== 'active') continue;
    const payer = project.funderId ? findCompany(state, project.funderId) : owner;
    if (!payer || payer.status !== 'active') continue;
    const devEnd = project.startIndex + project.totalMonths;
    if (monthIndex >= project.startIndex && monthIndex < devEnd) {
      project.spent += project.monthlyBudget;
    }
  }
}

function launchDueGames(
  state: MonthSnapshot,
  memory: SimMemory,
  monthIndex: number,
  events: SimEvent[],
  rng: Rng,
): void {
  const due = state.gameProjects.filter(
    (project) => project.status === 'active' && project.releaseIndex === monthIndex,
  );
  for (const project of due) {
    const owner = findCompany(state, project.ownerId);
    if (!owner) {
      project.status = 'cancelled';
      continue;
    }
    let platformId = project.platformId;
    const targetConsole = findConsole(state, platformId);
    if (!targetConsole || !targetConsole.active) {
      const ownActive = activeConsolesOwned(state, owner.id).sort((a, b) => b.launchIndex - a.launchIndex)[0];
      const fallback =
        ownActive ??
        state.consoles
          .filter((console) => console.active)
          .sort((a, b) => totalInstalledBase(b) - totalInstalledBase(a))[0];
      if (!fallback) {
        project.status = 'cancelled';
        continue;
      }
      platformId = fallback.id;
    }

    const isNewIp = !project.isSequel && !project.isPort;
    const isBreakout = isNewIp && rng.chance(NEW_IP_BREAKOUT_CHANCE);
    if (isBreakout) {
      project.quality = clamp(
        Math.max(project.quality + 12, 84 + rng.int(10)),
        25,
        100,
      );
      project.isBreakout = true;
    }
    const game: GameState = {
      id: `g-${memory.nextGameProjectId++}`,
      ownerId: project.ownerId,
      title: project.title,
      genre: project.genre,
      platformId,
      releaseIndex: monthIndex,
      quality: project.quality,
      price: project.price,
      marketingBudget: project.marketingBudget,
      scale: project.scale,
      ipId: project.ipId,
      ipTitle: project.ipTitle,
      seriesNumber: project.seriesNumber,
      ipBonus: project.ipBonus,
      lineId: project.lineId,
      markets: project.markets,
      initialPrint: project.initialPrint ?? null,
      isLegacy: false,
      isLaunchTitle: project.isLaunchTitle,
      isSequel: project.isSequel,
      isPort: project.isPort,
      isBreakout: project.isBreakout,
      portedFromGameId: project.portedFromGameId,
      active: true,
      lifetimeUnits: 0,
      lifetimeSalesByMarket: zeroMarketRecord(),
      lastMonthUnits: 0,
      milestones: {},
      inventory: 0,
      productionPlan: null,
      month: emptyGameMonth(),
    };
    state.games.push(game);
    project.status = 'released';
    if (project.initialPrint !== null && project.initialPrint !== undefined) {
      game.inventory = project.initialPrint;
      owner.month.costs.cogs += (project.initialPrint * DISC_COST) / 100_000_000;
    }
    if (project.lineId) {
      const line = owner.developmentLines?.find((candidate) => candidate.id === project.lineId);
      if (line) {
        const gain = project.scale === 'large' ? 3 : project.scale === 'medium' ? 2 : 1;
        line.proficiency = clamp(
          line.proficiency + gain + (line.specialty === project.genre ? 1 : 0),
          0,
          100,
        );
      }
    }
    if (project.isLaunchTitle) {
      // 本体発表・発売の記事側で言及するため、個別のリリース記事は省略。
    }
    if (isBreakout) {
      pushEvent(state, events, {
        kind: 'breakout',
        importance: 5,
        headline: `新規IP「${game.title}」が異例の大ヒット`,
        deck: `${owner.shortName}の${GENRES[game.genre].name}。レビューは${game.quality}点。既存IPの続編に頼らない新作が、一気に市場の主役へ躍り出た。`,
        companyId: owner.id,
        contributors: [owner.id],
        tone: 'positive',
      });
    }
  }
  state.gameProjects = state.gameProjects.filter((project) => project.status === 'active');
  addReleaseEvent(state, monthIndex, events);
}

interface HardwareUtilityContext {
  console: Pick<
    ConsoleState,
    'specs' | 'libraryScore' | 'price' | 'lastPriceCutIndex' | 'launchIndex' | 'systemSellerMomentum'
  >;
  owner: CompanyState;
  market: MarketId;
}

function hardwareUtilityBase(
  context: HardwareUtilityContext,
  threeDAdoption: number,
  marketingSpend: number,
): number {
  const { console, owner, market } = context;
  const marketDef = MARKETS[market];
  const threeDWeight = clamp(threeDAdoption + marketDef.threeDModifier, 0.05, 0.95);
  const techRaw =
    console.specs.twoD * (1 - threeDWeight) +
    console.specs.threeD * threeDWeight +
    console.specs.audio * 0.14 +
    console.specs.load * 0.12 +
    console.specs.reliability * 0.12;
  const tech = techRaw / 100;
  const library = console.libraryScore / 100;
  const priceUtility = clamp((24_800 - console.price) / 24_800, -1.2, 0.8) * marketDef.priceSensitivity;
  const marketing = clamp(marketingSpend / 6, 0, 1);
  const brand = owner.brand / 100;
  const homeBonus =
    owner.home === market ? 0.035 : ((owner.distribution[market] - 50) / 50) * 0.025;
  const priceMomentum =
    console.lastPriceCutIndex !== undefined && console.lastPriceCutIndex === console.launchIndex - 1
      ? 0.02
      : 0;
  const momentum = priceMomentum + (console.systemSellerMomentum ?? 0);
  return (
    tech * 0.48 +
    library * 0.32 +
    priceUtility * 0.18 +
    marketing * 0.12 +
    brand * 0.1 +
    homeBonus +
    momentum
  );
}

function hardwareUtility(
  context: HardwareUtilityContext,
  threeDAdoption: number,
  marketingSpend: number,
  rng: Rng,
): number {
  return hardwareUtilityBase(context, threeDAdoption, marketingSpend) + rng.normal(0, 0.018);
}

interface ConsoleDemandTarget {
  id: string;
  owner: CompanyState;
  specs: ConsoleSpecs;
  libraryScore: number;
  price: number;
  launchIndex: number;
  marketingSpend: number;
}

function estimateHardwareUnitCostForPricing(units: number, monthIndex: number): number {
  if (units <= 0) return 0;
  const need = Math.ceil(units / 10_000);
  const choices: Array<{ size: number; monthly: number }> = HARDWARE_PRODUCTION_LINE_CAPACITIES.map(
    (capacity) => ({
      size: capacity / 10_000,
      monthly:
        getHardwareProductionLineMaintenanceCost(capacity, monthIndex) +
        getHardwareProductionLineOpenCost(capacity, monthIndex) / 48,
    }),
  );
  const costs = new Array<number>(need + 1).fill(Number.POSITIVE_INFINITY);
  costs[0] = 0;
  for (let covered = 1; covered <= need; covered += 1) {
    for (const choice of choices) {
      const next = Math.max(0, covered - choice.size);
      costs[covered] = Math.min(costs[covered], costs[next] + choice.monthly);
    }
  }
  return costs[need];
}

function estimateConsoleMonthlyDemand(
  state: MonthSnapshot,
  target: ConsoleDemandTarget,
  monthIndex: number,
  humanIds: ReadonlySet<string>,
  useAverageSeason = false,
): number {
  const yearIndex = Math.min(HARDWARE_CYCLE_BY_YEAR.length - 1, Math.floor(monthIndex / 12));
  const cycle = HARDWARE_CYCLE_BY_YEAR[yearIndex];
  const season = seasonIndex(monthIndex);
  const threeDAdoption = interpolateYearly(THREE_D_ADOPTION_BY_YEAR, monthIndex);
  const targetOwner = target.owner;
  if (targetOwner.status !== 'active') return 0;
  const targetHuman = humanIds.has(targetOwner.id);
  let expectedUnits = 0;

  for (const market of MARKET_IDS) {
    if (!companyHasMarketAccess(targetOwner, market, targetHuman)) continue;
    const seasonFactor = useAverageSeason
      ? MARKETS[market].seasonalityHardware.reduce((sum, value) => sum + value, 0) /
        MARKETS[market].seasonalityHardware.length
      : MARKETS[market].seasonalityHardware[season];
    const totalDemand =
      MARKETS[market].baseHardwareBuyers *
      cycle *
      seasonFactor *
      MARKET_DEMAND_MULTIPLIER[market];
    const competitors = state.consoles
      .filter((console) => console.active && console.id !== target.id)
      .flatMap((console) => {
        const owner = findCompany(state, console.ownerId);
        if (!owner || owner.status !== 'active') return [];
        if (!companyHasMarketAccess(owner, market, humanIds.has(owner.id))) return [];
        return [{ console, owner }];
      });
    const targetUtility = hardwareUtilityBase(
      {
        console: {
          specs: target.specs,
          libraryScore: target.libraryScore,
          price: target.price,
          launchIndex: target.launchIndex,
        },
        owner: targetOwner,
        market,
      },
      threeDAdoption,
      target.marketingSpend,
    );
    const utilities = competitors.map(({ console, owner }) => ({
      utility: hardwareUtilityBase(
        { console, owner, market },
        threeDAdoption,
        console.marketingMonthsLeft > 0 ? console.marketingMonthly : 0,
      ),
    }));
    utilities.push({ utility: targetUtility });
    const maxUtility = Math.max(...utilities.map((item) => item.utility));
    const targetWeight = Math.exp((targetUtility - maxUtility) / 0.18);
    const weightTotal = utilities.reduce(
      (sum, item) => sum + Math.exp((item.utility - maxUtility) / 0.18),
      0,
    );
    if (weightTotal > 0) expectedUnits += totalDemand * (targetWeight / weightTotal);
  }
  return expectedUnits;
}

function chooseAiConsoleLaunchPrice(
  state: MonthSnapshot,
  project: ConsoleProjectState,
  owner: CompanyState,
  monthIndex: number,
  humanIds: ReadonlySet<string>,
): number {
  const targetBase: ConsoleDemandTarget = {
    id: project.consoleId,
    owner,
    specs: project.specs,
    libraryScore: 0,
    price: MIN_NEW_CONSOLE_PRICE,
    launchIndex: monthIndex,
    marketingSpend: project.marketingMonthsLeft > 0 ? project.marketingMonthly : 0,
  };
  let bestPrice = MIN_NEW_CONSOLE_PRICE;
  let bestProfit = Number.NEGATIVE_INFINITY;
  for (
    let price = MIN_NEW_CONSOLE_PRICE;
    price <= MANAGEMENT_CONSOLE_PRICE_MAX;
    price += 1_000
  ) {
    const unitMargin = price * CONSOLE_WHOLESALE_FACTOR - project.bom;
    if (unitMargin <= 0) continue;
    const units = estimateConsoleMonthlyDemand(
      state,
      { ...targetBase, price },
      monthIndex,
      humanIds,
    );
    const profit = units * unitMargin - estimateHardwareUnitCostForPricing(units, monthIndex);
    if (profit > bestProfit) {
      bestProfit = profit;
      bestPrice = price;
    }
  }
  return bestPrice;
}

function systemSellerGameScore(game: GameState, monthIndex: number): number {
  const age = monthIndex - game.releaseIndex;
  if (age < 0 || age > 24 || game.isLegacy) return 0;
  const quality = clamp((game.quality - 68) / 22, 0, 1.4);
  if (quality <= 0) return 0;
  const scale = game.scale === 'small' ? 0.6 : game.scale === 'large' ? 1.4 : 1;
  const ipFactor = 1 + clamp((game.ipBonus - 1) / 0.8, 0, 1) * 0.65;
  const sequel = game.isSequel ? 1.15 : 1;
  const breakout = game.isBreakout ? 1.4 : 1;
  const recency = Math.exp(-age / 14);
  return quality * scale * ipFactor * sequel * breakout * recency;
}

function updateSystemSellerMomentum(state: MonthSnapshot, monthIndex: number): void {
  for (const console of state.consoles) {
    if (!console.active) {
      console.systemSellerMomentum = 0;
      console.systemSellerTitle = undefined;
      continue;
    }
    let best = 0;
    let title: string | undefined;
    for (const game of state.games) {
      if (!game.active || game.platformId !== console.id) continue;
      const score = systemSellerGameScore(game, monthIndex);
      if (score > best) {
        best = score;
        title = game.title;
      }
    }
    console.systemSellerMomentum = clamp(best * 0.08, 0, 0.25);
    console.systemSellerTitle = best > 0.15 ? title : undefined;
  }
}

function updateLibraryScores(state: MonthSnapshot, monthIndex: number): void {
  for (const console of state.consoles) {
    const games = state.games.filter(
      (game) => game.platformId === console.id && game.active,
    );
    let raw = console.legacyLibrary;
    for (const game of games) {
      const age = Math.max(0, monthIndex - game.releaseIndex);
      const recency = 0.35 + 0.65 * Math.exp(-age / 36);
      const quality = Math.pow(game.quality / 80, 2);
      const scale = game.scale === 'small' ? 0.68 : game.scale === 'medium' ? 1 : 1.32;
      raw += quality * recency * scale;
    }
    console.libraryScore = clamp(20 + 65 * (1 - Math.exp(-raw / 6.5)), 0, 100);
  }
}

/** 経年劣化による月次の離脱率。年数が上がるほど故障が増える。 */
export function hardwareBreakageRate(ageMonths: number): number {
  return clamp(0.0008 + Math.max(0, ageMonths - 6) * 0.00007, 0.0008, 0.008);
}

/** 後継機登場後、旧機種が買い替えで捨てられていく月次の離脱率。 */
export function hardwareSuccessorDiscardRate(monthsSinceSuccessor: number): number {
  return clamp(0.006 + Math.max(0, monthsSinceSuccessor) * 0.0003, 0.006, 0.018);
}

/** 経年劣化と後継機への買い替えを、各市場の稼働台数に反映する。 */
function applyHardwareAttrition(state: MonthSnapshot, monthIndex: number): void {
  for (const console of state.consoles) {
    const age = Math.max(0, monthIndex - console.launchIndex);
    const newerOwn = state.consoles
      .filter(
        (candidate) =>
          candidate.ownerId === console.ownerId && candidate.launchIndex > console.launchIndex,
      )
      .sort((a, b) => a.launchIndex - b.launchIndex)[0];
    const successorMonths = newerOwn ? Math.max(0, monthIndex - newerOwn.launchIndex) : undefined;
    const breakage = hardwareBreakageRate(age);
    const successorDiscard = successorMonths === undefined ? 0 : hardwareSuccessorDiscardRate(successorMonths);
    const totalRate = Math.min(0.5, breakage + successorDiscard);
    for (const market of MARKET_IDS) {
      const base = console.installedBase[market];
      if (base <= 0) continue;
      console.installedBase[market] = Math.max(0, Math.round(base * (1 - totalRate)));
    }
  }
}

function getSoftwareDemand(
  console: ConsoleState,
  market: MarketId,
  monthIndex: number,
): number {
  if (console.installedBase[market] <= 0) return 0;
  const season = seasonIndex(monthIndex);
  return (
    console.installedBase[market] *
    MARKETS[market].softwareAttach *
    MARKETS[market].seasonalitySoftware[season] *
    MARKET_DEMAND_MULTIPLIER[market] *
    getPlatformSoftwareDemandFactor(console.specs, monthIndex)
  );
}

function usedHardwareShare(age: number, market: MarketId): number {
  if (age < 18) return 0;
  const base = clamp((age - 14) / 200, 0, 0.09);
  const marketFactor = market === 'jp' ? 1.2 : market === 'eu' ? 0.8 : 1;
  return clamp(base * marketFactor, 0, 0.11);
}

function usedSoftwareShare(age: number, market: MarketId): number {
  if (age < 3) return 0;
  const base = clamp((age - 5) * 0.005, 0, 0.09);
  const marketFactor = market === 'jp' ? 1.2 : market === 'eu' ? 0.8 : 1;
  return clamp(base * marketFactor, 0, 0.11);
}

function inventoryHoldingRate(age: number, kind: 'game' | 'console'): number {
  if (kind === 'game') {
    let rate = 0.012;
    if (age >= 12) rate += 0.015;
    if (age >= 24) rate += 0.02;
    return rate;
  }
  let rate = 0.012;
  if (age >= 24) rate += 0.01;
  if (age >= 36) rate += 0.015;
  return rate;
}

function removeUnitsProportionally(
  state: MonthSnapshot,
  market: MarketId,
  units: number,
  availableByConsole: Map<string, number>,
): number {
  if (units <= 0) return 0;
  const entries = state.consoles
    .map((console) => ({
      console,
      available: Math.max(0, Math.min(availableByConsole.get(console.id) ?? 0, console.installedBase[market])),
    }))
    .filter((entry) => entry.available > 0);
  const total = entries.reduce((sum, entry) => sum + entry.available, 0);
  if (total <= 0) return 0;
  const take = Math.min(units, total);
  const allocations = entries.map((entry) => {
    const raw = (take * entry.available) / total;
    return {
      ...entry,
      remove: Math.floor(raw),
      fraction: raw - Math.floor(raw),
    };
  });
  let assigned = allocations.reduce((sum, entry) => sum + entry.remove, 0);
  const remainder = take - assigned;
  if (remainder > 0) {
    const order = [...allocations].sort(
      (a, b) =>
        b.fraction - a.fraction ||
        a.console.launchIndex - b.console.launchIndex ||
        a.console.id.localeCompare(b.console.id),
    );
    for (let index = 0; index < remainder; index += 1) {
      order[index % order.length].remove += 1;
    }
    assigned = take;
  }
  let removed = 0;
  for (const allocation of allocations) {
    const actual = Math.min(
      allocation.remove,
      allocation.available,
      allocation.console.installedBase[market],
    );
    allocation.console.installedBase[market] -= actual;
    removed += actual;
  }
  return removed;
}

function enforceHouseholdConsoleCap(
  state: MonthSnapshot,
  preSaleInstalledBase: Map<string, Record<MarketId, number>>,
): void {
  for (const market of MARKET_IDS) {
    const capacity = Math.max(
      0,
      Math.floor(state.gamingHouseholds[market] * GAMING_HOUSEHOLD_CONSOLE_LIMIT),
    );
    let active = state.consoles.reduce((sum, console) => sum + console.installedBase[market], 0);
    if (active <= capacity) continue;
    let overflow = active - capacity;
    let discarded = 0;

    // 3台目以降の購入は、まず売買前から保有されていた旧い在庫を世帯の保有台数から外す。
    const preSaleAvailable = new Map<string, number>();
    for (const console of state.consoles) {
      preSaleAvailable.set(console.id, preSaleInstalledBase.get(console.id)?.[market] ?? 0);
    }
    discarded += removeUnitsProportionally(state, market, overflow, preSaleAvailable);
    overflow = active - discarded - capacity;

    // 極端な需要月で旧在庫だけでは収まらない場合は、現在の実稼働からも上限まで戻す。
    if (overflow > 0) {
      const currentAvailable = new Map<string, number>();
      for (const console of state.consoles) {
        currentAvailable.set(console.id, console.installedBase[market]);
      }
      discarded += removeUnitsProportionally(state, market, overflow, currentAvailable);
    }

    state.market.householdDiscardUnits[market] += discarded;
  }
}

function sellHardware(
  state: MonthSnapshot,
  memory: SimMemory,
  monthIndex: number,
  rng: Rng,
  humanIds: ReadonlySet<string> = new Set(),
): void {
  const yearIndex = Math.min(HARDWARE_CYCLE_BY_YEAR.length - 1, Math.floor(monthIndex / 12));
  const cycle = HARDWARE_CYCLE_BY_YEAR[yearIndex];
  const activeConsoles = state.consoles.filter((console) => console.active);
  const preSaleInstalledBase = new Map<string, Record<MarketId, number>>();
  for (const console of state.consoles) {
    preSaleInstalledBase.set(console.id, { ...console.installedBase });
  }
  const threeDAdoption = interpolateYearly(THREE_D_ADOPTION_BY_YEAR, monthIndex);
  const shareByConsole: Record<string, number> = {};
  const productionByConsole = new Map<string, number>();
  const availableInventory = new Map<string, number>();
  for (const console of state.consoles) {
    const owner = findCompany(state, console.ownerId);
    const production =
      console.active && owner?.status === 'active'
        ? (owner.hardwareProductionLines ?? [])
            .filter((line) => !line.paused && line.assignedConsoleId === console.id)
            .reduce((sum, line) => sum + line.capacity, 0)
        : 0;
    productionByConsole.set(console.id, production);
    availableInventory.set(console.id, Math.max(0, console.inventory) + production);
  }

  for (const market of MARKET_IDS) {
    const season = seasonIndex(monthIndex);
    const totalDemand =
      MARKETS[market].baseHardwareBuyers *
      cycle *
      MARKETS[market].seasonalityHardware[season] *
      MARKET_DEMAND_MULTIPLIER[market];
    if (activeConsoles.length === 0) continue;

    const marketConsoles = activeConsoles.filter((console) => {
      const owner = findCompany(state, console.ownerId);
      if (!owner || owner.status !== 'active') return false;
      const human = humanIds.has(owner.id);
      if (human) {
        return companyHasMarketAccess(owner, market, true);
      }
      return companyHasMarketAccess(owner, market, false);
    });
    if (marketConsoles.length === 0) continue;
    const utilities = marketConsoles.map((console) => {
      const owner = findCompany(state, console.ownerId)!;
      const marketingSpend = console.marketingMonthsLeft > 0 ? console.marketingMonthly : 0;
      return {
        console,
        utility: hardwareUtility({ console, owner, market }, threeDAdoption, marketingSpend, rng),
      };
    });
    const maxUtility = Math.max(...utilities.map((item) => item.utility));
    const weights = utilities.map((item) => ({
      console: item.console,
      weight: Math.exp((item.utility - maxUtility) / 0.18),
    }));
    const weightTotal = weights.reduce((sum, item) => sum + item.weight, 0);

    for (const item of weights) {
      const share = item.weight / weightTotal;
      shareByConsole[item.console.id] =
        (shareByConsole[item.console.id] ?? 0) + share / MARKET_IDS.length;
      const baseUnits = Math.round(totalDemand * share);
      const console = item.console;
      const owner = findCompany(state, console.ownerId);
      if (!owner) continue;
      const human = humanIds.has(owner.id);
      let usedUnits = 0;
      let newDemand = baseUnits;
      let stockoutUnits = 0;
      let foreign = false;

      if (human) {
        foreign = owner.home !== market;
        const demandFactor = foreign
          ? getTradeDemandFactor(owner.tradeModes[market], console.design.regionLock)
          : 1;
        const demandUnits = Math.round(baseUnits * demandFactor);
        if (demandUnits <= 0) continue;
        const age = Math.max(0, monthIndex - console.launchIndex);
        const usedShare = usedHardwareShare(age, market);
        usedUnits = Math.round(demandUnits * usedShare);
        newDemand = demandUnits - usedUnits;
      } else if (newDemand <= 0) {
        continue;
      }

      const available = availableInventory.get(console.id) ?? 0;
      const newUnits = Math.max(0, Math.min(newDemand, available));
      stockoutUnits = Math.max(0, newDemand - newUnits);
      availableInventory.set(console.id, Math.max(0, available - newUnits));

      const grossRevenue = (newUnits * console.price * CONSOLE_WHOLESALE_FACTOR) / 100_000_000;
      if (human && foreign && grossRevenue > 0) {
        const feeRate = getTradeFeeRate(
          owner.tradeModes[market],
          market,
          'hardware',
          console.design.regionLock,
        );
        const tradeFee = grossRevenue * feeRate;
        owner.month.costs.trade += tradeFee;
        owner.month.marketTradeCost[market] += tradeFee;
        console.month.tradeCost += tradeFee;
      }

      console.monthSales[market] = newUnits;
      console.installedBase[market] += newUnits + usedUnits;
      console.lifetimeUnits += newUnits;
      console.month.hardwareUnits += newUnits;
      console.month.usedUnits += usedUnits;
      console.month.stockoutUnits += stockoutUnits;
      console.month.hardwareRevenue += grossRevenue;

      owner.month.hardwareUnits += newUnits;
      owner.month.revenue.hardware += grossRevenue;
      owner.month.marketRevenue[market] += grossRevenue;

      state.market.hardwareUnits += newUnits;
      state.market.hardwareRevenue += (newUnits * console.price) / 100_000_000;
      state.market.usedHardwareUnits += usedUnits;
      if (isCdMedia(console.media)) state.market.cdHardwareUnits += newUnits;
      if (isDvdMedia(console.media)) state.market.dvdHardwareUnits += newUnits;
    }
  }

  for (const console of state.consoles) {
    const owner = findCompany(state, console.ownerId);
    if (!owner) continue;
    const human = humanIds.has(owner.id);
    const age = Math.max(0, monthIndex - console.launchIndex);
    const fxFactor =
      human && console.sourcing === 'overseas'
        ? getEffectiveFxCostIndex(monthIndex, owner.fxHedgeMonths)
        : 1;
    const effectiveBom = console.bom * fxFactor;

    if (!console.active) {
      if (console.inventory > 0) {
        const writeDown = (console.inventory * effectiveBom * 0.3) / 100_000_000;
        owner.month.costs.inventory += writeDown;
        console.month.inventoryCost += writeDown;
        console.inventory = 0;
        console.month.inventoryEnd = 0;
      }
      continue;
    }
    if (owner.status !== 'active') continue;

    const production = productionByConsole.get(console.id) ?? 0;
    const inventoryEnd = Math.max(0, availableInventory.get(console.id) ?? 0);
    console.inventory = inventoryEnd;
    const productionCost = (production * effectiveBom) / 100_000_000;
    const inventoryCost =
      (inventoryEnd * effectiveBom * inventoryHoldingRate(age, 'console')) / 100_000_000;
    owner.month.costs.cogs += productionCost;
    owner.month.costs.inventory += inventoryCost;
    console.month.production = production;
    console.month.inventoryEnd = inventoryEnd;
    console.month.productionCost = productionCost;
    console.month.inventoryCost = inventoryCost;
    console.month.hardwareCogs = productionCost;
  }

  enforceHouseholdConsoleCap(state, preSaleInstalledBase);

  for (const console of state.consoles) {
    console.month.installedBaseTotal = totalInstalledBase(console);
    memory.lastHardwareShare[console.id] = shareByConsole[console.id] ?? 0;
    if (console.active) {
      const floor = computeConsoleBom(console.design) * 0.72;
      console.bom = Math.max(floor, console.bom * 0.9975);
    }
  }
  state.market.installedBaseUnits = state.consoles.reduce(
    (sum, console) => sum + totalInstalledBase(console),
    0,
  );
}

function gameWeight(
  game: GameState,
  console: ConsoleState,
  company: CompanyState,
  market: MarketId,
  monthIndex: number,
  rng: Rng,
): number {
  const age = Math.max(0, monthIndex - game.releaseIndex);
  const qualityWeight = Math.pow(game.quality / 65, 3.0);
  const hype = 0.1 + 1.9 * Math.exp(-age / 9);
  const marketingEffect = 0.55 * Math.sqrt(game.marketingBudget) * Math.max(0.15, Math.exp(-age / 6));
  const marketingFactor = 1 + marketingEffect;
  const genreTrend = interpolateYearly(GENRES[game.genre].yearlyTrend, monthIndex);
  const marketPreference = MARKETS[market].genrePreference[game.genre];
  const priceFactor = clamp(1.15 - (game.price - 5_800) / 22_000, 0.86, 1.15);
  const homeFactor =
    company.home === market ? 1.055 : 0.95 + (company.distribution[market] / 100) * 0.055;
  const ipFactor = game.ipBonus;
  const breakoutFactor = game.isBreakout ? 1.65 : 1;
  const noise = 1 + rng.normal(0, 0.025);
  return (
    qualityWeight *
    hype *
    marketingFactor *
    genreTrend *
    marketPreference *
    priceFactor *
    homeFactor *
    ipFactor *
    breakoutFactor *
    noise
  );
}

function sellSoftware(
  state: MonthSnapshot,
  memory: SimMemory,
  monthIndex: number,
  rng: Rng,
  humanIds: ReadonlySet<string> = new Set(),
): void {
  const humanGameInfo = new Map<
    string,
    { previousInventory: number; plannedProduction: number | null; remainingSupply: number }
  >();
  for (const game of state.games) {
    if (!game.active || !humanIds.has(game.ownerId)) continue;
    const manualFirstPrint =
      game.releaseIndex === monthIndex && game.initialPrint !== null && game.initialPrint !== undefined;
    const planned = manualFirstPrint
      ? 0
      : game.productionPlan === null
        ? null
        : Math.max(0, Math.floor(game.productionPlan));
    humanGameInfo.set(game.id, {
      previousInventory: game.inventory,
      plannedProduction: planned,
      remainingSupply: planned === null ? Number.POSITIVE_INFINITY : game.inventory + planned,
    });
  }

  for (const console of state.consoles) {
    for (const market of MARKET_IDS) {
      const demand = getSoftwareDemand(console, market, monthIndex);
      if (demand <= 0) continue;
      const games = state.games.filter(
        (game) => game.platformId === console.id && game.active,
      );
      if (games.length === 0) continue;

      const weights = games.map((game) => {
        const owner = findCompany(state, game.ownerId);
        if (!owner || owner.status !== 'active') return { game, weight: 0 };
        const human = humanIds.has(owner.id);
        if (!companyHasMarketAccess(owner, market, human)) return { game, weight: 0 };
        if (human && owner.home !== market) {
          const launchMode = game.markets?.[market] ?? 'export';
          if (launchMode === 'skip') return { game, weight: 0 };
        }
        return {
          game,
          weight: gameWeight(game, console, owner, market, monthIndex, rng),
        };
      });
      const totalWeight = weights.reduce((sum, item) => sum + item.weight, 0);
      if (totalWeight <= 0) continue;

      const activeDemand = demand * (1 - CATALOG_SHARE);
      let platformUnits = 0;
      let platformRetailRevenue = 0;
      for (const item of weights) {
        if (item.weight <= 0) continue;
        let units = Math.round(activeDemand * (item.weight / totalWeight));
        const game = item.game;
        const owner = findCompany(state, game.ownerId);
        if (!owner) continue;
        const human = humanIds.has(owner.id);
        let foreign = false;
        let stockoutUnits = 0;

        if (human) {
          foreign = owner.home !== market;
          if (foreign) {
            const launchMode = game.markets?.[market] ?? 'export';
            if (launchMode === 'skip') continue;
            const demandFactor =
              getTradeDemandFactor(owner.tradeModes[market], console.design.regionLock) *
              (launchMode === 'export' ? NON_LOCALIZED_EXPORT_DEMAND : 1);
            units = Math.round(units * demandFactor);
          }
          if (units <= 0) continue;
          const age = Math.max(0, monthIndex - game.releaseIndex);
          const usedShare = game.isLegacy ? 0 : usedSoftwareShare(age, market);
          const usedUnits = Math.round(units * usedShare);
          let requested = units - usedUnits;
          const info = humanGameInfo.get(game.id);
          if (info && info.plannedProduction !== null) {
            const sold = Math.min(requested, info.remainingSupply);
            info.remainingSupply -= sold;
            stockoutUnits = requested - sold;
            requested = sold;
          }
          if (usedUnits > 0) {
            game.month.usedUnits += usedUnits;
            state.market.usedSoftwareUnits += usedUnits;
          }
          units = requested;
          if (units <= 0) {
            game.month.stockoutUnits += stockoutUnits;
            continue;
          }
        } else if (units <= 0) {
          continue;
        }

        const grossRevenue = (units * game.price * GAME_WHOLESALE_FACTOR) / 100_000_000;
        if (human && foreign) {
          const feeRate = getTradeFeeRate(
            owner.tradeModes[market],
            market,
            'software',
            console.design.regionLock,
          );
          const tradeFee = grossRevenue * feeRate;
          if (tradeFee > 0) {
            game.month.tradeCost += tradeFee;
            owner.month.costs.trade += tradeFee;
            owner.month.marketTradeCost[market] += tradeFee;
          }
        }

        game.month.units += units;
        game.month.salesByMarket[market] += units;
        game.month.grossRevenue += grossRevenue;
        game.month.stockoutUnits += stockoutUnits;
        owner.month.marketRevenue[market] += grossRevenue;
        platformUnits += units;
        platformRetailRevenue += (units * game.price) / 100_000_000;
        state.market.softwareUnits += units;
        state.market.softwareRevenue += (units * game.price) / 100_000_000;
        if (isCdMedia(console.media)) state.market.cdSoftwareUnits += units;
        if (isDvdMedia(console.media)) state.market.dvdSoftwareUnits += units;
      }
      console.month.softwareUnits += platformUnits;
      console.month.softwareRevenue += platformRetailRevenue;
    }
  }

  for (const game of state.games) {
    const owner = findCompany(state, game.ownerId);
    const human = owner ? humanIds.has(owner.id) : false;
    if (!owner || owner.status !== 'active' || !game.active) {
      if (!game.isLegacy) game.lastMonthUnits = 0;
      continue;
    }
    const units = game.month.units;
    if (!human && units <= 0 && game.releaseIndex !== monthIndex) {
      if (!game.isLegacy) game.lastMonthUnits = 0;
      continue;
    }
    const platform = findConsole(state, game.platformId);
    const platformOwner = platform ? findCompany(state, platform.ownerId) : undefined;
    const grossRevenue = game.month.grossRevenue;
    const exclusiveContract =
      platform && platformOwner
        ? platformContractForRoyalty(
            state,
            owner.id,
            game.ipId,
            platform.id,
            monthIndex,
          )
        : undefined;
    const effectiveRoyaltyRate = platform
      ? Math.max(0, platform.royaltyRate - (exclusiveContract?.royaltyDiscount ?? 0))
      : 0;
    const royalty =
      platform && platformOwner && platformOwner.status === 'active' && platformOwner.id !== owner.id
        ? grossRevenue * effectiveRoyaltyRate
        : 0;
    const netRevenue = grossRevenue - royalty;
    let production = units;
    let inventoryEnd = 0;
    if (human) {
      const info = humanGameInfo.get(game.id);
      const previous = info?.previousInventory ?? 0;
      if (info && info.plannedProduction !== null) {
        production = info.plannedProduction;
        inventoryEnd = Math.max(0, previous + production - units);
      } else {
        production = Math.max(0, units - previous);
        inventoryEnd = Math.max(0, previous - units);
      }
      game.inventory = inventoryEnd;
    }
    const productionCost = (production * DISC_COST) / 100_000_000;
    const age = monthIndex - game.releaseIndex;
    const marketing = age === 0 && !game.isLegacy ? game.marketingBudget : 0;
    const inventoryCost = human
      ? (inventoryEnd * DISC_COST * inventoryHoldingRate(age, 'game')) / 100_000_000
      : 0;
    const tradeCost = game.month.tradeCost;
    const profit = netRevenue - tradeCost - productionCost - marketing - inventoryCost;

    game.month.netRevenue = netRevenue;
    game.month.royalty = royalty;
    game.month.cogs = productionCost;
    game.month.marketing = marketing;
    game.month.inventoryCost = inventoryCost;
    game.month.production = production;
    game.month.inventoryEnd = inventoryEnd;
    game.month.productionCost = productionCost;
    game.month.profit = profit;

    owner.month.revenue.software += grossRevenue;
    owner.month.costs.royalty += royalty;
    owner.month.costs.cogs += productionCost;
    owner.month.costs.inventory += inventoryCost;
    owner.month.costs.marketing += marketing;
    owner.month.softwareUnits += units;
    if (platformOwner && platformOwner.status === 'active' && royalty > 0) {
      platformOwner.month.revenue.royalty += royalty;
      platformOwner.month.costs.cogs += 0;
    }
    if (platform && royalty > 0) {
      platform.month.royaltyRevenue += royalty;
    }

    game.lifetimeUnits += units;
    for (const market of MARKET_IDS) {
      game.lifetimeSalesByMarket[market] += game.month.salesByMarket[market];
    }
    game.lastMonthUnits = units;
  }
}

function addHitEvents(
  state: MonthSnapshot,
  monthIndex: number,
  events: SimEvent[],
): void {
  for (const game of state.games) {
    if (game.isLegacy || game.releaseIndex > monthIndex) continue;
    const lifetime = game.lifetimeUnits;
    const thresholds: Array<{ key: 'm300' | 'm500' | 'm1000' | 'm2000'; value: number; importance: EventImportance; title: string }> = [
      { key: 'm300', value: 300_000, importance: 2, title: '30万本突破' },
      { key: 'm500', value: 500_000, importance: 3, title: '50万本突破' },
      { key: 'm1000', value: 1_000_000, importance: 4, title: 'ミリオン達成' },
      { key: 'm2000', value: 2_000_000, importance: 5, title: '200万本突破' },
    ];
    const newlyReached = thresholds.filter(
      (threshold) => !game.milestones[threshold.key] && lifetime >= threshold.value,
    );
    if (newlyReached.length === 0) continue;
    for (const threshold of thresholds) {
      if (lifetime >= threshold.value) game.milestones[threshold.key] = true;
    }
    const highest = newlyReached[newlyReached.length - 1];
    const owner = findCompany(state, game.ownerId);
    if (!owner) continue;

    if (newlyReached.some((threshold) => threshold.key === 'm500')) {
      owner.hitCount += 1;
    }
    if (newlyReached.some((threshold) => threshold.key === 'm1000') && !owner.hasMillionSeller) {
      owner.hasMillionSeller = true;
    }
    if (newlyReached.some((threshold) => threshold.key === 'm1000')) {
      owner.brand = clamp(owner.brand + 1.4, 0, 100);
      owner.softwareStrength = clamp(owner.softwareStrength + 0.6, 0, 95);
    } else if (newlyReached.some((threshold) => threshold.key === 'm500')) {
      owner.brand = clamp(owner.brand + 0.5, 0, 100);
    }
    if (newlyReached.some((threshold) => threshold.key === 'm2000')) {
      owner.brand = clamp(owner.brand + 2, 0, 100);
      owner.softwareStrength = clamp(owner.softwareStrength + 0.8, 0, 95);
    }

    pushEvent(state, events, {
      kind: highest.key === 'm1000' || highest.key === 'm2000' ? 'million' : 'hit',
      importance: highest.importance,
      headline: `「${game.title}」、${highest.title}`,
      deck: `${owner.shortName}の${GENRES[game.genre].name}。${platformName(state, game.platformId)}向け。発売から${Math.max(0, monthIndex - game.releaseIndex)}か月。`,
      companyId: owner.id,
      consoleId: game.platformId,
      contributors: [owner.id],
      tone: 'positive',
    });
  }
}

function addMarketEvents(
  state: MonthSnapshot,
  memory: SimMemory,
  monthIndex: number,
  events: SimEvent[],
): void {
  const hardwareShare = state.market.hardwareUnits > 0 ? state.market.cdHardwareUnits / state.market.hardwareUnits : 0;
  const dvdHardwareShare =
    state.market.hardwareUnits > 0 ? state.market.dvdHardwareUnits / state.market.hardwareUnits : 0;
  state.market.cdHardwareShare = hardwareShare;
  state.market.cdSoftwareShare =
    state.market.softwareUnits > 0 ? state.market.cdSoftwareUnits / state.market.softwareUnits : 0;
  state.market.dvdHardwareShare = dvdHardwareShare;
  state.market.dvdSoftwareShare =
    state.market.softwareUnits > 0 ? state.market.dvdSoftwareUnits / state.market.softwareUnits : 0;

  if (hardwareShare >= 0.5 && !memory.flags.cdMajority) {
    memory.flags.cdMajority = true;
    pushEvent(state, events, {
      kind: 'market',
      importance: 4,
      headline: 'CD-ROM機が、家庭用ゲーム機市場の過半を占める',
      deck: `今月のハード販売の${Math.round(hardwareShare * 100)}%がCD-ROM機。ROMカートリッジ時代からの転換が決定的になった。`,
      contributors: [],
      tone: 'drama',
    });
  }
  if (dvdHardwareShare >= 0.5 && !memory.flags.dvdMajority) {
    memory.flags.dvdMajority = true;
    pushEvent(state, events, {
      kind: 'market',
      importance: 4,
      headline: 'DVD-ROM機が、家庭用ゲーム機市場の過半を占める',
      deck: `今月のハード販売の${Math.round(dvdHardwareShare * 100)}%がDVD-ROM機。大容量メディアの時代へ移行した。`,
      contributors: [],
      tone: 'drama',
    });
  }

  const calendarMonth = monthOf(monthIndex);
  const holidayYear = yearOf(monthIndex);
  if (calendarMonth === 11 && !memory.flags[`holidaySales:${holidayYear}`]) {
    memory.flags[`holidaySales:${holidayYear}`] = true;
    pushEvent(state, events, {
      kind: 'market',
      importance: 2,
      headline: '年末商戦が動き出す。ハードもソフトも一年で最も売れる季節へ',
      deck: '年の瀬から正月にかけて、買い替えと贈答の需要が集中する。発売時期と広告投入の判断が、一年の着地を左右する。',
      contributors: [],
      tone: 'positive',
    });
  }

  const topConsole = [...state.consoles].sort(
    (a, b) => b.month.hardwareUnits - a.month.hardwareUnits,
  )[0];
  const installedLeader = [...state.consoles].sort(
    (a, b) => totalInstalledBase(b) - totalInstalledBase(a),
  )[0];
  if (
    installedLeader &&
    state.market.hardwareUnits > 0 &&
    memory.lastInstalledLeaderId &&
    memory.lastInstalledLeaderId !== installedLeader.id
  ) {
    const previous = findConsole(state, memory.lastInstalledLeaderId);
    const owner = findCompany(state, installedLeader.ownerId);
    if (previous && owner) {
      pushEvent(state, events, {
        kind: 'market',
        importance: 3,
        headline: `${owner.shortName}「${installedLeader.name}」、累計普及台数で首位に`,
        deck: `${formatUnits(totalInstalledBase(installedLeader), '台')}。${previous.name}を抜き、プラットフォーム戦争の主導権を握った。`,
        companyId: owner.id,
        consoleId: installedLeader.id,
        contributors: [owner.id],
        tone: 'positive',
      });
    }
  }
  if (installedLeader && state.market.hardwareUnits > 0) {
    memory.lastInstalledLeaderId = installedLeader.id;
  }

  const topGenre = GENRE_IDS.map((genre) => ({
    genre,
    units: state.games
      .filter((game) => game.genre === genre)
      .reduce((sum, game) => sum + game.month.units, 0),
  })).sort((a, b) => b.units - a.units)[0];

  const topGame = [...state.games].sort((a, b) => b.month.units - a.month.units)[0];
  const topConsoleText =
    topConsole && topConsole.month.hardwareUnits > 0
      ? `${platformName(state, topConsole.id)}が月間ハード首位`
      : 'ハード販売は低調';
  const mediaText =
    state.market.hardwareUnits > 0
      ? `ディスク比率${Math.round((hardwareShare + dvdHardwareShare) * 100)}%（CD ${Math.round(hardwareShare * 100)}% / DVD ${Math.round(dvdHardwareShare * 100)}%）`
      : 'ディスク比率──';
  const genreText = topGenre && topGenre.units > 0 ? `、ジャンル別では${GENRES[topGenre.genre].name}が首位` : '';
  pushEvent(state, events, {
    kind: 'market',
    importance: 2,
    headline: `${topConsoleText}　${mediaText}`,
    deck: `ハード${formatUnits(state.market.hardwareUnits, '台')}、ソフト${formatUnits(state.market.softwareUnits, '本')}。小売規模はハード${state.market.hardwareRevenue.toFixed(0)}億円、ソフト${state.market.softwareRevenue.toFixed(0)}億円${genreText}。`,
    contributors: topConsole ? [topConsole.ownerId] : [],
    tone: 'neutral',
  });
  void topGame;
}

function processCompanyFinance(
  state: MonthSnapshot,
  monthIndex: number,
  events: SimEvent[],
): void {
  for (const company of state.companies) {
    if (company.status !== 'active') continue;
    const revenueTotal =
      company.month.revenue.hardware +
      company.month.revenue.software +
      company.month.revenue.royalty +
      company.month.revenue.platformSupport;
    company.month.revenue.total = revenueTotal;
    const interest = company.debt * BANK_INTEREST_RATE_MONTHLY;
    company.month.costs.interest = interest;
    const costsTotal =
      company.month.costs.cogs +
      company.month.costs.gameDev +
      company.month.costs.consoleRnd +
      company.month.costs.marketing +
      company.month.costs.sga +
      company.month.costs.productionLine +
      company.month.costs.platformDeal +
      company.month.costs.trade +
      company.month.costs.inventory +
      company.month.costs.royalty +
      company.month.costs.localization +
      company.month.costs.organization +
      interest;
    company.month.costs.total = costsTotal;
    company.month.netProfit = revenueTotal - costsTotal;
    company.month.cashChange = company.month.netProfit + company.month.capitalFlow;
    company.cash += company.month.cashChange;
    company.totalRevenue += revenueTotal;
    company.totalProfit += company.month.netProfit;

    // 自動借入は行わない。月末時点で現金が0以下なら即座に経営破綻とする。
    if (company.cash <= 0) {
      company.status = 'bankrupt';
      company.bankruptIndex = monthIndex;
      company.cash = 0;
      retireCompany(state, company, monthIndex, events);
    }
    company.month.cashEnd = company.cash;
  }

  // 破綻した会社のプロジェクトを片付ける。
  for (const project of state.gameProjects) {
    if (project.status !== 'active') continue;
    const owner = findCompany(state, project.ownerId);
    const funder = project.funderId ? findCompany(state, project.funderId) : undefined;
    if (owner?.status === 'bankrupt' || funder?.status === 'bankrupt') {
      project.status = 'cancelled';
    }
  }
  for (const project of state.consoleProjects) {
    if (project.status !== 'active') continue;
    const owner = findCompany(state, project.ownerId);
    if (owner?.status === 'bankrupt') {
      project.status = 'cancelled';
    }
  }
  state.gameProjects = state.gameProjects.filter((project) => project.status === 'active');
  state.consoleProjects = state.consoleProjects.filter((project) => project.status === 'active');
}

function retireCompany(state: MonthSnapshot, company: CompanyState, monthIndex: number, events: SimEvent[]): void {
  for (const console of state.consoles) {
    if (console.ownerId === company.id && console.active) {
      console.active = false;
      console.retiredIndex = monthIndex;
    }
  }
  for (const game of state.games) {
    if (game.ownerId === company.id) game.active = false;
  }
  pushEvent(state, events, {
    kind: 'bankruptcy',
    importance: 5,
    headline: `${company.name}、経営破綻`,
    deck: `資金が尽きた。${company.consoleIds.length > 0 ? '自社ハードとソフト事業を停止する。' : 'ソフト事業を停止する。'}`,
    companyId: company.id,
    contributors: [company.id],
    tone: 'negative',
  });
}

function finalizeFirmValues(
  state: MonthSnapshot,
  snapshots: MonthSnapshot[],
): void {
  for (const company of state.companies) {
    const currentTrailing = company.month.revenue.total;
    let trailing = currentTrailing;
    let counted = 1;
    for (let index = snapshots.length - 1; index >= 0 && counted < 12; index -= 1) {
      const prior = snapshots[index].companies.find((candidate) => candidate.id === company.id);
      if (prior) {
        trailing += prior.month.revenue.total;
        counted += 1;
      }
    }
    company.trailingRevenue = trailing;
    const previous = snapshots[snapshots.length - 1]?.companies.find((candidate) => candidate.id === company.id);
    company.previousFirmValue = previous?.firmValue ?? company.firmValue;
    company.firmValue = computeFirmValue(company, state);
  }
}

function buildSnapshot(state: MonthSnapshot, monthIndex: number): MonthSnapshot {
  const games = [...state.games]
    .sort((a, b) => b.month.units - a.month.units)
    .slice(0, 10)
    .map((game) => game.id);
  const consoles = [...state.consoles]
    .sort((a, b) => b.month.hardwareUnits - a.month.hardwareUnits)
    .slice(0, 8)
    .map((console) => console.id);
  return {
    index: monthIndex,
    year: yearOf(monthIndex),
    month: monthOf(monthIndex),
    companies: structuredClone(state.companies),
    consoles: structuredClone(state.consoles),
    consoleProjects: structuredClone(state.consoleProjects),
    games: structuredClone(state.games),
    gameProjects: structuredClone(state.gameProjects),
    events: structuredClone(state.events),
    platformContracts: structuredClone(state.platformContracts ?? []),
    platformOffers: structuredClone(state.platformOffers ?? []),
    market: { ...state.market },
    gamingHouseholds: { ...state.gamingHouseholds },
    topGameIds: games,
    topConsoleIds: consoles,
  };
}

function resetForMonth(state: MonthSnapshot): void {
  state.events = [];
  for (const company of state.companies) {
    company.month = emptyCompanyMonth();
  }
  for (const console of state.consoles) {
    console.month = emptyConsoleMonth();
    console.monthSales = zeroMarketRecord();
  }
  for (const game of state.games) {
    game.month = emptyGameMonth();
  }
  state.market = emptyMarketSummary();
}

function addOpeningEvent(state: MonthSnapshot, events: SimEvent[]): void {
  pushEvent(state, events, {
    kind: 'market',
    importance: 3,
    headline: `${START_YEAR}年、ゲーム産業の${SIMULATION_YEARS}年が始まる`,
    deck: '8bit機の二強が君臨するなか、次世代機の開発競争が動き出す。やがて16bit機、CD-ROM、そしてDVD-ROMへ。ソフト会社も、ハードという夢を抱き始めた。',
    contributors: [],
    tone: 'neutral',
  });
}

/* ------------------------------------------------------------------ */
/* 経営モード（プレイヤー企業）                                         */
/* ------------------------------------------------------------------ */

function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

function usedGameTitlesInState(state: MonthSnapshot): Set<string> {
  return new Set([
    ...state.games.map((game) => game.title),
    ...state.gameProjects.map((project) => project.title),
  ]);
}

function uniqueConsoleNameForPlayer(
  state: MonthSnapshot,
  company: CompanyState,
  desired: string,
): string {
  const base = normalizeText(desired).slice(0, 20) || nextConsoleName(company, state);
  const used = getUsedConsoleNames(state);
  if (!used.has(base)) return base;
  for (let index = 2; index < 100; index += 1) {
    const candidate = `${base} ${index}`;
    if (!used.has(candidate)) return candidate;
  }
  return `${base}・改`;
}

interface PlayerSequelCandidate {
  entry: LatestIpEntry;
  game: GameState;
  nextSeries: number;
  nextTitle: string;
  ipBonus: number;
}

function getPlayerSequelCandidates(
  state: MonthSnapshot,
  companyId: string,
  genre: GenreId,
  startIndex: number,
): PlayerSequelCandidate[] {
  const candidates: PlayerSequelCandidate[] = [];
  for (const entry of collectLatestIpEntries(state, companyId, genre)) {
    if (entry.kind !== 'game' || !entry.game) continue;
    const game = entry.game;
    if (!game.active || isYearTitle(entry.ipTitle)) continue;
    if (entry.seriesNumber >= SERIES_SUFFIXES.length + 1) continue;
    const exclusive = findActivePlatformContractForIp(state, companyId, entry.ipId, startIndex);
    if (
      !canContinueFranchise(state, companyId, entry.ipId, game.lifetimeUnits) &&
      !exclusive
    ) {
      continue;
    }
    if (startIndex - game.releaseIndex < 6) continue;
    const nextSeries = entry.seriesNumber + 1;
    const suffix = SERIES_SUFFIXES[nextSeries - 2] ?? 'X';
    const ipBonus = sequelIpBonus(
      nextSeries,
      franchiseCumulativeUnits(state, companyId, entry.ipId),
    );
    candidates.push({
      entry,
      game,
      nextSeries,
      nextTitle: `${entry.ipTitle}${suffix}`,
      ipBonus,
    });
  }
  return candidates.sort((a, b) => b.game.lifetimeUnits - a.game.lifetimeUnits);
}

export function getSequelChoices(
  state: MonthSnapshot,
  companyId: string,
  genre: GenreId,
  startIndex: number,
): SequelChoice[] {
  return getPlayerSequelCandidates(state, companyId, genre, startIndex).map((candidate) => ({
    ipId: candidate.entry.ipId,
    ipTitle: candidate.entry.ipTitle,
    latestTitle: candidate.game.title,
    latestLifetimeUnits: candidate.game.lifetimeUnits,
    latestReleaseIndex: candidate.game.releaseIndex,
    nextSeriesNumber: candidate.nextSeries,
    nextTitle: candidate.nextTitle,
    ipBonus: candidate.ipBonus,
    genre,
  }));
}

/** 移植元にできる、発売済みの自社オリジナルタイトル。移植版は原作に含めるため除外する。 */
export function getPortSourceGames(state: MonthSnapshot, companyId: string): GameState[] {
  return state.games
    .filter((game) => game.ownerId === companyId && game.active && !game.isPort)
    .sort(
      (a, b) =>
        b.lifetimeUnits - a.lifetimeUnits ||
        b.releaseIndex - a.releaseIndex ||
        a.id.localeCompare(b.id),
    );
}

/** 選んだ原作をまだ移植していない、発売中の他機種。 */
export function getAvailablePortConsoles(
  state: MonthSnapshot,
  companyId: string,
  sourceGameId: string,
): ConsoleState[] {
  const source = state.games.find(
    (game) => game.id === sourceGameId && game.ownerId === companyId && game.active && !game.isPort,
  );
  if (!source) return [];
  return state.consoles
    .filter((console) => {
      if (!console.active || console.id === source.platformId) return false;
      const alreadyThere =
        state.games.some(
          (game) =>
            game.ownerId === companyId &&
            game.title === source.title &&
            game.platformId === console.id,
        ) ||
        state.gameProjects.some(
          (project) =>
            project.ownerId === companyId &&
            project.title === source.title &&
            project.platformId === console.id &&
            project.status === 'active',
        );
      return !alreadyThere;
    })
    .sort((a, b) => totalInstalledBase(b) - totalInstalledBase(a) || a.id.localeCompare(b.id));
}

export function suggestNewGameTitle(
  state: MonthSnapshot,
  genre: GenreId,
  salt = 0,
): string {
  const used = usedGameTitlesInState(state);
  const seed =
    (((state.index + 1) * 2654435761) ^
      ((salt + 1) * 40503) ^
      ((GENRE_IDS.indexOf(genre) + 1) * 977)) >>>
    0;
  const rng = new Rng(seed || 1);
  const prefixes = TITLE_PREFIXES[genre];
  const suffixes = TITLE_SUFFIXES[genre];
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const title = `${rng.pick(prefixes)}${rng.pick(suffixes)}`;
    if (!used.has(title)) return title;
  }
  const base = `${rng.pick(prefixes)}${rng.pick(suffixes)}`;
  for (let index = 2; index < 100; index += 1) {
    const candidate = `${base} ${index}`;
    if (!used.has(candidate)) return candidate;
  }
  return `${base}・新`;
}

export function getSuggestedConsoleName(state: MonthSnapshot, companyId: string): string {
  const company = findCompany(state, companyId);
  return company ? nextConsoleName(company, state) : '';
}

function playerMarketingBudget(
  company: CompanyState,
  scale: Scale,
  level: MarketingLevel,
): number {
  const power = 0.7 + (company.marketingPower / 100) * 0.6;
  return clamp(
    PLAYER_MARKETING_BASE[scale] * power * MARKETING_LEVEL_MULTIPLIER[level],
    0.2,
    8,
  );
}

function lineBusyIds(state: MonthSnapshot, companyId: string): Set<string> {
  return new Set(
    state.gameProjects
      .filter((project) => project.ownerId === companyId && project.status === 'active' && project.lineId)
      .map((project) => project.lineId as string),
  );
}

function lineQualityBonus(line: DevelopmentLineState, genre: GenreId): number {
  const match = line.specialty === genre;
  return clamp((line.proficiency - 40) * 0.05 + (match ? 3 : 0), -2, 8);
}

function createInitialDevelopmentLines(company: CompanyState): DevelopmentLineState[] {
  const count = Math.max(MIN_DEVELOPMENT_LINES, company.devSlots);
  const genres = [...GENRE_IDS].sort(
    (a, b) =>
      company.genreAffinity[b] - company.genreAffinity[a] ||
      GENRE_IDS.indexOf(a) - GENRE_IDS.indexOf(b),
  );
  return Array.from({ length: count }, (_, index) => {
    const specialty = genres[index % genres.length];
    const proficiency = clamp(
      Math.round(
        28 + company.softwareStrength * 0.36 + (company.genreAffinity[specialty] - 0.95) * 60 - index * 3,
      ),
      25,
      88,
    );
    return {
      id: `${company.id}-line-${index + 1}`,
      name: `第${index + 1}スタジオ`,
      specialty,
      proficiency,
    };
  });
}

function createInitialHardwareLines(company: CompanyState): HardwareDevelopmentLineState[] {
  return company.kind === 'hardware'
    ? [{ id: `${company.id}-hardware-line-1`, name: 'ハード開発ライン' }]
    : [];
}

function assignInitialProjectsToLines(company: CompanyState, state: MonthSnapshot): void {
  if (!company.developmentLines) return;
  const busy = lineBusyIds(state, company.id);
  for (const project of state.gameProjects) {
    if (project.ownerId !== company.id || project.status !== 'active' || project.isLaunchTitle) continue;
    if (project.lineId) continue;
    const free = company.developmentLines.find((line) => !busy.has(line.id));
    if (!free) break;
    project.lineId = free.id;
    busy.add(free.id);
  }
}

function nextDevelopmentLineNumber(company: CompanyState): number {
  let max = company.developmentLines?.length ?? 0;
  for (const line of company.developmentLines ?? []) {
    const match = /-line-(\d+)$/.exec(line.id);
    if (match) max = Math.max(max, Number.parseInt(match[1], 10));
  }
  return max + 1;
}

function playerQualityExpectation(
  company: CompanyState,
  genre: GenreId,
  scale: Scale,
  specs: ConsoleSpecs,
  isSequel: boolean,
): number {
  const base =
    42 +
    company.softwareStrength * 0.32 +
    (company.genreAffinity[genre] - 1) * 32 +
    (company.morale - 70) * 0.05;
  const scaleBonus = scale === 'small' ? -4 : scale === 'medium' ? 0 : 5;
  const difficultyPenalty = specs.devDifficulty > 65 ? -3 : specs.devDifficulty > 45 ? -1 : 0;
  return clamp(
    Math.round(base + scaleBonus + difficultyPenalty + (isSequel ? 2 : 0)),
    25,
    96,
  );
}

function failedGamePreview(
  reason: string,
  partial: Partial<PlayerGamePreview> = {},
): PlayerGamePreview {
  return {
    ok: false,
    reason,
    title: '',
    genre: 'rpg',
    scale: 'medium',
    platformId: '',
    isSequel: false,
    ipBonus: 1,
    qualityExpectation: 0,
    totalBudget: 0,
    devMonths: PLAYER_GAME_DEV_MONTHS.medium,
    monthlyDevCost: 0,
    marketingBudget: 0,
    price: 0,
    releaseIndex: 0,
    slotsUsed: 0,
    slotsTotal: 0,
    ...partial,
  };
}

export function getPlayerGamePreview(
  state: MonthSnapshot,
  companyId: string,
  plan: GamePlan,
  startIndex: number,
): PlayerGamePreview {
  const company = findCompany(state, companyId);
  if (!company || company.status !== 'active') {
    return failedGamePreview('会社が活動していないため企画できない。');
  }
  const lines = company.developmentLines;
  const busyLines = lineBusyIds(state, companyId);
  let slotsUsed = getLatestRegularProjectCount(state, companyId);
  if (lines) {
    const unassignedRegular = state.gameProjects.filter(
      (project) =>
        project.ownerId === companyId &&
        project.status === 'active' &&
        !project.isLaunchTitle &&
        !project.lineId,
    ).length;
    slotsUsed = Math.min(
      lines.length,
      lines.filter((line) => busyLines.has(line.id)).length + unassignedRegular,
    );
  }
  const slotsTotal = lines ? lines.length : company.devSlots;
  const base = { slotsUsed, slotsTotal };
  if (slotsUsed >= slotsTotal) {
    return failedGamePreview(`開発ラインが満杯（${slotsUsed}/${slotsTotal}）。`, base);
  }
  let chosenLine: DevelopmentLineState | undefined;
  if (lines) {
    if (plan.lineId) {
      chosenLine = lines.find((line) => line.id === plan.lineId);
      if (!chosenLine) return failedGamePreview('指定した開発ラインが見つからない。', base);
      if (busyLines.has(chosenLine.id)) {
        return failedGamePreview(`「${chosenLine.name}」はすでに別の開発に入っている。`, base);
      }
    } else {
      chosenLine = lines.find((line) => !busyLines.has(line.id));
      if (!chosenLine) return failedGamePreview('空いている開発ラインがない。', base);
    }
  }
  if (!GENRES[plan.genre]) {
    return failedGamePreview('ジャンルを選択してください。', base);
  }
  if (!(plan.marketingLevel in MARKETING_LEVEL_MULTIPLIER)) {
    return failedGamePreview('宣伝方針を選択してください。', base);
  }
  if (
    !Number.isFinite(plan.price) ||
    plan.price < MANAGEMENT_GAME_PRICE_MIN ||
    plan.price > MANAGEMENT_GAME_PRICE_MAX
  ) {
    return failedGamePreview('価格は1,000〜15,000円で設定してください。', base);
  }
  let localizationCost = 0;
  if (plan.markets) {
    for (const market of getForeignMarkets(company.home)) {
      const mode = plan.markets[market];
      if (mode === undefined) continue;
      if (mode !== 'localized' && mode !== 'export' && mode !== 'skip') {
        return failedGamePreview('海外市場の販売方法が不正です。', base);
      }
      if (mode === 'localized') localizationCost += getLocalizationCost(market, plan.scale);
    }
  }
  let initialPrintUnits: number | null = null;
  if (plan.initialPrint !== undefined && plan.initialPrint !== 'auto') {
    if (
      typeof plan.initialPrint !== 'number' ||
      !Number.isFinite(plan.initialPrint) ||
      plan.initialPrint < 0 ||
      plan.initialPrint > MAX_INITIAL_PRINT
    ) {
      return failedGamePreview(
        `初回プレスは0〜${MAX_INITIAL_PRINT.toLocaleString('ja-JP')}本で指定する。`,
        base,
      );
    }
    initialPrintUnits = Math.floor(plan.initialPrint);
  }

  const platform = findConsole(state, plan.platformId);
  if (!platform || !platform.active) {
    return failedGamePreview('販売先のハードを選択してください。', base);
  }

  let title = '';
  let isSequel = false;
  let ipBonus = 1;
  if (plan.sequelIpId) {
    const candidate = getPlayerSequelCandidates(
      state,
      companyId,
      plan.genre,
      startIndex,
    ).find((item) => item.entry.ipId === plan.sequelIpId);
    if (!candidate) {
      return failedGamePreview('そのIPの続編は、今は企画できない。', base);
    }
    title = candidate.nextTitle;
    isSequel = true;
    ipBonus = candidate.ipBonus;
    const contract = findActivePlatformContractForIp(
      state,
      companyId,
      plan.sequelIpId,
      startIndex,
    );
    if (contract && contract.platformId !== plan.platformId) {
      return failedGamePreview(
        `「${candidate.entry.ipTitle}」は独占契約により${platformName(state, contract.platformId)}向けに限定されている。`,
        base,
      );
    }
  } else {
    const entered = normalizeText(plan.title);
    if (!entered) return failedGamePreview('タイトルを入力してください。', base);
    if (entered.length > 24) return failedGamePreview('タイトルは24文字以内にしてください。', base);
    if (usedGameTitlesInState(state).has(entered)) {
      return failedGamePreview('同じタイトルの作品がすでにある。', base);
    }
    title = entered;
  }

  const devMonths = softwareDevelopmentMonths(PLAYER_GAME_DEV_MONTHS[plan.scale], startIndex);
  const totalBudget = PLAYER_GAME_BUDGETS[plan.scale];
  const marketingBudget = playerMarketingBudget(company, plan.scale, plan.marketingLevel);
  const lineMatch = chosenLine ? chosenLine.specialty === plan.genre : false;
  const lineBonus = chosenLine ? lineQualityBonus(chosenLine, plan.genre) : 0;
  const platformPerformance = getPlatformPerformance(
    platform.specs,
    plan.genre,
    plan.scale,
    startIndex,
  );
  const qualityExpectation = clamp(
    Math.round(
      playerQualityExpectation(company, plan.genre, plan.scale, platform.specs, isSequel) +
        lineBonus +
        platformPerformance.qualityBonus,
    ),
    25,
    96,
  );
  const releaseIndex = adjustReleaseForSeason(startIndex + devMonths, company);
  const fields = {
    title,
    genre: plan.genre,
    scale: plan.scale,
    platformId: plan.platformId,
    isSequel,
    ipBonus,
    qualityExpectation,
    totalBudget,
    devMonths,
    monthlyDevCost: totalBudget / devMonths,
    marketingBudget,
    price: plan.price,
    releaseIndex,
    slotsUsed,
    slotsTotal,
    lineId: chosenLine?.id,
    lineName: chosenLine?.name,
    lineSpecialty: chosenLine?.specialty,
    lineProficiency: chosenLine?.proficiency,
    lineMatch,
    lineBonus,
    localizationCost,
    initialPrintUnits,
    initialPrintCost: ((initialPrintUnits ?? 0) * DISC_COST) / 100_000_000,
  };
  if (releaseIndex > SIMULATION_MONTHS - 1) {
    return { ...fields, ok: false, reason: `発売が${dateLabel(SIMULATION_MONTHS - 1)}に間に合わない。` };
  }
  const finance =
    company.cash +
    (company.firmValue >= 0 ? Math.max(0, company.creditLine - company.debt) : 0);
  if (finance < localizationCost) {
    return {
      ...fields,
      ok: false,
      reason: `資金枠が足りない（現地化費${localizationCost.toFixed(1)}億円）。`,
    };
  }
  return { ...fields, ok: true };
}

function failedPortPreview(
  reason: string,
  partial: Partial<PlayerPortPreview> = {},
): PlayerPortPreview {
  return {
    ok: false,
    reason,
    title: '',
    genre: 'rpg',
    scale: 'medium',
    platformId: '',
    sourceGameId: '',
    sourcePlatformId: '',
    sourceReleaseIndex: -1,
    qualityExpectation: 25,
    totalBudget: 0,
    devMonths: 0,
    monthlyDevCost: 0,
    marketingBudget: 0,
    price: 0,
    releaseIndex: 0,
    slotsUsed: 0,
    slotsTotal: 0,
    ...partial,
  };
}

export function getPlayerPortPreview(
  state: MonthSnapshot,
  companyId: string,
  plan: PortPlan,
  startIndex: number,
): PlayerPortPreview {
  const company = findCompany(state, companyId);
  if (!company || company.status !== 'active') {
    return failedPortPreview('会社が活動していないため移植できない。');
  }
  const lines = company.developmentLines;
  const busyLines = lineBusyIds(state, companyId);
  let slotsUsed = getLatestRegularProjectCount(state, companyId);
  if (lines) {
    const unassignedRegular = state.gameProjects.filter(
      (project) =>
        project.ownerId === companyId &&
        project.status === 'active' &&
        !project.isLaunchTitle &&
        !project.lineId,
    ).length;
    slotsUsed = Math.min(
      lines.length,
      lines.filter((line) => busyLines.has(line.id)).length + unassignedRegular,
    );
  }
  const slotsTotal = lines ? lines.length : company.devSlots;
  const base = { slotsUsed, slotsTotal };
  if (slotsUsed >= slotsTotal) {
    return failedPortPreview(`開発ラインが満杯（${slotsUsed}/${slotsTotal}）。`, base);
  }

  const source = state.games.find(
    (game) => game.id === plan.sourceGameId && game.ownerId === companyId,
  );
  if (!source || !source.active) {
    return failedPortPreview('移植する自社タイトルを選択してください。', base);
  }
  if (source.isPort) {
    return failedPortPreview(
      '移植版をさらに移植することはできない。原作のタイトルを選んでください。',
      base,
    );
  }

  const platform = findConsole(state, plan.platformId);
  if (!platform || !platform.active) {
    return failedPortPreview('移植先の発売中ハードを選択してください。', base);
  }
  if (platform.id === source.platformId) {
    return failedPortPreview('原作のハードとは別の機種を選択してください。', base);
  }
  if (!getAvailablePortConsoles(state, companyId, source.id).some((console) => console.id === platform.id)) {
    return failedPortPreview(
      'このタイトルはこのハードですでに販売中か、移植の計画がある。',
      base,
    );
  }
  const exclusiveContract = findActivePlatformContractForIp(
    state,
    companyId,
    source.ipId,
    startIndex,
  );
  if (exclusiveContract && exclusiveContract.platformId !== platform.id) {
    return failedPortPreview(
      `「${source.ipTitle}」は独占契約により${platformName(state, exclusiveContract.platformId)}向けに限定されている。`,
      base,
    );
  }

  let chosenLine: DevelopmentLineState | undefined;
  if (lines) {
    if (plan.lineId) {
      chosenLine = lines.find((line) => line.id === plan.lineId);
      if (!chosenLine) return failedPortPreview('指定した開発ラインが見つからない。', base);
      if (busyLines.has(chosenLine.id)) {
        return failedPortPreview(`「${chosenLine.name}」はすでに別の開発に入っている。`, base);
      }
    } else {
      chosenLine = lines.find((line) => !busyLines.has(line.id));
      if (!chosenLine) return failedPortPreview('空いている開発ラインがない。', base);
    }
  }

  if (!(plan.marketingLevel in MARKETING_LEVEL_MULTIPLIER)) {
    return failedPortPreview('宣伝方針を選択してください。', base);
  }

  let localizationCost = 0;
  if (plan.markets) {
    for (const market of getForeignMarkets(company.home)) {
      const mode = plan.markets[market];
      if (mode === undefined) continue;
      if (mode !== 'localized' && mode !== 'export' && mode !== 'skip') {
        return failedPortPreview('海外市場の販売方法が不正です。', base);
      }
      if (mode === 'localized') localizationCost += getLocalizationCost(market, source.scale);
    }
  }
  let initialPrintUnits: number | null = null;
  if (plan.initialPrint !== undefined && plan.initialPrint !== 'auto') {
    if (
      typeof plan.initialPrint !== 'number' ||
      !Number.isFinite(plan.initialPrint) ||
      plan.initialPrint < 0 ||
      plan.initialPrint > MAX_INITIAL_PRINT
    ) {
      return failedPortPreview(
        `初回プレスは0〜${MAX_INITIAL_PRINT.toLocaleString('ja-JP')}本で指定する。`,
        base,
      );
    }
    initialPrintUnits = Math.floor(plan.initialPrint);
  }

  const devMonths = softwareDevelopmentMonths(PORT_GAME_DEV_MONTHS[source.scale], startIndex);
  const totalBudget = PORT_GAME_BUDGETS[source.scale];
  const marketingBudget = playerMarketingBudget(company, source.scale, plan.marketingLevel);
  const lineMatch = chosenLine ? chosenLine.specialty === source.genre : false;
  const lineBonus = chosenLine ? lineQualityBonus(chosenLine, source.genre) : 0;
  const difficultyPenalty =
    platform.specs.devDifficulty > 65 ? -3 : platform.specs.devDifficulty > 45 ? -1 : 0;
  const platformPerformance = getPlatformPerformance(
    platform.specs,
    source.genre,
    source.scale,
    startIndex,
  );
  const qualityExpectation = clamp(
    Math.round(
      source.quality + difficultyPenalty + lineBonus * 0.5 + platformPerformance.qualityBonus,
    ),
    25,
    100,
  );
  const releaseIndex = adjustReleaseForSeason(startIndex + devMonths, company);
  const fields = {
    title: source.title,
    genre: source.genre,
    scale: source.scale,
    platformId: platform.id,
    sourceGameId: source.id,
    sourcePlatformId: source.platformId,
    sourceReleaseIndex: source.releaseIndex,
    qualityExpectation,
    totalBudget,
    devMonths,
    monthlyDevCost: totalBudget / devMonths,
    marketingBudget,
    price: source.price,
    releaseIndex,
    slotsUsed,
    slotsTotal,
    lineId: chosenLine?.id,
    lineName: chosenLine?.name,
    lineSpecialty: chosenLine?.specialty,
    lineProficiency: chosenLine?.proficiency,
    lineMatch,
    lineBonus,
    localizationCost,
    initialPrintUnits,
    initialPrintCost: ((initialPrintUnits ?? 0) * DISC_COST) / 100_000_000,
  };
  if (releaseIndex > SIMULATION_MONTHS - 1) {
    return {
      ...fields,
      ok: false,
      reason: `発売が${dateLabel(SIMULATION_MONTHS - 1)}に間に合わない。`,
    };
  }
  const finance =
    company.cash +
    (company.firmValue >= 0 ? Math.max(0, company.creditLine - company.debt) : 0);
  if (finance < localizationCost) {
    return {
      ...fields,
      ok: false,
      reason: `資金枠が足りない（現地化費${localizationCost.toFixed(1)}億円）。`,
    };
  }
  return { ...fields, ok: true };
}

const EMPTY_CONSOLE_SPECS: ConsoleSpecs = {
  twoD: 0,
  threeD: 0,
  audio: 0,
  load: 0,
  reliability: 0,
  devDifficulty: 0,
};

function failedConsolePreview(
  reason: string,
  partial: Partial<PlayerConsolePreview> = {},
): PlayerConsolePreview {
  return {
    ok: false,
    reason,
    specs: EMPTY_CONSOLE_SPECS,
    bom: 0,
    totalBudget: 0,
    monthlyRnd: 0,
    devMonths: 0,
    targetLaunchIndex: 0,
    isEntrant: false,
    flagshipCount: 1,
    supportTitleCount: 0,
    supportBudgetEstimate: 0,
    launchMarketing: 0,
    marketingMonthly: 0,
    marketingMonths: 0,
    netPricePerUnit: 0,
    unitMargin: 0,
    royaltyRate: 0,
    sourcing: 'domestic',
    fxExposed: false,
    ...partial,
  };
}

function consolePlanCoreValues(
  plan: ConsolePlan,
  startIndex: number,
  isEntrant: boolean,
  generation: number,
) {
  const sourcing = plan.sourcing ?? 'domestic';
  const sourcingSpec = SOURCING_SPECS[sourcing];
  const baseSpecs = computeConsoleSpecs(plan.design);
  const specs = {
    ...baseSpecs,
    reliability: clamp(baseSpecs.reliability + sourcingSpec.reliabilityDelta, 0, 100),
  };
  const bom = computeConsoleBom(plan.design) * sourcingSpec.bomMultiplier;
  const totalBudget = Math.max(4, getHardwareDevelopmentBudget(plan.design, startIndex) + sourcingSpec.rndBudgetDelta);
  const devMonths = Math.max(
    12,
    consoleDevelopmentMonths(plan.design, generation, startIndex, isEntrant) + sourcingSpec.devMonthsDelta,
  );
  const targetLaunchIndex = startIndex + devMonths;
  const launchMarketing = Math.max(0, plan.launchMarketing);
  const marketingMonthly =
    launchMarketing > 0 ? clamp(launchMarketing * 0.18, 1.5, 4.5) : 0;
  const marketingMonths = launchMarketing > 0 ? CONSOLE_MARKETING_MONTHS : 0;
  const netPricePerUnit = Math.round(plan.price * CONSOLE_WHOLESALE_FACTOR - bom);
  const unitMargin = plan.price * CONSOLE_WHOLESALE_FACTOR - bom;
  return {
    specs,
    bom,
    totalBudget,
    monthlyRnd: totalBudget / devMonths,
    devMonths,
    targetLaunchIndex,
    isEntrant,
    flagshipCount: 1,
    supportTitleCount: isEntrant ? 2 : 0,
    supportBudgetEstimate: isEntrant ? 19 : 0,
    launchMarketing,
    marketingMonthly,
    marketingMonths,
    netPricePerUnit,
    unitMargin,
    royaltyRate: plan.royaltyRate,
    sourcing,
    fxExposed: sourcingSpec.fxExposed,
  };
}

export function getPlayerConsolePreview(
  state: MonthSnapshot,
  companyId: string,
  plan: ConsolePlan,
  startIndex: number,
  options: { allowMissingHardwareLine?: boolean } = {},
): PlayerConsolePreview {
  const company = findCompany(state, companyId);
  if (!company || company.status !== 'active') {
    return failedConsolePreview('会社が活動していないため開発できない。');
  }
  const cpuOk =
    plan.design.cpu === 'legacy16' ||
    plan.design.cpu === 'licensed32' ||
    plan.design.cpu === 'custom32';
  const videoOk =
    plan.design.video === 'sprite' ||
    plan.design.video === 'hybrid' ||
    plan.design.video === 'polygon';
  const mediaOk = plan.design.media in MEDIA_PARTS;
  const ramOk =
    plan.design.ram === 'low' || plan.design.ram === 'mid' || plan.design.ram === 'high';
  if (!cpuOk || !videoOk || !mediaOk || !ramOk) {
    return failedConsolePreview('選択できない部品が含まれている。');
  }
  if (
    !Number.isFinite(plan.price) ||
    plan.price < MIN_NEW_CONSOLE_PRICE ||
    plan.price > MANAGEMENT_CONSOLE_PRICE_MAX
  ) {
    return failedConsolePreview(
      `本体価格は${MIN_NEW_CONSOLE_PRICE.toLocaleString('ja-JP')}〜${MANAGEMENT_CONSOLE_PRICE_MAX.toLocaleString('ja-JP')}円で設定してください。`,
    );
  }
  if (!Number.isFinite(plan.launchMarketing) || plan.launchMarketing < 0 || plan.launchMarketing > 60) {
    return failedConsolePreview('発売時広告費は0〜60億円で設定してください。');
  }
  if (!Number.isFinite(plan.royaltyRate) || plan.royaltyRate < 0.05 || plan.royaltyRate > 0.2) {
    return failedConsolePreview('ライセンス料は5〜20%で設定してください。');
  }
  if (plan.sourcing !== undefined && !(plan.sourcing in SOURCING_SPECS)) {
    return failedConsolePreview('選択できない生産・調達方法が含まれている。');
  }
  const designYear = yearOf(startIndex);
  if (!isMediaAvailable(plan.design.media, designYear)) {
    return failedConsolePreview(
      `${MEDIA_PARTS[plan.design.media].label}は${MEDIA_AVAILABLE_FROM[plan.design.media]}年から選択できる。`,
    );
  }

  const isEntrant = company.kind === 'software';
  const fields = consolePlanCoreValues(
    plan,
    startIndex,
    isEntrant,
    nextConsoleGeneration(company, state),
  );
  const fail = (reason: string): PlayerConsolePreview => ({ ...fields, ok: false, reason });

  if (hasActiveConsoleProject(state, companyId)) {
    return fail('すでにハードを開発中。次の本体は、それが発売されてから。');
  }
  if (!options.allowMissingHardwareLine) {
    const hardwareLines = company.hardwareDevelopmentLines ?? [];
    if (hardwareLines.length === 0) {
      return fail('ハードを開発するには、ハード開発ラインを先に開設する。');
    }
    if (
      plan.hardwareLineId &&
      !hardwareLines.some((line) => line.id === plan.hardwareLineId)
    ) {
      return fail('指定したハード開発ラインが見つからない。');
    }
  }
  if (isEntrant) {
    if (company.consoleIds.length > 0) {
      return fail('すでに自社ハードの実績がある。次世代機として開発してください。');
    }
  } else {
    const newestConsole = activeConsolesOwned(state, companyId).sort(
      (a, b) => b.launchIndex - a.launchIndex,
    )[0];
    if (newestConsole && startIndex - newestConsole.launchIndex < 24) {
      return fail('次世代機の開発は、現行機の発売から24か月経ってから。');
    }
  }
  if (fields.targetLaunchIndex > SIMULATION_MONTHS - 1) {
    return fail(`発売が${dateLabel(SIMULATION_MONTHS - 1)}に間に合わない。`);
  }
  const finance =
    company.cash +
    (company.firmValue >= 0 ? Math.max(0, company.creditLine - company.debt) : 0);
  if (finance < fields.totalBudget) {
    return fail(
      `研究開発費${fields.totalBudget.toFixed(0)}億円をまかなう資金が足りない。借入枠を確認する。`,
    );
  }
  return { ...fields, ok: true };
}

export function getPlayerConsolePriceFloor(console: ConsoleState): number {
  return Math.max(
    MIN_OLD_CONSOLE_PRICE,
    Math.ceil((computeConsoleBom(console.design) * 0.75) / 100) * 100,
  );
}

function nextHardwareProductionLineNumber(company: CompanyState): number {
  const used = new Set((company.hardwareProductionLines ?? []).map((line) => line.id));
  let number = (company.hardwareProductionLines?.length ?? 0) + 1;
  while (used.has(`${company.id}-production-line-${number}`)) number += 1;
  return number;
}

function canAssignProductionTarget(
  state: MonthSnapshot,
  companyId: string,
  consoleId: string | undefined,
): boolean {
  if (!consoleId) return true;
  const console = state.consoles.find(
    (candidate) => candidate.id === consoleId && candidate.ownerId === companyId,
  );
  if (console?.active) return true;
  return state.consoleProjects.some(
    (project) =>
      project.consoleId === consoleId &&
      project.ownerId === companyId &&
      project.status === 'active',
  );
}

function applyPlayerCommands(
  state: MonthSnapshot,
  memory: SimMemory,
  playerId: string,
  monthIndex: number,
  commands: ManagementCommand[],
  rng: Rng,
  results: ManagementCommandResult[],
  humanIds: ReadonlySet<string> = new Set(),
): void {
  const player = findCompany(state, playerId);
  if (!player || player.status !== 'active') {
    for (const command of commands.slice(0, ACTIONS_PER_MONTH)) {
      results.push({
        type: command.type,
        ok: false,
        message: '会社が活動していないため実行できない。',
      });
    }
    return;
  }

  commands.forEach((command, index) => {
    if (index >= ACTIONS_PER_MONTH) {
      results.push({
        type: command.type,
        ok: false,
        message: `経営アクションは1か月に${ACTIONS_PER_MONTH}つまで。`,
      });
      return;
    }

    switch (command.type) {
      case 'start-game': {
        const preview = getPlayerGamePreview(state, playerId, command, monthIndex);
        if (!preview.ok) {
          results.push({
            type: 'start-game',
            ok: false,
            message: preview.reason ?? '企画できなかった。',
          });
          return;
        }
        const platform = findConsole(state, command.platformId);
        if (!platform) {
          results.push({ type: 'start-game', ok: false, message: '販売先のハードが見つからない。' });
          return;
        }

        let title = '';
        let ipId = '';
        let ipTitle = '';
        let seriesNumber = 1;
        let ipBonus = 1;
        let isSequel = false;

        if (command.sequelIpId) {
          const candidate = getPlayerSequelCandidates(
            state,
            playerId,
            command.genre,
            monthIndex,
          ).find((item) => item.entry.ipId === command.sequelIpId);
          if (!candidate) {
            results.push({ type: 'start-game', ok: false, message: 'その続編企画は実行できない。' });
            return;
          }
          title = uniqueTitle(candidate.nextTitle, memory, '・続');
          ipId = candidate.entry.ipId;
          ipTitle = candidate.entry.ipTitle;
          seriesNumber = candidate.nextSeries;
          ipBonus = candidate.ipBonus;
          isSequel = true;
        } else {
          title = uniqueTitle(normalizeText(command.title), memory, '・改');
          ipId = `ip-${memory.nextIpId++}`;
          ipTitle = title;
          ipBonus = 1;
        }

        if ((preview.localizationCost ?? 0) > 0) {
          player.month.costs.localization += preview.localizationCost ?? 0;
        }
        const quality = computeGameQuality(
          player,
          command.genre,
          command.scale,
          platform.specs,
          false,
          isSequel,
          rng,
          preview.lineBonus ?? 0,
          monthIndex,
        );
        addGameProject(state, memory, {
          owner: player,
          title,
          genre: command.genre,
          platformId: command.platformId,
          scale: command.scale,
          startIndex: monthIndex,
          totalMonths: preview.devMonths,
          releaseIndex: preview.releaseIndex,
          quality,
          price: command.price,
          marketingBudget: preview.marketingBudget,
          totalBudget: preview.totalBudget,
          ipId,
          ipTitle,
          seriesNumber,
          ipBonus,
          lineId: preview.lineId,
          markets: command.markets ? { ...command.markets } : undefined,
          initialPrint: preview.initialPrintUnits ?? null,
          isLaunchTitle: false,
          isSequel,
        });
        if (isSequel) {
          const contract = findActivePlatformContractForIp(state, player.id, ipId, monthIndex);
          if (contract && contract.platformId === command.platformId) {
            consumePlatformContractInstallment(state, player.id, ipId, monthIndex);
          }
        }
        const extraCostText =
          (preview.localizationCost ?? 0) > 0
            ? ` 海外現地化費 ${(preview.localizationCost ?? 0).toFixed(1)}億円。`
            : '';
        const printText =
          preview.initialPrintUnits !== null && preview.initialPrintUnits !== undefined
            ? ` 初回プレス ${preview.initialPrintUnits.toLocaleString('ja-JP')}本。`
            : '';
        results.push({
          type: 'start-game',
          ok: true,
          message: `「${title}」の開発を開始。${dateLabel(preview.releaseIndex)}発売予定（${preview.devMonths}か月）。${extraCostText}${printText}`,
        });
        return;
      }

      case 'port-game': {
        const preview = getPlayerPortPreview(state, playerId, command, monthIndex);
        if (!preview.ok) {
          results.push({
            type: 'port-game',
            ok: false,
            message: preview.reason ?? '移植できなかった。',
          });
          return;
        }
        const source = state.games.find((game) => game.id === command.sourceGameId);
        if (!source) {
          results.push({ type: 'port-game', ok: false, message: '移植元のタイトルが見つからない。' });
          return;
        }
        if ((preview.localizationCost ?? 0) > 0) {
          player.month.costs.localization += preview.localizationCost ?? 0;
        }
        addGameProject(state, memory, {
          owner: player,
          title: source.title,
          genre: source.genre,
          platformId: command.platformId,
          scale: source.scale,
          startIndex: monthIndex,
          totalMonths: preview.devMonths,
          releaseIndex: preview.releaseIndex,
          quality: preview.qualityExpectation,
          price: preview.price,
          marketingBudget: preview.marketingBudget,
          totalBudget: preview.totalBudget,
          ipId: source.ipId,
          ipTitle: source.ipTitle,
          seriesNumber: source.seriesNumber,
          ipBonus: source.ipBonus,
          lineId: preview.lineId,
          markets: command.markets ? { ...command.markets } : undefined,
          initialPrint: preview.initialPrintUnits ?? null,
          isLaunchTitle: false,
          isSequel: false,
          isPort: true,
          portedFromGameId: source.id,
        });
        const extraCostText =
          (preview.localizationCost ?? 0) > 0
            ? ` 海外現地化費 ${(preview.localizationCost ?? 0).toFixed(1)}億円。`
            : '';
        const printText =
          preview.initialPrintUnits !== null && preview.initialPrintUnits !== undefined
            ? ` 初回プレス ${preview.initialPrintUnits.toLocaleString('ja-JP')}本。`
            : '';
        results.push({
          type: 'port-game',
          ok: true,
          message: `「${source.title}」の移植開発を開始。${platformName(state, source.platformId)}から${platformName(state, command.platformId)}へ、${dateLabel(preview.releaseIndex)}発売予定（${preview.devMonths}か月）。${extraCostText}${printText}`,
        });
        return;
      }

      case 'start-console': {
        const preview = getPlayerConsolePreview(state, playerId, command, monthIndex, {
          // 旧セーブの start-console には hardwareLineId プロパティ自体がない。
          // 新しい計画はハード開発ライン未設置でもプロパティを持つため、要件を適用する。
          allowMissingHardwareLine: !Object.prototype.hasOwnProperty.call(
            command,
            'hardwareLineId',
          ),
        });
        if (!preview.ok) {
          results.push({
            type: 'start-console',
            ok: false,
            message: preview.reason ?? 'ハードを開発できなかった。',
          });
          return;
        }
        const name = uniqueConsoleNameForPlayer(state, player, command.name);
        const generation = nextConsoleGeneration(player, state);
        const color =
          CONSOLE_COLORS[
            (state.consoles.length + state.consoleProjects.length) % CONSOLE_COLORS.length
          ];
        const startedConsoleProject = addConsoleProject(
          state,
          memory,
          {
            owner: player,
            name,
            generation,
            design: command.design,
            specs: preview.specs,
            targetLaunchIndex: preview.targetLaunchIndex,
            price: command.price,
            bom: preview.bom,
            royaltyRate: preview.royaltyRate,
            launchMarketing: preview.launchMarketing,
            marketingMonthly: preview.marketingMonthly,
            marketingMonthsLeft: preview.marketingMonths,
            isEntrant: preview.isEntrant,
            color,
            flagshipCount: preview.flagshipCount,
            sourcing: preview.sourcing,
            totalBudget: preview.totalBudget,
          },
          rng,
          state.events,
          true,
          humanIds,
        );
        if (preview.isEntrant && startedConsoleProject) {
          player.creditLine += 40;
        }
        results.push({
          type: 'start-console',
          ok: true,
          message: `「${name}」の開発を開始（${SOURCING_SPECS[preview.sourcing].label}）。${dateLabel(preview.targetLaunchIndex)}発売予定。看板ソフト1本${preview.isEntrant ? 'と協力会社2本のタイトル' : ''}が同時に動き出す。`,
        });
        return;
      }

      case 'cut-console-price': {
        const console = findConsole(state, command.consoleId);
        if (!console || console.ownerId !== playerId || !console.active) {
          results.push({
            type: 'cut-console-price',
            ok: false,
            message: '値下げできる自社ハードがない。',
          });
          return;
        }
        if (console.lastPriceCutIndex === monthIndex) {
          results.push({
            type: 'cut-console-price',
            ok: false,
            message: '同じ月に同じハードを二度値下げすることはできない。',
          });
          return;
        }
        const newPrice = Math.round(command.newPrice);
        const floor = getPlayerConsolePriceFloor(console);
        if (!Number.isFinite(newPrice) || newPrice >= console.price) {
          results.push({
            type: 'cut-console-price',
            ok: false,
            message: '新しい価格は、現在の価格より安く設定してください。',
          });
          return;
        }
        if (newPrice < floor) {
          results.push({
            type: 'cut-console-price',
            ok: false,
            message: `価格の下限は${floor.toLocaleString('ja-JP')}円。`,
          });
          return;
        }
        const oldPrice = console.price;
        const age = monthIndex - console.launchIndex;
        const cutRate = (oldPrice - newPrice) / oldPrice;
        console.price = newPrice;
        console.priceCutCount += 1;
        console.lastPriceCutIndex = monthIndex;
        pushEvent(state, state.events, {
          kind: 'price_cut',
          importance: cutRate >= 0.15 ? 4 : 3,
          headline: `${player.shortName}、「${console.name}」を${formatYen(newPrice)}に値下げ`,
          deck: `値下げ幅${formatYen(oldPrice - newPrice)}。発売から${Math.max(0, age)}か月でのテコ入れ。`,
          companyId: player.id,
          consoleId: console.id,
          contributors: [player.id],
          tone: cutRate >= 0.15 ? 'drama' : 'neutral',
        });
        results.push({
          type: 'cut-console-price',
          ok: true,
          message: `「${console.name}」を${formatYen(oldPrice)}から${formatYen(newPrice)}へ値下げ。`,
        });
        return;
      }

      case 'promote-game': {
        const game = findGame(state, command.gameId);
        if (!game || game.ownerId !== playerId || !game.active || game.isLegacy) {
          results.push({
            type: 'promote-game',
            ok: false,
            message: '追加販促できる自社タイトルがない。',
          });
          return;
        }
        const cost = PROMOTION_COSTS[command.tier];
        if (cost === undefined) {
          results.push({ type: 'promote-game', ok: false, message: '販促プランが不明。' });
          return;
        }
        game.marketingBudget += cost;
        player.month.costs.marketing += cost;
        results.push({
          type: 'promote-game',
          ok: true,
          message: `「${game.title}」に追加販促${cost.toFixed(1)}億円。`,
        });
        return;
      }

      case 'set-game-price': {
        const game = findGame(state, command.gameId);
        if (!game || game.ownerId !== playerId || !game.active || game.isLegacy) {
          results.push({
            type: 'set-game-price',
            ok: false,
            message: '価格を変更できる自社タイトルがない。',
          });
          return;
        }
        if (game.lastPriceChangeIndex === monthIndex) {
          results.push({
            type: 'set-game-price',
            ok: false,
            message: '同じ月に同じタイトルの価格は二度変更できない。',
          });
          return;
        }
        const newPrice = Math.round(command.newPrice / 100) * 100;
        if (
          !Number.isFinite(newPrice) ||
          newPrice < MANAGEMENT_GAME_PRICE_MIN ||
          newPrice > MANAGEMENT_GAME_PRICE_MAX
        ) {
          results.push({
            type: 'set-game-price',
            ok: false,
            message: `価格は${MANAGEMENT_GAME_PRICE_MIN.toLocaleString('ja-JP')}〜${MANAGEMENT_GAME_PRICE_MAX.toLocaleString('ja-JP')}円で設定してください。`,
          });
          return;
        }
        const oldPrice = game.price;
        game.price = newPrice;
        game.lastPriceChangeIndex = monthIndex;
        results.push({
          type: 'set-game-price',
          ok: true,
          message:
            oldPrice === newPrice
              ? `「${game.title}」の価格は${formatYen(newPrice)}のまま。`
              : `「${game.title}」の価格を${formatYen(oldPrice)}から${formatYen(newPrice)}へ変更。`,
        });
        return;
      }

      case 'set-console-price': {
        const gameConsole = findConsole(state, command.consoleId);
        if (!gameConsole || gameConsole.ownerId !== playerId || !gameConsole.active) {
          results.push({
            type: 'set-console-price',
            ok: false,
            message: '価格を変更できる自社ハードがない。',
          });
          return;
        }
        if (gameConsole.lastPriceCutIndex === monthIndex) {
          results.push({
            type: 'set-console-price',
            ok: false,
            message: '同じ月に同じハードの価格は二度変更できない。',
          });
          return;
        }
        const newPrice = Math.round(command.newPrice);
        const floor = getPlayerConsolePriceFloor(gameConsole);
        if (
          !Number.isFinite(newPrice) ||
          newPrice < floor ||
          newPrice > MANAGEMENT_CONSOLE_PRICE_MAX
        ) {
          results.push({
            type: 'set-console-price',
            ok: false,
            message: `価格は${floor.toLocaleString('ja-JP')}〜${MANAGEMENT_CONSOLE_PRICE_MAX.toLocaleString('ja-JP')}円で設定してください。`,
          });
          return;
        }
        const oldPrice = gameConsole.price;
        if (newPrice === oldPrice) {
          results.push({
            type: 'set-console-price',
            ok: true,
            message: `「${gameConsole.name}」の価格は${formatYen(newPrice)}のまま。`,
          });
          return;
        }
        gameConsole.price = newPrice;
        gameConsole.lastPriceCutIndex = monthIndex;
        if (newPrice < oldPrice) {
          gameConsole.priceCutCount += 1;
          pushEvent(state, state.events, {
            kind: 'price_cut',
            importance: oldPrice - newPrice >= oldPrice * 0.15 ? 4 : 3,
            headline: `${player.shortName}、「${gameConsole.name}」を${formatYen(newPrice)}に値下げ`,
            deck: `値下げ幅${formatYen(oldPrice - newPrice)}。発売から${Math.max(0, monthIndex - gameConsole.launchIndex)}か月でのテコ入れ。`,
            companyId: player.id,
            consoleId: gameConsole.id,
            contributors: [player.id],
            tone: oldPrice - newPrice >= oldPrice * 0.15 ? 'drama' : 'neutral',
          });
        }
        results.push({
          type: 'set-console-price',
          ok: true,
          message: `「${gameConsole.name}」の価格を${formatYen(oldPrice)}から${formatYen(newPrice)}へ変更。`,
        });
        return;
      }

      case 'set-game-marketing': {
        const game = findGame(state, command.gameId);
        if (!game || game.ownerId !== playerId || !game.active || game.isLegacy) {
          results.push({
            type: 'set-game-marketing',
            ok: false,
            message: '広告費を追加できる自社タイトルがない。',
          });
          return;
        }
        if (game.lastMarketingChangeIndex === monthIndex) {
          results.push({
            type: 'set-game-marketing',
            ok: false,
            message: '同じ月に同じタイトルの広告費は二度変更できない。',
          });
          return;
        }
        const amount = Math.round(command.amount * 10) / 10;
        if (
          !Number.isFinite(amount) ||
          amount <= 0 ||
          amount > MANAGEMENT_GAME_ADVERTISING_MAX
        ) {
          results.push({
            type: 'set-game-marketing',
            ok: false,
            message: `追加広告費は0.1〜${MANAGEMENT_GAME_ADVERTISING_MAX.toFixed(1)}億円で設定してください。`,
          });
          return;
        }
        game.marketingBudget += amount;
        game.lastMarketingChangeIndex = monthIndex;
        player.month.costs.marketing += amount;
        results.push({
          type: 'set-game-marketing',
          ok: true,
          message: `「${game.title}」の広告費を${amount.toFixed(1)}億円追加。`,
        });
        return;
      }

      case 'set-console-marketing': {
        const gameConsole = findConsole(state, command.consoleId);
        if (!gameConsole || gameConsole.ownerId !== playerId || !gameConsole.active) {
          results.push({
            type: 'set-console-marketing',
            ok: false,
            message: '広告費を変更できる自社ハードがない。',
          });
          return;
        }
        if (gameConsole.lastMarketingChangeIndex === monthIndex) {
          results.push({
            type: 'set-console-marketing',
            ok: false,
            message: '同じ月に同じハードの広告費は二度変更できない。',
          });
          return;
        }
        const monthlyBudget = Math.round(command.monthlyBudget * 10) / 10;
        if (
          !Number.isFinite(monthlyBudget) ||
          monthlyBudget < 0 ||
          monthlyBudget > MANAGEMENT_CONSOLE_MARKETING_MAX
        ) {
          results.push({
            type: 'set-console-marketing',
            ok: false,
            message: `月額広告費は0〜${MANAGEMENT_CONSOLE_MARKETING_MAX.toFixed(1)}億円で設定してください。`,
          });
          return;
        }
        gameConsole.marketingMonthly = monthlyBudget;
        gameConsole.marketingMonthsLeft = Math.max(
          gameConsole.marketingMonthsLeft,
          CONSOLE_MARKETING_MONTHS,
        );
        gameConsole.lastMarketingChangeIndex = monthIndex;
        results.push({
          type: 'set-console-marketing',
          ok: true,
          message: `「${gameConsole.name}」の月額広告費を${monthlyBudget.toFixed(1)}億円に設定。`,
        });
        return;
      }

      case 'set-trade-policy': {
        if (player.lastTradePolicyIndex === monthIndex) {
          results.push({
            type: 'set-trade-policy',
            ok: false,
            message: '海外販路と為替の見直しは、同じ月に一度まで。',
          });
          return;
        }
        const foreignMarkets = getForeignMarkets(player.home);
        const changes: Array<{ market: MarketId; mode: TradeMode }> = [];
        let invalidReason = '';
        for (const [marketKey, mode] of Object.entries(command.modes ?? {})) {
          const market = marketKey as MarketId;
          if (!foreignMarkets.includes(market)) {
            invalidReason = '本拠地の販路は変更できない。';
            break;
          }
          if (mode === undefined || mode === 'domestic' || !TRADE_MODE_OPTIONS.includes(mode)) {
            invalidReason = '選択できない海外販路が含まれている。';
            break;
          }
          if (player.tradeModes[market] !== mode) changes.push({ market, mode });
        }
        if (!invalidReason && changes.length > 0) {
          const enterable = new Set(getEnterableWorldMarkets(player));
          for (const change of changes) {
            const currentlyActive = player.distribution[change.market] > 0;
            if (change.mode === 'closed' || currentlyActive) continue;
            if (enterable.has(change.market)) continue;
            const requirement = getWorldRouteRequirement(player, change.market);
            const routeText = requirement.route
              .map((market) => MARKETS[market].name)
              .join('→');
            const requiredName = requirement.requiredMarket
              ? `「${MARKETS[requirement.requiredMarket].name}」`
              : '接続する市場';
            invalidReason = `「${MARKETS[change.market].name}」へ進出するには、先に${requiredName}の販路を開く必要がある（${routeText}）。`;
            break;
          }
        }
        if (invalidReason) {
          results.push({ type: 'set-trade-policy', ok: false, message: invalidReason });
          return;
        }
        const wantsHedge = Boolean(command.hedgeFx);
        if (wantsHedge && player.fxHedgeMonths > 0) {
          results.push({
            type: 'set-trade-policy',
            ok: false,
            message: 'すでに為替ヘッジの契約中。満了後に組み直す。',
          });
          return;
        }
        if (changes.length === 0 && !wantsHedge) {
          results.push({
            type: 'set-trade-policy',
            ok: false,
            message: '販路も為替ヘッジも変更がない。',
          });
          return;
        }
        let setupTotal = 0;
        const changeLabels: string[] = [];
        for (const change of changes) {
          const setup = getTradeSetupCost(change.market, change.mode);
          setupTotal += setup;
          player.month.costs.trade += setup;
          player.month.marketTradeCost[change.market] += setup;
          player.tradeModes[change.market] = change.mode;
          player.distribution[change.market] =
            change.mode === 'closed'
              ? 0
              : Math.max(player.distribution[change.market], 40);
          const marketName = MARKETS[change.market].name;
          const label = {
            export: '直輸出',
            subsidiary: '現地子会社',
            agent: '現地代理店',
            oem: 'OEM供給',
            closed: '販売停止',
            domestic: '国内',
          }[change.mode];
          changeLabels.push(`${marketName}:${label}`);
          pushEvent(state, state.events, {
            kind: 'market',
            importance: change.mode === 'closed' ? 3 : 2,
            headline: `${player.shortName}、${marketName}の販路を「${label}」に変更`,
            deck:
              setup > 0
                ? `開設・切替費用 ${setup.toFixed(1)}億円。海外販売の体制を作り直す。`
                : change.mode === 'closed'
                  ? `${marketName}から販売を引き上げる。`
                  : `${marketName}での販売体制を切り替える。`,
            companyId: player.id,
            contributors: [player.id],
            tone: change.mode === 'closed' ? 'negative' : 'neutral',
          });
        }
        if (wantsHedge) {
          player.fxHedgeMonths = FX_HEDGE_MONTHS;
          player.month.costs.trade += FX_HEDGE_COST;
          pushEvent(state, state.events, {
            kind: 'market',
            importance: 1,
            headline: `${player.shortName}、為替ヘッジを契約`,
            deck: `契約費用 ${FX_HEDGE_COST.toFixed(1)}億円。海外生産コストの変動を${Math.round((1 - 0.25) * 100)}%抑制する。`,
            companyId: player.id,
            contributors: [player.id],
            tone: 'neutral',
          });
        }
        player.lastTradePolicyIndex = monthIndex;
        const hedgeNote = wantsHedge ? ' 為替ヘッジを12か月分契約。' : '';
        results.push({
          type: 'set-trade-policy',
          ok: true,
          message: `海外販路を更新${changeLabels.length > 0 ? `（${changeLabels.join('、')}）` : ''}${setupTotal > 0 ? `。切替費用 ${setupTotal.toFixed(1)}億円` : ''}。${hedgeNote}`.trim(),
        });
        return;
      }

      case 'set-production-plans': {
        if (!Array.isArray(command.plans) || command.plans.length === 0) {
          results.push({
            type: 'set-production-plans',
            ok: false,
            message: '生産計画の変更がない。',
          });
          return;
        }
        const seen = new Set<string>();
        const validated: Array<{ target: 'game' | 'console'; id: string; units: number | null }> = [];
        let failedReason = '';
        for (const plan of command.plans) {
          if (plan.target !== 'game') {
            failedReason = 'ハードの生産は「ハード生産ライン」で管理する。';
            break;
          }
          if (plan.units !== null && (!Number.isFinite(plan.units) || plan.units < 0 || plan.units > 100_000_000)) {
            failedReason = '生産計画の数量が不正。';
            break;
          }
          const key = `${plan.target}:${plan.id}`;
          if (seen.has(key)) {
            failedReason = '同じ製品の生産計画が重複している。';
            break;
          }
          seen.add(key);
          const units = plan.units === null ? null : Math.floor(plan.units);
          const game = findGame(state, plan.id);
          if (!game || game.ownerId !== player.id || !game.active) {
            failedReason = '生産計画を立てられる自社タイトルがない。';
            break;
          }
          if (game.productionPlan === units) continue;
          validated.push({ target: plan.target, id: plan.id, units });
        }
        if (failedReason) {
          results.push({ type: 'set-production-plans', ok: false, message: failedReason });
          return;
        }
        if (validated.length === 0) {
          results.push({
            type: 'set-production-plans',
            ok: false,
            message: '生産計画に変更がない。',
          });
          return;
        }
        for (const plan of validated) {
          const game = findGame(state, plan.id);
          if (game) game.productionPlan = plan.units;
        }
        results.push({
          type: 'set-production-plans',
          ok: true,
          message: `生産計画を更新（${validated.length}品目）。数量指定のある製品は翌月からその数量を生産し、在庫は持ち越す。`,
        });
        return;
      }

      case 'join-console-project': {
        const project = state.consoleProjects.find(
          (candidate) => candidate.id === command.projectId && candidate.status === 'active',
        );
        if (!project) {
          results.push({
            type: 'join-console-project',
            ok: false,
            message: '参加できる新機種が見つからない。',
          });
          return;
        }
        if (project.ownerId === player.id) {
          results.push({
            type: 'join-console-project',
            ok: false,
            message: '自社の新機種には、通常の新作企画から参加する。',
          });
          return;
        }
        if (project.targetLaunchIndex <= monthIndex) {
          results.push({
            type: 'join-console-project',
            ok: false,
            message: '発売済みのハードには通常の新作企画を使う。',
          });
          return;
        }
        if (project.targetLaunchIndex - monthIndex > 18) {
          results.push({
            type: 'join-console-project',
            ok: false,
            message: '参加案内が届くのは発売18か月前から。',
          });
          return;
        }
        if (!GENRE_IDS.includes(command.genre)) {
          results.push({
            type: 'join-console-project',
            ok: false,
            message: '得意ジャンルを選択してください。',
          });
          return;
        }
        const platformOwner = findCompany(state, project.ownerId);
        if (!platformOwner || platformOwner.status !== 'active') {
          results.push({
            type: 'join-console-project',
            ok: false,
            message: '新機種の開発元が活動していない。',
          });
          return;
        }
        const alreadyJoined = state.gameProjects.some(
          (candidate) =>
            candidate.ownerId === player.id &&
            candidate.status === 'active' &&
            candidate.isLaunchTitle &&
            candidate.platformId === project.consoleId,
        );
        if (alreadyJoined) {
          results.push({
            type: 'join-console-project',
            ok: false,
            message: 'この新機種にはすでに参加している。',
          });
          return;
        }
        const lines = player.developmentLines;
        let line: DevelopmentLineState | undefined;
        if (lines) {
          const busy = lineBusyIds(state, player.id);
          line = lines.find((candidate) => !busy.has(candidate.id));
          if (!line) {
            results.push({
              type: 'join-console-project',
              ok: false,
              message: '空いている開発ラインがない。',
            });
            return;
          }
        }
        const releaseIndex = Math.max(monthIndex + 12, project.targetLaunchIndex + 1);
        if (releaseIndex > SIMULATION_MONTHS - 1) {
          results.push({
            type: 'join-console-project',
            ok: false,
            message: '発売が最終月に間に合わない。',
          });
          return;
        }
        const identity = chooseGameIdentity(
          state,
          memory,
          player,
          command.genre,
          monthIndex,
          rng,
          true,
          project.consoleId,
        );
        const totalBudget = clamp(
          7.5 + rng.next() * 4 + (player.softwareStrength / 100) * 2,
          7,
          14,
        );
        const marketingBudget = clamp(1.6 + rng.next() * 1.8, 1.2, 4.2);
        const lineBonus = line ? lineQualityBonus(line, command.genre) : 0;
        const quality = computeGameQuality(
          player,
          command.genre,
          'large',
          project.specs,
          true,
          identity.isSequel,
          rng,
          lineBonus,
          monthIndex,
        );
        addGameProject(state, memory, {
          owner: player,
          title: identity.title,
          genre: command.genre,
          platformId: project.consoleId,
          scale: 'large',
          startIndex: monthIndex,
          totalMonths: releaseIndex - monthIndex,
          releaseIndex,
          quality,
          price: 6_800,
          marketingBudget,
          totalBudget,
          ipId: identity.ipId,
          ipTitle: identity.ipTitle,
          seriesNumber: identity.seriesNumber,
          ipBonus: identity.ipBonus,
          lineId: line?.id,
          isLaunchTitle: true,
          isSequel: identity.isSequel,
          funderId: project.ownerId,
        });
        const joinContract = findActivePlatformContractForIp(
          state,
          player.id,
          identity.ipId,
          monthIndex,
        );
        if (joinContract && joinContract.platformId === project.consoleId) {
          consumePlatformContractInstallment(state, player.id, identity.ipId, monthIndex);
        }
        results.push({
          type: 'join-console-project',
          ok: true,
          message: `新機種「${project.name}」の立ち上げに参加。ローンチタイトル「${identity.title}」を${dateLabel(releaseIndex)}に発売予定。開発費は${platformOwner.shortName}が負担する。`,
        });
        return;
      }

      case 'respond-platform-offer': {
        const offer = (state.platformOffers ?? []).find(
          (candidate) =>
            candidate.id === command.offerId && candidate.softwareCompanyId === player.id,
        );
        if (!offer) {
          results.push({
            type: 'respond-platform-offer',
            ok: false,
            message: 'その契約提案は見つからない。',
          });
          return;
        }
        if (!command.accept) {
          state.platformOffers = (state.platformOffers ?? []).filter(
            (candidate) => candidate.id !== offer.id,
          );
          results.push({
            type: 'respond-platform-offer',
            ok: true,
            message: `「${offer.ipTitle}」の独占契約提案を断った。`,
          });
          return;
        }
        const active = activePlatformOffers(state, monthIndex).find(
          (candidate) => candidate.id === offer.id,
        );
        if (!active) {
          results.push({
            type: 'respond-platform-offer',
            ok: false,
            message: 'その契約提案は期限切れか、他の契約で無効になっている。',
          });
          return;
        }
        const quote = quoteFromPlatformOffer(state, offer);
        if (!quote) {
          results.push({
            type: 'respond-platform-offer',
            ok: false,
            message: '現在の条件ではその契約を受けられない。',
          });
          return;
        }
        const applied = applyPlatformContract(
          state,
          memory,
          quote,
          offer.method,
          monthIndex,
          state.events,
        );
        if (!applied) {
          results.push({
            type: 'respond-platform-offer',
            ok: false,
            message: 'ハードメーカーの資金が足りず、契約が成立しなかった。',
          });
          return;
        }
        state.platformOffers = (state.platformOffers ?? []).filter(
          (candidate) => candidate.ipId !== offer.ipId,
        );
        const detail =
          offer.method === 'funding'
            ? `資金援助 ${offer.funding.toFixed(1)}億円`
            : offer.method === 'royalty'
              ? `ロイヤルティ ${(offer.royaltyDiscount * 100).toFixed(1)}ポイント減免`
              : `株式 ${(offer.equityStake * 100).toFixed(1)}%（${offer.equityInvestment.toFixed(1)}億円）`;
        results.push({
          type: 'respond-platform-offer',
          ok: true,
          message: `「${offer.ipTitle}」の次${offer.installments}作を${platformName(state, offer.platformId)}に独占契約。${detail}。`,
        });
        return;
      }

      case 'sign-platform-contract': {
        const franchise = getFranchiseSummaries(state).find(
          (candidate) => candidate.ipId === command.ipId,
        );
        if (!franchise || !franchise.canSignNextSequel) {
          results.push({
            type: 'sign-platform-contract',
            ok: false,
            message: 'そのIPでは今、次回作の独占契約を結べない。',
          });
          return;
        }
        if (humanIds.has(franchise.ownerId)) {
          results.push({
            type: 'sign-platform-contract',
            ok: false,
            message: '人間が経営するソフト会社とは、COMハードから一方的に契約できない。',
          });
          return;
        }
        const quote = getPlatformDealQuote(
          state,
          player.id,
          command.platformId,
          franchise.ownerId,
          franchise.ipId,
          command.installments,
        );
        if (!quote) {
          results.push({
            type: 'sign-platform-contract',
            ok: false,
            message: 'この機種・IP・条件では独占契約を結べない。',
          });
          return;
        }
        if (command.method === 'royalty' && !quote.royaltyAvailable) {
          results.push({
            type: 'sign-platform-contract',
            ok: false,
            message: 'そのロイヤルティ減免ではソフト会社が応じない。',
          });
          return;
        }
        if (command.method === 'equity' && !quote.equityAvailable) {
          results.push({
            type: 'sign-platform-contract',
            ok: false,
            message: 'その株式取得率では契約できない（上限超過）。',
          });
          return;
        }
        const cost =
          command.method === 'funding'
            ? quote.funding
            : command.method === 'equity'
              ? quote.equityInvestment
              : 0;
        if (player.cash < cost) {
          results.push({
            type: 'sign-platform-contract',
            ok: false,
            message: `契約に必要な資金 ${cost.toFixed(1)}億円が足りない。`,
          });
          return;
        }
        const applied = applyPlatformContract(
          state,
          memory,
          quote,
          command.method,
          monthIndex,
          state.events,
        );
        if (!applied) {
          results.push({
            type: 'sign-platform-contract',
            ok: false,
            message: '独占契約を結べなかった。',
          });
          return;
        }
        const detail =
          command.method === 'funding'
            ? `資金援助 ${quote.funding.toFixed(1)}億円`
            : command.method === 'royalty'
              ? `ロイヤルティ ${(quote.royaltyDiscount * 100).toFixed(1)}ポイント減免`
              : `株式 ${(quote.equityStake * 100).toFixed(1)}%（${quote.equityInvestment.toFixed(1)}億円）`;
        results.push({
          type: 'sign-platform-contract',
          ok: true,
          message: `「${franchise.ipTitle}」の次${quote.installments}作を「${quote.platformName}」に独占契約。${detail}。`,
        });
        return;
      }

      case 'manage-hardware-production-lines': {
        const operations = command.operations ?? [];
        if (!Array.isArray(operations) || operations.length === 0) {
          results.push({
            type: 'manage-hardware-production-lines',
            ok: false,
            message: '生産ラインの変更内容がない。',
          });
          return;
        }
        const working = [...(player.hardwareProductionLines ?? [])].map((line) => ({ ...line }));
        let openingCost = 0;
        let added = 0;
        for (const operation of operations) {
          if (operation.action === 'add') {
            if (!HARDWARE_PRODUCTION_LINE_CAPACITIES.includes(operation.capacity)) {
              results.push({
                type: 'manage-hardware-production-lines',
                ok: false,
                message: '生産ラインの月産能力が不正。',
              });
              return;
            }
            if (
              !canAssignProductionTarget(state, player.id, operation.consoleId)
            ) {
              results.push({
                type: 'manage-hardware-production-lines',
                ok: false,
                message: '生産ラインを割り当てる機種が見つからない。',
              });
              return;
            }
            const number = nextHardwareProductionLineNumber({
              ...player,
              hardwareProductionLines: working,
            });
            const line: HardwareProductionLineState = {
              id: `${player.id}-production-line-${number}`,
              capacity: operation.capacity,
              assignedConsoleId: operation.consoleId,
              paused: operation.paused ?? false,
              builtIndex: monthIndex,
            };
            working.push(line);
            openingCost += getHardwareProductionLineOpenCost(operation.capacity, monthIndex);
            added += 1;
            continue;
          }
          const line = working.find((candidate) => candidate.id === operation.lineId);
          if (!line) {
            results.push({
              type: 'manage-hardware-production-lines',
              ok: false,
              message: '指定した生産ラインが見つからない。',
            });
            return;
          }
          if (operation.action === 'assign') {
            if (!canAssignProductionTarget(state, player.id, operation.consoleId)) {
              results.push({
                type: 'manage-hardware-production-lines',
                ok: false,
                message: '生産ラインを割り当てる機種が見つからない。',
              });
              return;
            }
            line.assignedConsoleId = operation.consoleId;
          } else if (operation.action === 'pause') {
            line.paused = true;
          } else if (operation.action === 'resume') {
            line.paused = false;
          }
        }
        player.hardwareProductionLines = working;
        if (openingCost > 0) player.month.costs.productionLine += openingCost;
        results.push({
          type: 'manage-hardware-production-lines',
          ok: true,
          message:
            added > 0
              ? `生産ラインを${added}本開設（開設費 ${openingCost.toFixed(1)}億円）。割当・休止を更新。`
              : '生産ラインの割当・休止を更新。',
        });
        return;
      }

      case 'manage-development-lines': {
        const operation = command.operation;
        if (operation.action === 'add-hardware') {
          const hardwareLines = player.hardwareDevelopmentLines ?? [];
          if (hardwareLines.length >= MAX_HARDWARE_LINES) {
            results.push({
              type: 'manage-development-lines',
              ok: false,
              message: `ハード開発ラインは最大${MAX_HARDWARE_LINES}本まで。`,
            });
            return;
          }
          const line: HardwareDevelopmentLineState = {
            id: `${player.id}-hardware-line-${hardwareLines.length + 1}`,
            name: 'ハード開発ライン',
          };
          player.hardwareDevelopmentLines = [...hardwareLines, line];
          player.month.costs.organization += HARDWARE_LINE_OPEN_COST;
          results.push({
            type: 'manage-development-lines',
            ok: true,
            message: `「${line.name}」を開設（開設費 ${HARDWARE_LINE_OPEN_COST.toFixed(1)}億円）。ハード開発はこのラインで行う。`,
          });
          return;
        }
        if (operation.action === 'remove-hardware') {
          const hardwareLines = player.hardwareDevelopmentLines ?? [];
          const line = hardwareLines.find((candidate) => candidate.id === operation.lineId);
          if (!line) {
            results.push({
              type: 'manage-development-lines',
              ok: false,
              message: '指定したハード開発ラインが見つからない。',
            });
            return;
          }
          if (hasActiveConsoleProject(state, player.id)) {
            results.push({
              type: 'manage-development-lines',
              ok: false,
              message: 'ハードを開発中は、そのハード開発ラインを閉鎖できない。',
            });
            return;
          }
          player.hardwareDevelopmentLines = hardwareLines.filter(
            (candidate) => candidate.id !== line.id,
          );
          player.month.costs.organization += HARDWARE_LINE_CLOSE_COST;
          results.push({
            type: 'manage-development-lines',
            ok: true,
            message: `「${line.name}」を閉鎖（閉鎖費 ${HARDWARE_LINE_CLOSE_COST.toFixed(1)}億円）。`,
          });
          return;
        }
        const lines = player.developmentLines;
        if (!lines) {
          results.push({
            type: 'manage-development-lines',
            ok: false,
            message: '開発ラインの管理対象になっていない。',
          });
          return;
        }
        if (operation.action === 'add') {
          if (!GENRE_IDS.includes(operation.specialty)) {
            results.push({
              type: 'manage-development-lines',
              ok: false,
              message: '得意ジャンルを選択してください。',
            });
            return;
          }
          if (lines.length >= MAX_DEVELOPMENT_LINES) {
            results.push({
              type: 'manage-development-lines',
              ok: false,
              message: `開発ラインは最大${MAX_DEVELOPMENT_LINES}本まで。`,
            });
            return;
          }
          const number = nextDevelopmentLineNumber(player);
          const line: DevelopmentLineState = {
            id: `${player.id}-line-${number}`,
            name: `第${number}スタジオ`,
            specialty: operation.specialty,
            proficiency: 32,
          };
          lines.push(line);
          player.devSlots = lines.length;
          player.month.costs.organization += DEVELOPMENT_LINE_OPEN_COST;
          results.push({
            type: 'manage-development-lines',
            ok: true,
            message: `「${line.name}」を新設（${GENRES[line.specialty].name}専門、開設費 ${DEVELOPMENT_LINE_OPEN_COST.toFixed(1)}億円）。熟練度は開発実績で上がる。`,
          });
          return;
        }
        if (operation.action === 'remove') {
          const line = lines.find((candidate) => candidate.id === operation.lineId);
          if (!line) {
            results.push({
              type: 'manage-development-lines',
              ok: false,
              message: '指定した開発ラインが見つからない。',
            });
            return;
          }
          if (lines.length <= MIN_DEVELOPMENT_LINES) {
            results.push({
              type: 'manage-development-lines',
              ok: false,
              message: `開発ラインは最低${MIN_DEVELOPMENT_LINES}本は残す必要がある。`,
            });
            return;
          }
          if (lineBusyIds(state, player.id).has(line.id)) {
            results.push({
              type: 'manage-development-lines',
              ok: false,
              message: `「${line.name}」は開発中。完了してから閉鎖する。`,
            });
            return;
          }
          player.developmentLines = lines.filter((candidate) => candidate.id !== line.id);
          player.devSlots = player.developmentLines.length;
          player.month.costs.organization += DEVELOPMENT_LINE_CLOSE_COST;
          results.push({
            type: 'manage-development-lines',
            ok: true,
            message: `「${line.name}」を閉鎖（整理費用 ${DEVELOPMENT_LINE_CLOSE_COST.toFixed(1)}億円）。`,
          });
          return;
        }
        return;
      }

      case 'bank-transaction': {
        const amount = Number(command.amount);
        if (!Number.isFinite(amount) || amount <= 0) {
          results.push({
            type: 'bank-transaction',
            ok: false,
            message: '金額は0より大きい数値で入力してください。',
          });
          return;
        }
        if (command.action === 'borrow') {
          if (player.firmValue < 0) {
            results.push({
              type: 'bank-transaction',
              ok: false,
              message: `企業価値が${player.firmValue.toFixed(1)}億円と負のため、新たに借り入れできない。`,
            });
            return;
          }
          const available = Math.max(0, player.creditLine - player.debt);
          if (amount > available + 0.0001) {
            results.push({
              type: 'bank-transaction',
              ok: false,
              message: `借入余力は${available.toFixed(1)}億円。`,
            });
            return;
          }
          player.debt += amount;
          player.cash += amount;
          results.push({
            type: 'bank-transaction',
            ok: true,
            message: `銀行から${amount.toFixed(1)}億円を借入。借入残高は${player.debt.toFixed(1)}億円（余力 ${Math.max(0, player.creditLine - player.debt).toFixed(1)}億円）。`,
          });
          return;
        }
        if (command.action === 'repay') {
          if (player.debt <= 0) {
            results.push({
              type: 'bank-transaction',
              ok: false,
              message: '返済する借入がない。',
            });
            return;
          }
          if (amount > player.debt + 0.0001) {
            results.push({
              type: 'bank-transaction',
              ok: false,
              message: `借入残高は${player.debt.toFixed(1)}億円。`,
            });
            return;
          }
          if (amount > player.cash + 0.0001) {
            results.push({
              type: 'bank-transaction',
              ok: false,
              message: `手元資金は${player.cash.toFixed(1)}億円。手元資金の範囲で返済する。`,
            });
            return;
          }
          player.debt = Math.max(0, player.debt - amount);
          player.cash = Math.max(0, player.cash - amount);
          results.push({
            type: 'bank-transaction',
            ok: true,
            message: `銀行へ${amount.toFixed(1)}億円を返済。借入残高は${player.debt.toFixed(1)}億円。`,
          });
          return;
        }
        results.push({
          type: 'bank-transaction',
          ok: false,
          message: '銀行取引の種類が不明。',
        });
        return;
      }

      default:
        return;
    }
  });
}

export interface HumanTurn {
  id: string;
  commands: ManagementCommand[];
  results: ManagementCommandResult[];
}

function chargeTradeFixedCosts(state: MonthSnapshot, humanIds: ReadonlySet<string>): void {
  for (const company of state.companies) {
    if (!humanIds.has(company.id) || company.status !== 'active') continue;
    for (const market of getForeignMarkets(company.home)) {
      const fixed = getTradeMonthlyFixed(company.tradeModes[market]);
      if (fixed > 0) {
        company.month.costs.trade += fixed;
        company.month.marketTradeCost[market] += fixed;
      }
    }
  }
}

function decayFxHedges(state: MonthSnapshot, humanIds: ReadonlySet<string>): void {
  for (const company of state.companies) {
    if (!humanIds.has(company.id)) continue;
    if (company.fxHedgeMonths > 0) company.fxHedgeMonths -= 1;
  }
}

function addManagementNarrativeEvents(
  state: MonthSnapshot,
  memory: SimMemory,
  monthIndex: number,
  events: SimEvent[],
  humanIds: ReadonlySet<string>,
): void {
  if (humanIds.size === 0) return;
  const year = yearOf(monthIndex);

  for (const company of state.companies) {
    if (!humanIds.has(company.id) || company.status !== 'active') continue;

    if (
      company.month.revenue.total > 0 &&
      company.month.costs.trade > company.month.revenue.total * 0.18 &&
      !memory.flags[`tradeStress:${company.id}:${year}`]
    ) {
      memory.flags[`tradeStress:${company.id}:${year}`] = true;
      const ratio = Math.round(
        (company.month.costs.trade / Math.max(0.01, company.month.revenue.total)) * 100,
      );
      pushEvent(state, events, {
        kind: 'market',
        importance: 2,
        headline: `${company.shortName}、海外販路のコストが利益を圧迫`,
        deck: `先月の販路費用は売上の${ratio}%。関税、代理店手数料、並行輸入、為替の影響が重なっている。販路の見直しが課題だ。`,
        companyId: company.id,
        contributors: [company.id],
        tone: 'negative',
      });
    }

    let worstStockout:
      | { kind: 'game' | 'console'; title: string; units: number; suffix: '本' | '台' }
      | undefined;
    for (const game of state.games) {
      if (game.ownerId !== company.id || !game.active) continue;
      if (game.month.stockoutUnits > 3_000) {
        if (!worstStockout || game.month.stockoutUnits > worstStockout.units) {
          worstStockout = {
            kind: 'game',
            title: game.title,
            units: game.month.stockoutUnits,
            suffix: '本',
          };
        }
      }
    }
    for (const console of state.consoles) {
      if (console.ownerId !== company.id || !console.active) continue;
      if (console.month.stockoutUnits > 1_000) {
        if (!worstStockout || console.month.stockoutUnits > worstStockout.units) {
          worstStockout = {
            kind: 'console',
            title: console.name,
            units: console.month.stockoutUnits,
            suffix: '台',
          };
        }
      }
    }
    if (worstStockout && !memory.flags[`stockout:${company.id}:${year}`]) {
      memory.flags[`stockout:${company.id}:${year}`] = true;
      pushEvent(state, events, {
        kind: 'market',
        importance: worstStockout.units > 30_000 ? 3 : 2,
        headline: `${company.shortName}、「${worstStockout.title}」が品薄`,
        deck: `供給が追いつかず、${formatUnits(worstStockout.units, worstStockout.suffix)}の販売機会を失った。${worstStockout.kind === 'game' ? 'プレス枚数' : '生産台数'}と在庫の計画を見直したい。`,
        companyId: company.id,
        contributors: [company.id],
        tone: 'negative',
      });
    }

    let worstInventory:
      | { title: string; units: number; value: number; suffix: '本' | '台' }
      | undefined;
    for (const game of state.games) {
      if (game.ownerId !== company.id || !game.active) continue;
      const threshold = Math.max(12_000, game.month.units * 0.7);
      if (game.inventory > 20_000 && game.inventory >= threshold) {
        const value = game.inventory * DISC_COST;
        if (!worstInventory || value > worstInventory.value) {
          worstInventory = { title: game.title, units: game.inventory, value, suffix: '本' };
        }
      }
    }
    for (const console of state.consoles) {
      if (console.ownerId !== company.id || !console.active) continue;
      const threshold = Math.max(2_500, console.month.hardwareUnits * 0.7);
      if (console.inventory > 5_000 && console.inventory >= threshold) {
        const value = console.inventory * console.bom;
        if (!worstInventory || value > worstInventory.value) {
          worstInventory = { title: console.name, units: console.inventory, value, suffix: '台' };
        }
      }
    }
    if (worstInventory && !memory.flags[`inventory:${company.id}:${year}`]) {
      memory.flags[`inventory:${company.id}:${year}`] = true;
      pushEvent(state, events, {
        kind: 'market',
        importance: 2,
        headline: `${company.shortName}、「${worstInventory.title}」の在庫が積み上がる`,
        deck: `売れ残りは${formatUnits(worstInventory.units, worstInventory.suffix)}。在庫は保管と値崩れのコストを生む。生産計画の自動化か抑制を検討したい。`,
        companyId: company.id,
        contributors: [company.id],
        tone: 'negative',
      });
    }
  }

  if (
    (state.market.usedSoftwareUnits > 100_000 || state.market.usedHardwareUnits > 15_000) &&
    !memory.flags[`usedMarket:${year}`]
  ) {
    memory.flags[`usedMarket:${year}`] = true;
    pushEvent(state, events, {
      kind: 'market',
      importance: 2,
      headline: '中古市場が拡大、新作需要を押し下げる',
      deck: `自社製品の中古流通はソフト${formatUnits(state.market.usedSoftwareUnits, '本')}、ハード${formatUnits(state.market.usedHardwareUnits, '台')}。新品との価格差が、新作と新ハードの需要を一部置き換えている。`,
      contributors: [],
      tone: 'neutral',
    });
  }

  const fxIndex = getFxCostIndex(monthIndex);
  const hasFxExposure =
    state.consoles.some(
      (console) => humanIds.has(console.ownerId) && console.sourcing === 'overseas',
    ) ||
    state.consoleProjects.some(
      (project) => humanIds.has(project.ownerId) && project.sourcing === 'overseas',
    );
  if (
    hasFxExposure &&
    (fxIndex >= 1.05 || fxIndex <= 0.95) &&
    !memory.flags[`fx:${year}`]
  ) {
    memory.flags[`fx:${year}`] = true;
    const expensive = fxIndex > 1;
    pushEvent(state, events, {
      kind: 'market',
      importance: expensive ? 3 : 2,
      headline: expensive ? '海外生産コストが上昇、調達の為替リスクが顕在化' : '海外生産コストが低下、為替が追い風に',
      deck: `海外生産のコスト指数は${fxIndex.toFixed(2)}。${expensive ? '海外委託生産の原価が膨らみ、利益率を圧迫している。' : '海外委託生産の原価が下がり、価格競争力が高まる。'}為替ヘッジの有効性が問われる局面だ。`,
      contributors: [],
      tone: expensive ? 'negative' : 'positive',
    });
  }
}

function updateIndustryProfitability(state: MonthSnapshot, memory: SimMemory): void {
  let revenue = 0;
  let profit = 0;
  for (const company of state.companies) {
    if (company.month.revenue.total === 0 && company.month.costs.total === 0) continue;
    revenue += company.month.revenue.total;
    profit += company.month.netProfit;
  }
  memory.industryProfitMargin = revenue > 0 ? profit / revenue : 0;
}

function resolveMonth(
  state: MonthSnapshot,
  memory: SimMemory,
  rng: Rng,
  monthIndex: number,
  snapshots: MonthSnapshot[],
  humanPlayers: HumanTurn[] = [],
): void {
  state.index = monthIndex;
  state.year = yearOf(monthIndex);
  state.month = monthOf(monthIndex);
  resetForMonth(state);
  updateGamingHouseholds(state, monthIndex);

  const humanIds = new Set(humanPlayers.map((player) => player.id));

  if (monthIndex === 0) {
    addOpeningEvent(state, state.events);
  }

  for (const player of humanPlayers) {
    applyPlayerCommands(
      state,
      memory,
      player.id,
      monthIndex,
      player.commands,
      rng,
      player.results,
      humanIds,
    );
  }

  maybeAddNewEntrants(state, memory, monthIndex, rng, state.events);
  maybeExpandAiCompanies(state, monthIndex, rng, state.events, humanIds);
  expirePlatformContracts(state, monthIndex);
  expirePlatformOffers(state, monthIndex);
  maybeStartConsoleProjects(state, memory, monthIndex, rng, state.events, humanIds);
  processAiPlatformContracts(state, memory, monthIndex, state.events, humanIds);
  maybeStartGameProjects(state, memory, monthIndex, rng, state.events, humanIds);
  processRetirements(state, memory, monthIndex, state.events);
  processConsoleAnnouncements(state, monthIndex, state.events, humanIds);
  processAiProductStrategy(state, memory, monthIndex, humanIds);

  chargeOngoingProjectCosts(state, monthIndex, state.events);
  chargeTradeFixedCosts(state, humanIds);

  for (const console of state.consoles) {
    if (!console.active) continue;
    const owner = findCompany(state, console.ownerId);
    if (!owner || owner.status !== 'active') continue;
    if (console.marketingMonthsLeft > 0) {
      owner.month.costs.marketing += console.marketingMonthly;
      console.month.marketingSpend += console.marketingMonthly;
      console.marketingMonthsLeft -= 1;
    }
  }

  launchDueConsoleProjects(state, memory, monthIndex, state.events, humanIds);
  processAiHardwareProduction(state, monthIndex, snapshots, humanIds);
  chargeProductionLineMaintenance(state);
  applyHardwareAttrition(state, monthIndex);
  launchDueGames(state, memory, monthIndex, state.events, rng);
  updateSystemSellerMomentum(state, monthIndex);
  updateLibraryScores(state, monthIndex);
  sellHardware(state, memory, monthIndex, rng, humanIds);
  sellSoftware(state, memory, monthIndex, rng, humanIds);
  decayFxHedges(state, humanIds);
  addHitEvents(state, monthIndex, state.events);
  processCompanyFinance(state, monthIndex, state.events);
  updateIndustryProfitability(state, memory);
  addManagementNarrativeEvents(state, memory, monthIndex, state.events, humanIds);
  addMarketEvents(state, memory, monthIndex, state.events);
  finalizeFirmValues(state, snapshots);

  state.events.sort((a, b) => b.importance - a.importance);
}

export function runSimulation(seed: number): History {
  const rng = new Rng(seed);
  const memory = createMemory();
  const state = makeInitialState(rng, memory);
  const snapshots: MonthSnapshot[] = [];

  for (let monthIndex = 0; monthIndex < SIMULATION_MONTHS; monthIndex += 1) {
    resolveMonth(state, memory, rng, monthIndex, snapshots);
    snapshots.push(buildSnapshot(state, monthIndex));
  }

  return {
    seed,
    months: SIMULATION_MONTHS,
    startYear: START_YEAR,
    startMonth: START_MONTH,
    snapshots,
  };
}

export const MANAGEMENT_DIFFICULTY_MODIFIERS: Record<
  ManagementDifficulty,
  { cash: number; credit: number; sga: number }
> = {
  easy: { cash: 1.25, credit: 1.2, sga: 0.9 },
  normal: { cash: 1, credit: 1, sga: 1 },
  hard: { cash: 0.82, credit: 0.85, sga: 1.1 },
};

export class ManagementSession {
  readonly seed: number;
  /** 最初のプレイヤー企業。シングルプレイでは唯一の操作企業。 */
  readonly playerId: string;
  readonly playerIds: string[];
  readonly difficulty: ManagementDifficulty;
  private readonly rng: Rng;
  private readonly memory: SimMemory;
  private readonly state: MonthSnapshot;
  private readonly snapshots: MonthSnapshot[] = [];

  constructor(
    seed: number,
    playerIds: string | string[],
    difficulty: ManagementDifficulty = 'normal',
  ) {
    this.seed = seed;
    this.playerIds = (Array.isArray(playerIds) ? playerIds : [playerIds]).slice();
    if (this.playerIds.length === 0) throw new Error('At least one player is required.');
    if (new Set(this.playerIds).size !== this.playerIds.length) {
      throw new Error('Player companies must be unique.');
    }
    this.playerId = this.playerIds[0];
    this.difficulty = difficulty;
    this.rng = new Rng(seed);
    this.memory = createMemory();
    this.state = makeInitialState(this.rng, this.memory);
    for (const id of this.playerIds) {
      const company = this.state.companies.find((item) => item.id === id);
      if (!company) {
        throw new Error(`Unknown player company: ${id}`);
      }
      company.developmentLines = createInitialDevelopmentLines(company);
      company.devSlots = company.developmentLines.length;
      company.hardwareDevelopmentLines = createInitialHardwareLines(company);
      assignInitialProjectsToLines(company, this.state);
    }
    this.applyDifficulty();
  }

  private applyDifficulty(): void {
    const modifier = MANAGEMENT_DIFFICULTY_MODIFIERS[this.difficulty];
    if (this.difficulty === 'normal') return;
    for (const id of this.playerIds) {
      const company = this.state.companies.find((item) => item.id === id);
      if (!company) continue;
      company.cash *= modifier.cash;
      company.creditLine *= modifier.credit;
      company.sgaModifier = modifier.sga;
    }
  }

  get resolvedMonths(): number {
    return this.snapshots.length;
  }

  get isComplete(): boolean {
    return this.snapshots.length >= SIMULATION_MONTHS;
  }

  get isPlayerBankrupt(): boolean {
    const player = this.state.companies.find((company) => company.id === this.playerId);
    return player?.status === 'bankrupt';
  }

  private resolveHumanMonth(plansByPlayer: Record<string, ManagementCommand[]>, monthIndex: number) {
    const turns: HumanTurn[] = this.playerIds.map((id) => ({
      id,
      commands: plansByPlayer[id] ?? [],
      results: [],
    }));
    resolveMonth(
      this.state,
      this.memory,
      this.rng,
      monthIndex,
      this.snapshots,
      turns,
    );
    const snapshot = buildSnapshot(this.state, monthIndex);
    this.snapshots.push(snapshot);
    const resultsByPlayer: Record<string, ManagementCommandResult[]> = {};
    for (const turn of turns) resultsByPlayer[turn.id] = turn.results;
    return { snapshot, resultsByPlayer };
  }

  advanceMonth(commands: ManagementCommand[] = []): ManagementAdvanceResult {
    if (this.isComplete) {
      throw new Error('The campaign is already complete.');
    }
    const monthIndex = this.snapshots.length;
    const { snapshot, resultsByPlayer } = this.resolveHumanMonth(
      { [this.playerId]: commands },
      monthIndex,
    );
    return { snapshot, commandResults: resultsByPlayer[this.playerId] ?? [] };
  }

  advanceRoomMonth(
    plansByPlayer: Record<string, ManagementCommand[]> = {},
  ): ManagementRoomAdvanceResult {
    if (this.isComplete) {
      throw new Error('The campaign is already complete.');
    }
    const monthIndex = this.snapshots.length;
    const { snapshot, resultsByPlayer } = this.resolveHumanMonth(plansByPlayer, monthIndex);
    return {
      snapshot,
      commandResults: resultsByPlayer[this.playerId] ?? [],
      resultsByPlayer,
    };
  }

  getHistory(): History {
    return {
      seed: this.seed,
      months: this.snapshots.length,
      startYear: START_YEAR,
      startMonth: START_MONTH,
      snapshots: this.snapshots,
    };
  }
}

export function getConsoleProjectedRelease(project: ConsoleProjectState): string {
  return dateLabel(project.targetLaunchIndex);
}

export function getYearOfMonth(index: number): number {
  return yearOf(index);
}

export function getMonthOfMonth(index: number): number {
  return monthOf(index);
}

export function getGameLabelValues(state: MonthSnapshot, game: GameState): {
  platformName: string;
  ownerName: string;
} {
  return {
    platformName: platformName(state, game.platformId),
    ownerName: findCompany(state, game.ownerId)?.name ?? '不明',
  };
}

export function getConsoleByGame(state: MonthSnapshot, platformId: string): ConsoleState | undefined {
  return findConsole(state, platformId);
}
