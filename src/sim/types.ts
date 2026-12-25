export type MarketId =
  | 'jp'
  | 'na'
  | 'eu'
  | 'east_eu'
  | 'china'
  | 'east_asia'
  | 'india'
  | 'russia'
  | 'middle_east'
  | 'africa'
  | 'south_america';

export type GenreId =
  | 'rpg'
  | 'action'
  | 'sports'
  | 'sim'
  | 'family'
  | 'puzzle'
  | 'shooter'
  | 'adventure';

export type CompanyKind = 'hardware' | 'software';
export type CompanyStatus = 'active' | 'bankrupt';
export type Scale = 'small' | 'medium' | 'large';
export type TradeMode = 'domestic' | 'export' | 'subsidiary' | 'agent' | 'oem' | 'closed';
export type SourcingMode = 'inhouse' | 'domestic' | 'overseas';
export type MarketLaunchMode = 'localized' | 'export' | 'skip';
export type ManagementDifficulty = 'easy' | 'normal' | 'hard';
export type HardwareProductionLineCapacity = 10_000 | 30_000 | 100_000;
export type RoomMode = 'hotseat' | 'relay';

export type CpuId = 'legacy16' | 'licensed32' | 'custom32';
export type VideoId = 'sprite' | 'polygon' | 'hybrid';
export type MediaId = 'cartridge' | 'cd1x' | 'cd2x' | 'cd4x' | 'dvd';
export type RamId = 'low' | 'mid' | 'high';

export type EventKind =
  | 'console_launch'
  | 'console_announcement'
  | 'console_rumor'
  | 'console_development'
  | 'hardware_entry'
  | 'console_retire'
  | 'price_cut'
  | 'game_release'
  | 'port_release'
  | 'hit'
  | 'million'
  | 'sequel'
  | 'market'
  | 'company_entry'
  | 'genre'
  | 'market_entry'
  | 'breakout'
  | 'platform_deal'
  | 'platform_offer'
  | 'bankruptcy';

export type EventTone = 'positive' | 'negative' | 'neutral' | 'drama';
export type EventImportance = 1 | 2 | 3 | 4 | 5;

export interface MarketDef {
  id: MarketId;
  name: string;
  shortName: string;
  nameEn: string;
  baseHardwareBuyers: number;
  softwareAttach: number;
  seasonalityHardware: number[];
  seasonalitySoftware: number[];
  genrePreference: Record<GenreId, number>;
  threeDModifier: number;
  localizationCost: number;
  priceSensitivity: number;
  /** 原産地以外から輸入されるハード/ソフトへの関税（売上に対する実効率）。 */
  tariffHardware: number;
  tariffSoftware: number;
  profile: string;
}

export interface GenreDef {
  id: GenreId;
  name: string;
  shortName: string;
  color: string;
  /** 0 = 2D寄り、1 = 3D寄り。プラットフォーム適性に使う。 */
  threeDAffinity: number;
  /** 1986→2010の年別市場トレンド。 */
  yearlyTrend: number[];
}

export interface EquityHoldingState {
  companyId: string;
  /** 発行済株式に対する保有比率（0〜1）。 */
  percent: number;
  /** 取得に支払った金額（億円）。 */
  invested: number;
}

export type PlatformContractMethod = 'funding' | 'royalty' | 'equity';

/** 人気IPの次回作を自社ハードへ縛る販売契約。 */
export interface PlatformExclusivityContract {
  id: string;
  hardwareCompanyId: string;
  softwareCompanyId: string;
  platformId: string;
  ipId: string;
  ipTitle: string;
  method: PlatformContractMethod;
  startIndex: number;
  endIndex: number;
  /** この契約で自社ハードに出すことが約束された残りのシリーズ本数。 */
  installmentsRemaining: number;
  installmentsTotal: number;
  /** 資金援助の一時金（億円）。 */
  funding: number;
  /** 独占対象IPのロイヤルティ減免率（0〜1）。 */
  royaltyDiscount: number;
  /** 資本提携時の株式取得率（0〜1）。 */
  equityStake: number;
  /** 資本提携時の取得額（億円）。 */
  equityInvestment: number;
}

export interface PlatformContractOffer {
  id: string;
  hardwareCompanyId: string;
  softwareCompanyId: string;
  platformId: string;
  ipId: string;
  ipTitle: string;
  method: PlatformContractMethod;
  installments: number;
  createdAt: number;
  expiresIndex: number;
  funding: number;
  royaltyDiscount: number;
  equityStake: number;
  equityInvestment: number;
}

export interface CompanyMonth {
  revenue: {
    hardware: number;
    software: number;
    royalty: number;
    /** ハードメーカーから受けた販売契約・開発支援の収入。 */
    platformSupport: number;
    total: number;
  };
  costs: {
    cogs: number;
    gameDev: number;
    consoleRnd: number;
    marketing: number;
    sga: number;
    productionLine: number;
    /** ハードメーカーがソフト会社へ支払う販売契約・開発支援費。 */
    platformDeal: number;
    interest: number;
    trade: number;
    inventory: number;
    /** ソフト売上からプラットフォームへ支払うロイヤルティ。 */
    royalty: number;
    /** 海外市場向けの現地化費用（一時費用）。 */
    localization: number;
    /** 開発ラインの増減など、組織投資の一時費用。 */
    organization: number;
    total: number;
  };
  netProfit: number;
  cashChange: number;
  /** 株式取得・売却など損益を通らない資本取引。 */
  capitalFlow: number;
  cashEnd: number;
  softwareUnits: number;
  hardwareUnits: number;
  /** 市場別の売上（プラットフォーム手数料・貿易費用控除前の卸売ベース）。 */
  marketRevenue: Record<MarketId, number>;
  /** 市場別の貿易費用（関税・代理店手数料・OEM分配・並行輸入流出）。 */
  marketTradeCost: Record<MarketId, number>;
}

export interface DevelopmentLineState {
  id: string;
  name: string;
  specialty: GenreId;
  /** 0〜100。開発実績で上昇し、得意ジャンルでは品質補正が大きい。 */
  proficiency: number;
}

export interface HardwareDevelopmentLineState {
  id: string;
  name: string;
}

export interface HardwareProductionLineState {
  id: string;
  capacity: HardwareProductionLineCapacity;
  /** 生産するハード。未設定なら休止中。 */
  assignedConsoleId?: string;
  paused: boolean;
  /** ラインを開設した月。開設時点の設備・量産コスト水準を維持する。 */
  builtIndex?: number;
}

export interface CompanyState {
  id: string;
  name: string;
  shortName: string;
  nameEn: string;
  color: string;
  home: MarketId;
  kind: CompanyKind;
  status: CompanyStatus;
  cash: number;
  debt: number;
  creditLine: number;
  /** 経営難易度による販管費の倍率（未設定は1）。 */
  sgaModifier?: number;
  brand: number;
  tech: number;
  softwareStrength: number;
  marketingPower: number;
  morale: number;
  risk: number;
  hardwareAmbition: number;
  distribution: Record<MarketId, number>;
  tradeModes: Record<MarketId, TradeMode>;
  fxHedgeMonths: number;
  lastTradePolicyIndex?: number;
  genreAffinity: Record<GenreId, number>;
  devSlots: number;
  /** 人間プレイヤー企業が持つ開発ライン。AI企業は devSlots をそのまま使う。 */
  developmentLines?: DevelopmentLineState[];
  /** ハード開発を担当するライン。ハードを作るには1本必要。 */
  hardwareDevelopmentLines?: HardwareDevelopmentLineState[];
  hardwareProductionLines?: HardwareProductionLineState[];
  /** 他社（主にソフト会社）の株式保有。 */
  equityHoldings?: EquityHoldingState[];
  hitCount: number;
  hasMillionSeller: boolean;
  trailingRevenue: number;
  firmValue: number;
  previousFirmValue: number;
  totalRevenue: number;
  totalProfit: number;
  consoleIds: string[];
  flagshipConsoleId?: string;
  lastConsoleStartIndex?: number;
  bankruptIndex?: number;
  profile: string;
  month: CompanyMonth;
}

export interface ConsoleDesign {
  cpu: CpuId;
  video: VideoId;
  media: MediaId;
  ram: RamId;
  backwardCompatible: boolean;
  regionLock: boolean;
}

export interface ConsoleSpecs {
  twoD: number;
  threeD: number;
  audio: number;
  load: number;
  reliability: number;
  devDifficulty: number;
}

export interface ConsoleMonth {
  hardwareUnits: number;
  hardwareRevenue: number;
  hardwareCogs: number;
  softwareUnits: number;
  softwareRevenue: number;
  royaltyRevenue: number;
  marketingSpend: number;
  installedBaseTotal: number;
  production: number;
  inventoryEnd: number;
  productionCost: number;
  inventoryCost: number;
  tradeCost: number;
  usedUnits: number;
  stockoutUnits: number;
}

export interface ConsoleState {
  id: string;
  ownerId: string;
  name: string;
  generation: number;
  design: ConsoleDesign;
  specs: ConsoleSpecs;
  media: MediaId;
  launchIndex: number;
  retiredIndex?: number;
  active: boolean;
  price: number;
  launchPrice: number;
  bom: number;
  royaltyRate: number;
  installedBase: Record<MarketId, number>;
  monthSales: Record<MarketId, number>;
  lifetimeUnits: number;
  legacyLibrary: number;
  color: string;
  launchMarketing: number;
  marketingMonthly: number;
  marketingMonthsLeft: number;
  priceCutCount: number;
  lastPriceCutIndex?: number;
  lastMarketingChangeIndex?: number;
  libraryScore: number;
  /** 直近の大型タイトルがハード販売を押し上げる一時的な体験価値補正。 */
  systemSellerMomentum?: number;
  systemSellerTitle?: string;
  sourcing: SourcingMode;
  inventory: number;
  productionPlan: number | null;
  month: ConsoleMonth;
}

export interface ConsoleProjectState {
  id: string;
  consoleId: string;
  ownerId: string;
  name: string;
  generation: number;
  startIndex: number;
  design: ConsoleDesign;
  specs: ConsoleSpecs;
  targetLaunchIndex: number;
  totalMonths: number;
  totalBudget: number;
  monthlyBudget: number;
  spent: number;
  bom: number;
  price: number;
  royaltyRate: number;
  isEntrant: boolean;
  sourcing: SourcingMode;
  launchMarketing: number;
  marketingMonthly: number;
  marketingMonthsLeft: number;
  flagshipGameIds: string[];
  announced: boolean;
  rumorSent: boolean;
  status: 'active' | 'launched' | 'cancelled';
  color: string;
}

export interface GameMonth {
  units: number;
  salesByMarket: Record<MarketId, number>;
  grossRevenue: number;
  netRevenue: number;
  royalty: number;
  cogs: number;
  marketing: number;
  profit: number;
  production: number;
  inventoryEnd: number;
  productionCost: number;
  inventoryCost: number;
  tradeCost: number;
  usedUnits: number;
  stockoutUnits: number;
}

export type MilestoneKey = 'm300' | 'm500' | 'm1000' | 'm2000';

export interface GameState {
  id: string;
  ownerId: string;
  title: string;
  genre: GenreId;
  platformId: string;
  releaseIndex: number;
  quality: number;
  price: number;
  marketingBudget: number;
  lastPriceChangeIndex?: number;
  lastMarketingChangeIndex?: number;
  scale: Scale;
  ipId: string;
  ipTitle: string;
  seriesNumber: number;
  ipBonus: number;
  /** 開発を担当したライン。外部発注・旧作・看板ソフトは未設定。 */
  lineId?: string;
  markets?: Partial<Record<MarketId, MarketLaunchMode>>;
  /** 初回出荷数。null は自動生産、数値はその本数を発売月に用意したことを示す。 */
  initialPrint?: number | null;
  isLegacy: boolean;
  isLaunchTitle: boolean;
  isSequel: boolean;
  /** 既存タイトルの移植版であること。 */
  isPort?: boolean;
  /** 新規IPが発売時にブレイクした大ヒット作。 */
  isBreakout?: boolean;
  /** 移植元のGameState.id。 */
  portedFromGameId?: string;
  active: boolean;
  lifetimeUnits: number;
  lifetimeSalesByMarket: Record<MarketId, number>;
  lastMonthUnits: number;
  milestones: Partial<Record<MilestoneKey, boolean>>;
  inventory: number;
  productionPlan: number | null;
  month: GameMonth;
}

export interface GameProjectState {
  id: string;
  ownerId: string;
  title: string;
  genre: GenreId;
  platformId: string;
  scale: Scale;
  startIndex: number;
  totalBudget: number;
  monthlyBudget: number;
  spent: number;
  releaseIndex: number;
  totalMonths: number;
  quality: number;
  marketingBudget: number;
  price: number;
  ipId: string;
  ipTitle: string;
  seriesNumber: number;
  ipBonus: number;
  lineId?: string;
  markets?: Partial<Record<MarketId, MarketLaunchMode>>;
  initialPrint?: number | null;
  isLaunchTitle: boolean;
  isSequel: boolean;
  /** 既存タイトルの移植プロジェクトであること。 */
  isPort?: boolean;
  /** 新規IPが発売時にブレイクした大ヒット作。 */
  isBreakout?: boolean;
  /** 移植元のGameState.id。 */
  portedFromGameId?: string;
  funderId?: string;
  status: 'active' | 'released' | 'cancelled';
}

export interface SimEvent {
  id: string;
  monthIndex: number;
  kind: EventKind;
  importance: EventImportance;
  headline: string;
  deck: string;
  body?: string;
  companyId?: string;
  consoleId?: string;
  /** 特定の市場向けのニュース（海外進出など）。省略時は企業の本拠地。 */
  market?: MarketId;
  contributors: string[];
  tone: EventTone;
}

export interface MarketSummary {
  hardwareUnits: number;
  hardwareRevenue: number;
  softwareUnits: number;
  softwareRevenue: number;
  cdHardwareUnits: number;
  cdHardwareShare: number;
  cdSoftwareUnits: number;
  cdSoftwareShare: number;
  dvdHardwareUnits: number;
  dvdHardwareShare: number;
  dvdSoftwareUnits: number;
  dvdSoftwareShare: number;
  installedBaseUnits: number;
  /** その月、2台上限を超えた購入で既存機を捨てた台数。 */
  householdDiscardUnits: Record<MarketId, number>;
  digitalShare: number;
  usedHardwareUnits: number;
  usedSoftwareUnits: number;
}

export interface MonthSnapshot {
  index: number;
  year: number;
  month: number;
  companies: CompanyState[];
  consoles: ConsoleState[];
  consoleProjects: ConsoleProjectState[];
  games: GameState[];
  gameProjects: GameProjectState[];
  events: SimEvent[];
  platformContracts: PlatformExclusivityContract[];
  platformOffers: PlatformContractOffer[];
  market: MarketSummary;
  /** 現在の市場ごとのゲームをする世帯数。 */
  gamingHouseholds: Record<MarketId, number>;
  topGameIds: string[];
  topConsoleIds: string[];
}

export interface History {
  seed: number;
  months: number;
  startYear: number;
  startMonth: number;
  snapshots: MonthSnapshot[];
}

/* ------------------------------------------------------------------ */
/* 経営モード（プレイヤー企業）                                         */
/* ------------------------------------------------------------------ */

export type MarketingLevel = 'low' | 'normal' | 'high';
export type PromotionTier = 'light' | 'standard' | 'heavy';

export interface GamePlan {
  genre: GenreId;
  scale: Scale;
  platformId: string;
  /** 新規IPのタイトル。続編の場合は使われない。 */
  title: string;
  /** 指定すると、そのIPの続編として企画する。 */
  sequelIpId?: string;
  /** 担当する開発ライン。省略時は空いているラインを自動で使う。 */
  lineId?: string;
  /** 海外市場ごとの売り方。未指定は現地化なしの直輸出扱い。 */
  markets?: Partial<Record<MarketId, MarketLaunchMode>>;
  /** 初回プレス数。数値は本数、'auto' は需要に合わせる自動。未指定は自動。 */
  initialPrint?: number | 'auto';
  marketingLevel: MarketingLevel;
  price: number;
}

export interface PortPlan {
  /** 移植元の自社タイトル。発売済みの原作を指定する。 */
  sourceGameId: string;
  /** 移植先の販売中ハード。原作のハードとは異なる必要がある。 */
  platformId: string;
  /** 担当する開発ライン。省略時は空いているラインを自動で使う。 */
  lineId?: string;
  markets?: Partial<Record<MarketId, MarketLaunchMode>>;
  initialPrint?: number | 'auto';
  marketingLevel: MarketingLevel;
}

export interface ConsolePlan {
  name: string;
  design: ConsoleDesign;
  price: number;
  launchMarketing: number;
  royaltyRate: number;
  sourcing?: SourcingMode;
  /** ハード開発ラインのID。UIからの新しい計画では必須。旧セーブの再実行時は未指定を許容する。 */
  hardwareLineId?: string;
}

export type HardwareProductionLineOperation =
  | { action: 'add'; capacity: HardwareProductionLineCapacity; consoleId?: string; paused?: boolean }
  | { action: 'assign'; lineId: string; consoleId?: string }
  | { action: 'pause'; lineId: string }
  | { action: 'resume'; lineId: string };

export type ManagementCommand =
  | ({ type: 'start-game' } & GamePlan)
  | ({ type: 'port-game' } & PortPlan)
  | ({ type: 'start-console' } & ConsolePlan)
  | { type: 'cut-console-price'; consoleId: string; newPrice: number }
  | { type: 'promote-game'; gameId: string; tier: PromotionTier }
  | { type: 'set-game-price'; gameId: string; newPrice: number }
  | { type: 'set-console-price'; consoleId: string; newPrice: number }
  | { type: 'set-game-marketing'; gameId: string; amount: number }
  | { type: 'set-console-marketing'; consoleId: string; monthlyBudget: number }
  | { type: 'manage-hardware-production-lines'; operations: HardwareProductionLineOperation[] }
  | {
      type: 'sign-platform-contract';
      ipId: string;
      platformId: string;
      method: PlatformContractMethod;
      installments: number;
    }
  | { type: 'respond-platform-offer'; offerId: string; accept: boolean }
  | {
      type: 'set-trade-policy';
      modes: Partial<Record<MarketId, TradeMode>>;
      hedgeFx?: boolean;
    }
  | {
      type: 'set-production-plans';
      plans: Array<{
        target: 'game' | 'console';
        id: string;
        units: number | null;
      }>;
    }
  | {
      type: 'manage-development-lines';
      operation:
        | { action: 'add'; specialty: GenreId }
        | { action: 'remove'; lineId: string }
        | { action: 'add-hardware' }
        | { action: 'remove-hardware'; lineId: string };
    }
  | {
      type: 'join-console-project';
      projectId: string;
      genre: GenreId;
    }
  | {
      type: 'bank-transaction';
      action: 'borrow' | 'repay';
      /** 億円単位。借入は借入余力、返済は借入残高と手元資金の範囲で実行する。 */
      amount: number;
    };

export interface ManagementCommandResult {
  type: ManagementCommand['type'];
  ok: boolean;
  message: string;
}

export interface ManagementAdvanceResult {
  snapshot: MonthSnapshot;
  commandResults: ManagementCommandResult[];
}

export interface ManagementRoomAdvanceResult {
  snapshot: MonthSnapshot;
  commandResults: ManagementCommandResult[];
  resultsByPlayer: Record<string, ManagementCommandResult[]>;
}

export interface SequelChoice {
  ipId: string;
  ipTitle: string;
  latestTitle: string;
  latestLifetimeUnits: number;
  latestReleaseIndex: number;
  nextSeriesNumber: number;
  nextTitle: string;
  ipBonus: number;
  genre: GenreId;
}

export interface PlayerGamePreview {
  ok: boolean;
  reason?: string;
  title: string;
  genre: GenreId;
  scale: Scale;
  platformId: string;
  isSequel: boolean;
  ipBonus: number;
  qualityExpectation: number;
  totalBudget: number;
  devMonths: number;
  monthlyDevCost: number;
  marketingBudget: number;
  price: number;
  releaseIndex: number;
  slotsUsed: number;
  slotsTotal: number;
  lineId?: string;
  lineName?: string;
  lineSpecialty?: GenreId;
  lineProficiency?: number;
  lineMatch?: boolean;
  lineBonus?: number;
  localizationCost?: number;
  initialPrintUnits?: number | null;
  initialPrintCost?: number;
}

export interface PlayerPortPreview {
  ok: boolean;
  reason?: string;
  title: string;
  genre: GenreId;
  scale: Scale;
  platformId: string;
  sourceGameId: string;
  sourcePlatformId: string;
  sourceReleaseIndex: number;
  qualityExpectation: number;
  totalBudget: number;
  devMonths: number;
  monthlyDevCost: number;
  marketingBudget: number;
  price: number;
  releaseIndex: number;
  slotsUsed: number;
  slotsTotal: number;
  lineId?: string;
  lineName?: string;
  lineSpecialty?: GenreId;
  lineProficiency?: number;
  lineMatch?: boolean;
  lineBonus?: number;
  localizationCost?: number;
  initialPrintUnits?: number | null;
  initialPrintCost?: number;
}

export interface PlayerConsolePreview {
  ok: boolean;
  reason?: string;
  specs: ConsoleSpecs;
  bom: number;
  totalBudget: number;
  monthlyRnd: number;
  devMonths: number;
  targetLaunchIndex: number;
  isEntrant: boolean;
  flagshipCount: number;
  supportTitleCount: number;
  supportBudgetEstimate: number;
  launchMarketing: number;
  marketingMonthly: number;
  marketingMonths: number;
  netPricePerUnit: number;
  unitMargin: number;
  royaltyRate: number;
  sourcing: SourcingMode;
  fxExposed: boolean;
}
