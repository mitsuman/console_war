import { MARKETS } from './data';
import { START_YEAR } from './time';
import type { MarketId, SourcingMode, TradeMode } from './types';

export interface TradeModeSpec {
  label: string;
  description: string;
  /** 海外市場での需要倍率（地域ロック補正前）。 */
  demand: number;
  setupBase: number;
  setupLocalizationMultiplier: number;
  monthlyFixed: number;
  commission: number;
  tariffMultiplier: number;
  parallelSensitive: boolean;
}

export const TRADE_MODE_SPECS: Record<TradeMode, TradeModeSpec> = {
  domestic: {
    label: '国内',
    description: '本拠地市場。現地の販売網で直接販売する。',
    demand: 1,
    setupBase: 0,
    setupLocalizationMultiplier: 0,
    monthlyFixed: 0,
    commission: 0,
    tariffMultiplier: 0,
    parallelSensitive: false,
  },
  export: {
    label: '直輸出',
    description: '現地法人を持たず、現地輸入・販売会社へ卸す。関税と為替の影響を受けやすい。',
    demand: 1.07,
    setupBase: 0,
    setupLocalizationMultiplier: 0,
    monthlyFixed: 0,
    commission: 0,
    tariffMultiplier: 1,
    parallelSensitive: true,
  },
  subsidiary: {
    label: '現地子会社',
    description: '現地法人を設立。需要を伸ばし、関税を軽減するが、開設費用と毎月の固定費がかかる。',
    demand: 1.33,
    setupBase: 8,
    setupLocalizationMultiplier: 2,
    monthlyFixed: 0.65,
    commission: 0.01,
    tariffMultiplier: 0.35,
    parallelSensitive: true,
  },
  agent: {
    label: '現地代理店',
    description: '現地の代理店に販売を委託。初期費用は軽いが、売上の1割を手数料として支払う。',
    demand: 1.21,
    setupBase: 0,
    setupLocalizationMultiplier: 1.5,
    monthlyFixed: 0.12,
    commission: 0.1,
    tariffMultiplier: 0,
    parallelSensitive: true,
  },
  oem: {
    label: 'OEM供給',
    description: '現地パートナーのブランドで供給。立ち上げは軽く並行輸入リスクも負わないが、取り分は少ない。',
    demand: 1.3,
    setupBase: 0,
    setupLocalizationMultiplier: 0,
    monthlyFixed: 0,
    commission: 0.22,
    tariffMultiplier: 0,
    parallelSensitive: false,
  },
  closed: {
    label: '販売停止',
    description: 'その市場への販売を止める。',
    demand: 0,
    setupBase: 0,
    setupLocalizationMultiplier: 0,
    monthlyFixed: 0,
    commission: 0,
    tariffMultiplier: 0,
    parallelSensitive: false,
  },
};

export const TRADE_MODE_OPTIONS: TradeMode[] = ['export', 'agent', 'subsidiary', 'oem', 'closed'];

export function getForeignMarkets(home: MarketId): MarketId[] {
  return (Object.keys(MARKETS) as MarketId[]).filter((market) => market !== home);
}

export function getTradeSetupCost(market: MarketId, mode: TradeMode): number {
  const spec = TRADE_MODE_SPECS[mode];
  return spec.setupBase + spec.setupLocalizationMultiplier * MARKETS[market].localizationCost;
}

export function getTradeMonthlyFixed(mode: TradeMode): number {
  return TRADE_MODE_SPECS[mode].monthlyFixed;
}

export function getTradeDemandFactor(mode: TradeMode, regionLock: boolean): number {
  const spec = TRADE_MODE_SPECS[mode];
  if (mode === 'closed' || mode === 'domestic') return mode === 'domestic' ? 1 : 0;
  const lockFactor = regionLock ? 0.99 : 1.03;
  return spec.demand * lockFactor;
}

export function getTradeFeeRate(
  mode: TradeMode,
  market: MarketId,
  kind: 'hardware' | 'software',
  regionLock: boolean,
): number {
  if (mode === 'domestic') return 0;
  const spec = TRADE_MODE_SPECS[mode];
  if (mode === 'closed') return 0;
  const tariff = kind === 'hardware' ? MARKETS[market].tariffHardware : MARKETS[market].tariffSoftware;
  let rate = tariff * spec.tariffMultiplier + spec.commission;
  if (spec.parallelSensitive && !regionLock) rate += 0.04;
  return Math.max(0, rate);
}

export interface SourcingSpec {
  label: string;
  description: string;
  bomMultiplier: number;
  reliabilityDelta: number;
  devMonthsDelta: number;
  rndBudgetDelta: number;
  fxExposed: boolean;
}

export const SOURCING_SPECS: Record<SourcingMode, SourcingSpec> = {
  inhouse: {
    label: '自社一貫生産',
    description: '自社工場で設計から組立まで担当。品質は高いが、設備投資と開発期間が増える。',
    bomMultiplier: 0.95,
    reliabilityDelta: 4,
    devMonthsDelta: 1,
    rndBudgetDelta: 6,
    fxExposed: false,
  },
  domestic: {
    label: '国内委託生産',
    description: '国内の協力工場に製造を委託。原価・品質・期間のバランス型。',
    bomMultiplier: 1,
    reliabilityDelta: 0,
    devMonthsDelta: 0,
    rndBudgetDelta: 0,
    fxExposed: false,
  },
  overseas: {
    label: '海外委託生産',
    description: '海外のEMSに生産を委託。原価は下がるが、品質リスクと為替リスクを負う。',
    bomMultiplier: 0.86,
    reliabilityDelta: -6,
    devMonthsDelta: -1,
    rndBudgetDelta: -4,
    fxExposed: true,
  },
};

export const FX_COST_INDEX_BY_YEAR = [1.05, 1.0, 0.95, 0.99, 1.03, 1.0, 0.94, 0.88, 0.92, 1.04, 1.1, 1.05, 0.98, 0.92, 1.0, 1.06, 1.02, 0.9, 0.95, 1.02, 1.1, 1.06, 1.0, 0.9, 0.96];
export const FX_USD_JPY_BY_YEAR = [160, 145, 125, 135, 145, 135, 125, 110, 102, 95, 110, 120, 130, 115, 108, 115, 120, 116, 108, 112, 115, 118, 105, 95, 90];
export const FX_EUR_JPY_BY_YEAR = [170, 165, 155, 160, 175, 170, 160, 145, 138, 135, 145, 155, 160, 150, 138, 130, 128, 135, 140, 142, 145, 155, 150, 135, 118];

export const FX_HEDGE_COST = 1.5;
export const FX_HEDGE_MONTHS = 12;
export const FX_HEDGE_MITIGATION = 0.25;

export function getFxCostIndex(monthIndex: number): number {
  const year = Math.max(0, Math.min(FX_COST_INDEX_BY_YEAR.length - 1, Math.floor(monthIndex / 12)));
  return FX_COST_INDEX_BY_YEAR[year];
}

export function getEffectiveFxCostIndex(monthIndex: number, hedgeMonths: number): number {
  const raw = getFxCostIndex(monthIndex);
  return hedgeMonths > 0 ? 1 + (raw - 1) * FX_HEDGE_MITIGATION : raw;
}

export function getFxRateLabels(monthIndex: number): {
  usdJpy: number;
  eurJpy: number;
  eurLabel: string;
} {
  const year = Math.max(0, Math.min(FX_USD_JPY_BY_YEAR.length - 1, Math.floor(monthIndex / 12)));
  const calendarYear = START_YEAR + year;
  return {
    usdJpy: FX_USD_JPY_BY_YEAR[year],
    eurJpy: FX_EUR_JPY_BY_YEAR[year],
    eurLabel: calendarYear < 1999 ? 'ECU/JPY' : 'EUR/JPY',
  };
}
