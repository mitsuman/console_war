import { END_YEAR, START_YEAR } from './time';
import { Rng } from './rng';
import type {
  CompanyKind,
  CpuId,
  ConsoleDesign,
  ConsoleSpecs,
  GenreDef,
  GenreId,
  MarketDef,
  MarketId,
  MediaId,
  RamId,
  VideoId,
} from './types';

function yearlySeries(anchors: Array<[year: number, value: number]>): number[] {
  const first = anchors[0];
  const last = anchors[anchors.length - 1];
  if (!first || !last) return [];
  const series: number[] = [];
  for (let year = START_YEAR; year <= END_YEAR; year += 1) {
    if (year <= first[0]) {
      series.push(first[1]);
      continue;
    }
    if (year >= last[0]) {
      series.push(last[1]);
      continue;
    }
    const upperIndex = anchors.findIndex(([anchorYear]) => anchorYear >= year);
    const upper = anchors[upperIndex];
    const lower = anchors[upperIndex - 1];
    if (!upper || !lower) {
      series.push(last[1]);
      continue;
    }
    const t = (year - lower[0]) / Math.max(1, upper[0] - lower[0]);
    series.push(lower[1] + (upper[1] - lower[1]) * t);
  }
  return series;
}

export const MARKET_IDS: MarketId[] = [
  'jp',
  'na',
  'eu',
  'east_eu',
  'china',
  'east_asia',
  'india',
  'russia',
  'middle_east',
  'africa',
  'south_america',
];

export const MARKET_HUE_OFFSETS: Record<MarketId, number> = {
  jp: 19,
  na: 139,
  eu: 259,
  east_eu: 319,
  china: 79,
  east_asia: 199,
  india: 229,
  russia: 289,
  middle_east: 349,
  africa: 109,
  south_america: 169,
};

export const GENRE_IDS: GenreId[] = [
  'rpg',
  'action',
  'sports',
  'sim',
  'family',
  'puzzle',
  'shooter',
  'adventure',
];

export const MARKETS: Record<MarketId, MarketDef> = {
  jp: {
    id: 'jp',
    name: '日本',
    shortName: '日本',
    nameEn: 'JAPAN',
    baseHardwareBuyers: 160_000,
    softwareAttach: 0.045,
    seasonalityHardware: [1.45, 0.68, 1.08, 0.82, 0.78, 0.74, 0.86, 1.08, 0.74, 0.8, 1.34, 1.65],
    seasonalitySoftware: [1.4, 0.68, 1.08, 0.82, 0.82, 0.74, 0.86, 1.14, 0.8, 0.84, 1.32, 1.63],
    genrePreference: {
      rpg: 1.35,
      action: 1.0,
      sports: 0.82,
      sim: 1.15,
      family: 1.12,
      puzzle: 1.0,
      shooter: 0.85,
      adventure: 1.08,
    },
    threeDModifier: -0.05,
    localizationCost: 1.0,
    priceSensitivity: 1.0,
    tariffHardware: 0.05,
    tariffSoftware: 0.04,
    profile: '世界屈指のソフト消費国。中古市場が分厚く、RPGと育成ものが強い。',
  },
  na: {
    id: 'na',
    name: '北米',
    shortName: '北米',
    nameEn: 'NORTH AMERICA',
    baseHardwareBuyers: 400_000,
    softwareAttach: 0.04,
    seasonalityHardware: [1.4, 0.72, 0.9, 0.84, 0.84, 0.82, 0.88, 0.98, 0.82, 0.96, 1.62, 1.86],
    seasonalitySoftware: [1.4, 0.72, 0.93, 0.84, 0.84, 0.86, 0.9, 0.94, 0.82, 0.98, 1.54, 1.94],
    genrePreference: {
      rpg: 0.82,
      action: 1.35,
      sports: 1.32,
      sim: 0.8,
      family: 1.05,
      puzzle: 0.85,
      shooter: 0.95,
      adventure: 0.88,
    },
    threeDModifier: 0.05,
    localizationCost: 1.1,
    priceSensitivity: 1.1,
    tariffHardware: 0.04,
    tariffSoftware: 0.03,
    profile: '最大の市場。テレビCMと小売の力が強く、アクションとスポーツ、映画IPがよく売れる。',
  },
  eu: {
    id: 'eu',
    name: '西欧州',
    shortName: '西欧州',
    nameEn: 'WESTERN EUROPE',
    baseHardwareBuyers: 270_000,
    softwareAttach: 0.036,
    seasonalityHardware: [1.35, 0.75, 0.9, 0.84, 0.84, 0.82, 0.9, 0.88, 0.82, 0.96, 1.5, 1.74],
    seasonalitySoftware: [1.32, 0.75, 0.93, 0.84, 0.84, 0.86, 0.92, 0.86, 0.82, 0.96, 1.52, 1.82],
    genrePreference: {
      rpg: 0.9,
      action: 1.05,
      sports: 1.4,
      sim: 0.92,
      family: 1.18,
      puzzle: 0.95,
      shooter: 0.8,
      adventure: 0.9,
    },
    threeDModifier: 0.0,
    localizationCost: 1.28,
    priceSensitivity: 1.05,
    tariffHardware: 0.07,
    tariffSoftware: 0.05,
    profile: '言語と流通が分断された市場。サッカーとファミリー向けが強く、代理店網とローカライズが鍵。',
  },
  east_eu: {
    id: 'east_eu',
    name: '東欧州',
    shortName: '東欧州',
    nameEn: 'EASTERN EUROPE',
    baseHardwareBuyers: 70_000,
    softwareAttach: 0.034,
    seasonalityHardware: [1.32, 0.76, 0.9, 0.86, 0.86, 0.84, 0.9, 0.9, 0.84, 0.98, 1.48, 1.68],
    seasonalitySoftware: [1.3, 0.76, 0.92, 0.86, 0.86, 0.86, 0.92, 0.9, 0.84, 0.98, 1.44, 1.7],
    genrePreference: {
      rpg: 1.12,
      action: 1.08,
      sports: 1.15,
      sim: 1.1,
      family: 1.04,
      puzzle: 1.0,
      shooter: 1.02,
      adventure: 0.95,
    },
    threeDModifier: -0.02,
    localizationCost: 1.28,
    priceSensitivity: 1.18,
    tariffHardware: 0.09,
    tariffSoftware: 0.06,
    profile: '西欧州の東に広がる新興市場。RPGとPC文化の影響が強く、価格感度は高い。',
  },
  china: {
    id: 'china',
    name: '中国',
    shortName: '中国',
    nameEn: 'CHINA',
    baseHardwareBuyers: 55_000,
    softwareAttach: 0.032,
    seasonalityHardware: [1.5, 0.66, 0.94, 0.86, 0.82, 0.78, 0.9, 1.02, 0.82, 0.86, 1.3, 1.62],
    seasonalitySoftware: [1.44, 0.68, 0.96, 0.86, 0.84, 0.8, 0.92, 1.0, 0.84, 0.88, 1.3, 1.56],
    genrePreference: {
      rpg: 1.2,
      action: 1.12,
      sports: 0.85,
      sim: 1.0,
      family: 1.02,
      puzzle: 1.05,
      shooter: 0.85,
      adventure: 1.0,
    },
    threeDModifier: -0.08,
    localizationCost: 1.45,
    priceSensitivity: 1.4,
    tariffHardware: 0.16,
    tariffSoftware: 0.11,
    profile: '急成長を始めた巨大市場。RPGとオンライン文化が芽生え、輸入ゲーム機への関心が高い。',
  },
  east_asia: {
    id: 'east_asia',
    name: '東アジア',
    shortName: '東アジア',
    nameEn: 'EAST ASIA',
    baseHardwareBuyers: 60_000,
    softwareAttach: 0.038,
    seasonalityHardware: [1.45, 0.7, 0.95, 0.86, 0.82, 0.78, 0.9, 1.0, 0.82, 0.86, 1.32, 1.62],
    seasonalitySoftware: [1.4, 0.72, 0.96, 0.86, 0.84, 0.8, 0.92, 0.98, 0.84, 0.88, 1.3, 1.58],
    genrePreference: {
      rpg: 1.15,
      action: 1.12,
      sports: 0.95,
      sim: 1.0,
      family: 1.05,
      puzzle: 1.08,
      shooter: 0.95,
      adventure: 1.0,
    },
    threeDModifier: -0.04,
    localizationCost: 1.16,
    priceSensitivity: 1.1,
    tariffHardware: 0.07,
    tariffSoftware: 0.05,
    profile: '日本に近い島嶼・半島の市場。RPGとアクションが強く、街のゲーム店が発達している。',
  },
  india: {
    id: 'india',
    name: 'インド',
    shortName: 'インド',
    nameEn: 'INDIA',
    baseHardwareBuyers: 30_000,
    softwareAttach: 0.03,
    seasonalityHardware: [1.25, 0.8, 0.95, 0.88, 0.86, 0.84, 0.9, 0.92, 0.86, 1.0, 1.4, 1.55],
    seasonalitySoftware: [1.2, 0.82, 0.96, 0.88, 0.88, 0.86, 0.92, 0.94, 0.88, 1.0, 1.36, 1.5],
    genrePreference: {
      rpg: 0.92,
      action: 1.08,
      sports: 1.35,
      sim: 1.0,
      family: 1.12,
      puzzle: 1.05,
      shooter: 0.82,
      adventure: 0.88,
    },
    threeDModifier: -0.09,
    localizationCost: 1.38,
    priceSensitivity: 1.4,
    tariffHardware: 0.14,
    tariffSoftware: 0.1,
    profile: '人口増加と都市化が進む南アジア市場。クリケットなどスポーツ人気が強く、低価格帯が鍵。',
  },
  russia: {
    id: 'russia',
    name: 'ロシア',
    shortName: 'ロシア',
    nameEn: 'RUSSIA',
    baseHardwareBuyers: 45_000,
    softwareAttach: 0.035,
    seasonalityHardware: [1.35, 0.78, 0.9, 0.86, 0.86, 0.84, 0.9, 0.9, 0.84, 0.98, 1.45, 1.68],
    seasonalitySoftware: [1.3, 0.8, 0.92, 0.86, 0.86, 0.86, 0.92, 0.9, 0.86, 0.98, 1.4, 1.64],
    genrePreference: {
      rpg: 0.95,
      action: 1.12,
      sports: 1.12,
      sim: 1.08,
      family: 1.0,
      puzzle: 1.0,
      shooter: 1.05,
      adventure: 0.92,
    },
    threeDModifier: -0.05,
    localizationCost: 1.32,
    priceSensitivity: 1.2,
    tariffHardware: 0.11,
    tariffSoftware: 0.08,
    profile: '東西に広がる巨大な市場。PCゲームの層が厚く、輸入ハードへの需要は都市部に集中する。',
  },
  middle_east: {
    id: 'middle_east',
    name: '中東',
    shortName: '中東',
    nameEn: 'MIDDLE EAST',
    baseHardwareBuyers: 35_000,
    softwareAttach: 0.032,
    seasonalityHardware: [1.3, 0.78, 0.92, 0.88, 0.88, 0.86, 0.92, 0.92, 0.88, 1.0, 1.42, 1.6],
    seasonalitySoftware: [1.26, 0.8, 0.94, 0.88, 0.9, 0.88, 0.94, 0.92, 0.88, 1.0, 1.38, 1.54],
    genrePreference: {
      rpg: 0.9,
      action: 1.05,
      sports: 1.2,
      sim: 1.0,
      family: 1.12,
      puzzle: 1.0,
      shooter: 0.95,
      adventure: 0.9,
    },
    threeDModifier: -0.06,
    localizationCost: 1.4,
    priceSensitivity: 1.25,
    tariffHardware: 0.1,
    tariffSoftware: 0.07,
    profile: '東西の交易路が交わる市場。ファミリー向けとスポーツが強く、輸入品の価格が需要を左右する。',
  },
  africa: {
    id: 'africa',
    name: 'アフリカ',
    shortName: 'アフリカ',
    nameEn: 'AFRICA',
    baseHardwareBuyers: 25_000,
    softwareAttach: 0.03,
    seasonalityHardware: [1.25, 0.8, 0.92, 0.88, 0.88, 0.86, 0.92, 0.92, 0.88, 1.0, 1.38, 1.52],
    seasonalitySoftware: [1.22, 0.82, 0.94, 0.9, 0.9, 0.88, 0.94, 0.94, 0.9, 1.02, 1.34, 1.48],
    genrePreference: {
      rpg: 0.86,
      action: 1.04,
      sports: 1.32,
      sim: 1.02,
      family: 1.14,
      puzzle: 1.02,
      shooter: 0.9,
      adventure: 0.88,
    },
    threeDModifier: -0.08,
    localizationCost: 1.5,
    priceSensitivity: 1.3,
    tariffHardware: 0.12,
    tariffSoftware: 0.09,
    profile: '広大な大陸に都市市場が点在する。スポーツと家族向けが強く、物流と価格が普及の鍵を握る。',
  },
  south_america: {
    id: 'south_america',
    name: '南米',
    shortName: '南米',
    nameEn: 'SOUTH AMERICA',
    baseHardwareBuyers: 60_000,
    softwareAttach: 0.035,
    seasonalityHardware: [1.3, 0.78, 0.9, 0.86, 0.86, 0.84, 0.9, 0.94, 0.88, 1.02, 1.48, 1.7],
    seasonalitySoftware: [1.26, 0.8, 0.92, 0.86, 0.86, 0.86, 0.92, 0.94, 0.88, 1.04, 1.44, 1.7],
    genrePreference: {
      rpg: 0.9,
      action: 1.1,
      sports: 1.4,
      sim: 1.0,
      family: 1.1,
      puzzle: 0.95,
      shooter: 0.92,
      adventure: 0.9,
    },
    threeDModifier: -0.02,
    localizationCost: 1.26,
    priceSensitivity: 1.28,
    tariffHardware: 0.09,
    tariffSoftware: 0.06,
    profile: 'サッカーと音楽、輸入文化が息づく市場。北米からの影響が強く、家庭用機の需要が伸びる。',
  },
};

export const GENRES: Record<GenreId, GenreDef> = {
  rpg: {
    id: 'rpg',
    name: 'RPG',
    shortName: 'RPG',
    color: '#c86b43',
    threeDAffinity: 0.45,
    yearlyTrend: yearlySeries([[1986, 1.08], [1990, 1.0], [1994, 1.1], [1998, 1.2], [2002, 1.05], [2006, 1.08], [2010, 0.95]]),
  },
  action: {
    id: 'action',
    name: 'アクション',
    shortName: 'ACT',
    color: '#c23b2e',
    threeDAffinity: 0.85,
    yearlyTrend: yearlySeries([[1986, 0.95], [1990, 1.0], [1994, 1.05], [1998, 1.1], [2002, 1.18], [2006, 1.22], [2010, 1.18]]),
  },
  sports: {
    id: 'sports',
    name: 'スポーツ',
    shortName: 'SPT',
    color: '#2f7d5b',
    threeDAffinity: 0.8,
    yearlyTrend: yearlySeries([[1986, 1.0], [1990, 1.0], [1994, 1.02], [1998, 1.06], [2002, 1.1], [2006, 1.12], [2010, 1.1]]),
  },
  sim: {
    id: 'sim',
    name: 'シミュレーション',
    shortName: 'SIM',
    color: '#4b6f9a',
    threeDAffinity: 0.65,
    yearlyTrend: yearlySeries([[1986, 0.9], [1990, 0.95], [1994, 1.0], [1998, 1.08], [2002, 1.12], [2006, 1.12], [2010, 1.1]]),
  },
  family: {
    id: 'family',
    name: 'ファミリー',
    shortName: 'FAM',
    color: '#d09a2d',
    threeDAffinity: 0.3,
    yearlyTrend: yearlySeries([[1986, 1.15], [1990, 1.1], [1994, 1.0], [1998, 0.94], [2002, 0.9], [2006, 0.95], [2010, 1.0]]),
  },
  puzzle: {
    id: 'puzzle',
    name: 'パズル',
    shortName: 'PUZ',
    color: '#8a6fb0',
    threeDAffinity: 0.1,
    yearlyTrend: yearlySeries([[1986, 1.0], [1990, 0.95], [1994, 0.9], [1998, 0.92], [2002, 0.95], [2006, 1.0], [2010, 1.05]]),
  },
  shooter: {
    id: 'shooter',
    name: 'シューティング',
    shortName: 'STG',
    color: '#5a7f8f',
    threeDAffinity: 0.4,
    yearlyTrend: yearlySeries([[1986, 1.05], [1990, 1.0], [1994, 0.95], [1998, 0.9], [2002, 0.95], [2006, 1.08], [2010, 1.1]]),
  },
  adventure: {
    id: 'adventure',
    name: 'アドベンチャー',
    shortName: 'ADV',
    color: '#a65b72',
    threeDAffinity: 0.35,
    yearlyTrend: yearlySeries([[1986, 1.1], [1990, 1.1], [1994, 1.05], [1998, 0.95], [2002, 0.88], [2006, 0.8], [2010, 0.78]]),
  },
};

export const HARDWARE_CYCLE_BY_YEAR = yearlySeries([[1986, 0.82], [1988, 0.9], [1990, 1.0], [1993, 1.15], [1995, 1.3], [1998, 1.45], [2000, 1.4], [2004, 1.35], [2007, 1.25], [2010, 1.15]]);

/** 市場ごとのゲームをする世帯数。年々緩やかに増える。 */
export const GAMING_HOUSEHOLDS_BY_MARKET: Record<MarketId, number[]> = {
  jp: yearlySeries([[1986, 10_000_000], [2010, 15_000_000]]),
  na: yearlySeries([[1986, 12_000_000], [2010, 18_000_000]]),
  eu: yearlySeries([[1986, 8_000_000], [2010, 12_000_000]]),
  east_eu: yearlySeries([[1986, 1_800_000], [2010, 2_800_000]]),
  china: yearlySeries([[1986, 2_500_000], [2010, 4_500_000]]),
  east_asia: yearlySeries([[1986, 2_000_000], [2010, 3_300_000]]),
  india: yearlySeries([[1986, 1_200_000], [2010, 3_000_000]]),
  russia: yearlySeries([[1986, 1_400_000], [2010, 2_200_000]]),
  middle_east: yearlySeries([[1986, 900_000], [2010, 1_800_000]]),
  africa: yearlySeries([[1986, 700_000], [2010, 1_800_000]]),
  south_america: yearlySeries([[1986, 1_500_000], [2010, 2_800_000]]),
};

/** 1世帯が保有できるゲーム機の上限。 */
export const GAMING_HOUSEHOLD_CONSOLE_LIMIT = 2;

/** 3Dの重要度。80年代は低く、90年代後半に一気に上がり、2000年代に定着する。 */
export const THREE_D_ADOPTION_BY_YEAR = yearlySeries([[1986, 0], [1989, 0.02], [1992, 0.06], [1994, 0.2], [1996, 0.4], [1998, 0.6], [2001, 0.78], [2004, 0.86], [2008, 0.92], [2010, 0.94]]);

export const MARKETING_POWER_MULTIPLIER = 1;

interface CpuPart {
  label: string;
  cost: number;
  months: number;
  twoD: number;
  threeD: number;
  devDifficulty: number;
  description: string;
}

interface VideoPart {
  label: string;
  cost: number;
  months: number;
  twoD: number;
  threeD: number;
  devDifficulty: number;
  description: string;
}

interface MediaPart {
  label: string;
  cost: number;
  months: number;
  load: number;
  reliabilityPenalty: number;
  devDifficulty: number;
  description: string;
}

interface RamPart {
  label: string;
  cost: number;
  months: number;
  twoD: number;
  threeD: number;
  load: number;
  reliabilityPenalty: number;
  devDifficulty: number;
}

export const CPU_PARTS: Record<CpuId, CpuPart> = {
  legacy16: {
    label: '16bit互換CPU',
    cost: 2200,
    months: 0,
    twoD: 15,
    threeD: 0,
    devDifficulty: 5,
    description: '枯れた命令セット。安いが、3Dには力不足。',
  },
  licensed32: {
    label: '32bit汎用CPU',
    cost: 4300,
    months: 0,
    twoD: 16,
    threeD: 14,
    devDifficulty: 18,
    description: '外部調達。開発は早いが、差別化はしにくい。',
  },
  custom32: {
    label: '自社設計32bit CPU',
    cost: 6800,
    months: 5,
    twoD: 20,
    threeD: 22,
    devDifficulty: 35,
    description: '高性能と引き換えに、開発期間と開発難易度が跳ね上がる。',
  },
};

export const VIDEO_PARTS: Record<VideoId, VideoPart> = {
  sprite: {
    label: '2Dスプライト特化',
    cost: 1900,
    months: 0,
    twoD: 28,
    threeD: 0,
    devDifficulty: 10,
    description: '2Dは強いが、3D時代には取り残される。',
  },
  hybrid: {
    label: '2D/3D両用チップ',
    cost: 3500,
    months: 1,
    twoD: 20,
    threeD: 18,
    devDifficulty: 25,
    description: 'どちらもそこそこ。癖のない選択。',
  },
  polygon: {
    label: '3Dポリゴン特化',
    cost: 4300,
    months: 2,
    twoD: 8,
    threeD: 30,
    devDifficulty: 32,
    description: '3Dの伸びしろは大きいが、2D資産は切り捨てる。',
  },
};

export const MEDIA_PARTS: Record<MediaId, MediaPart> = {
  cartridge: {
    label: 'ROMカートリッジ',
    cost: 1200,
    months: 0,
    load: 93,
    reliabilityPenalty: 0,
    devDifficulty: 0,
    description: 'ロードなし。だが容量と単価でCDに劣る。',
  },
  cd1x: {
    label: 'CD-ROM 1倍速',
    cost: 3400,
    months: 0,
    load: 42,
    reliabilityPenalty: 1,
    devDifficulty: 0,
    description: '安いがロードは遅い。大作には向かない。',
  },
  cd2x: {
    label: 'CD-ROM 2倍速',
    cost: 4300,
    months: 1,
    load: 58,
    reliabilityPenalty: 1,
    devDifficulty: 1,
    description: '90年代半ばの標準。コストと速度のバランス。',
  },
  cd4x: {
    label: 'CD-ROM 4倍速',
    cost: 5500,
    months: 2,
    load: 74,
    reliabilityPenalty: 4,
    devDifficulty: 3,
    description: '快適だが高価。歩留まりと原価が重くのしかかる。',
  },
  dvd: {
    label: 'DVD-ROM',
    cost: 5800,
    months: 3,
    load: 84,
    reliabilityPenalty: 3,
    devDifficulty: 4,
    description: '大容量のDVD-ROM。2000年代の標準だが、生産コストと歩留まりが課題。',
  },
};

/** 機種設計に使えるメディアの解禁年。 */
export const MEDIA_AVAILABLE_FROM: Record<MediaId, number> = {
  cartridge: 1986,
  cd1x: 1988,
  cd2x: 1991,
  cd4x: 1994,
  dvd: 1999,
};

export function isMediaAvailable(media: MediaId, year: number): boolean {
  return year >= MEDIA_AVAILABLE_FROM[media];
}

export function isCdMedia(media: MediaId): boolean {
  return media === 'cd1x' || media === 'cd2x' || media === 'cd4x';
}

export function isDvdMedia(media: MediaId): boolean {
  return media === 'dvd';
}

export const RAM_PARTS: Record<RamId, RamPart> = {
  low: {
    label: '2MB',
    cost: 1600,
    months: 0,
    twoD: 4,
    threeD: 4,
    load: 0,
    reliabilityPenalty: 0,
    devDifficulty: 0,
  },
  mid: {
    label: '4MB',
    cost: 2700,
    months: 1,
    twoD: 8,
    threeD: 10,
    load: 4,
    reliabilityPenalty: 1,
    devDifficulty: 2,
  },
  high: {
    label: '8MB',
    cost: 4300,
    months: 2,
    twoD: 12,
    threeD: 16,
    load: 8,
    reliabilityPenalty: 2,
    devDifficulty: 4,
  },
};

export const CONSOLE_BASE = {
  twoD: 15,
  threeD: 15,
  audio: 30,
  load: 0,
  reliability: 93,
  devDifficulty: 0,
  assemblyCost: 2400,
  backwardCost: 2200,
  backwardMonths: 2,
  rndBase: 58,
  rndBackward: 7,
  minMonths: 24,
};

export function computeConsoleSpecs(design: ConsoleDesign): ConsoleSpecs {
  const cpu = CPU_PARTS[design.cpu];
  const video = VIDEO_PARTS[design.video];
  const media = MEDIA_PARTS[design.media];
  const ram = RAM_PARTS[design.ram];

  const backward = design.backwardCompatible ? 1 : 0;
  const globalTwoD = CONSOLE_BASE.twoD + cpu.twoD + video.twoD + ram.twoD;
  const globalThreeD = CONSOLE_BASE.threeD + cpu.threeD + video.threeD + ram.threeD;

  const audio = CONSOLE_BASE.audio + (design.media !== 'cartridge' ? 22 : 0) + (design.cpu === 'custom32' ? 3 : 0);
  const reliability =
    CONSOLE_BASE.reliability -
    (design.cpu === 'custom32' ? 7 : 0) -
    (design.video === 'polygon' ? 2 : 0) -
    media.reliabilityPenalty -
    ram.reliabilityPenalty -
    backward * 2;
  const devDifficulty =
    CONSOLE_BASE.devDifficulty +
    cpu.devDifficulty +
    video.devDifficulty +
    ram.devDifficulty * 2 +
    media.devDifficulty +
    backward * 6;

  return {
    twoD: clamp(Math.round(globalTwoD), 0, 100),
    threeD: clamp(Math.round(globalThreeD), 0, 100),
    audio: clamp(Math.round(audio), 0, 100),
    load: clamp(Math.round(media.load + ram.load), 0, 100),
    reliability: clamp(Math.round(reliability), 0, 100),
    devDifficulty: clamp(Math.round(devDifficulty), 0, 100),
  };
}

/**
 * 本体の製造原価。国内市場を持つ2〜3社のハードメーカーが自立できるよう、
 * 部品原価の合計にこの係数を掛けて調整する。
 */
export const CONSOLE_BOM_SCALE = 0.75;

export function computeConsoleBom(design: ConsoleDesign): number {
  const raw =
    CONSOLE_BASE.assemblyCost +
    CPU_PARTS[design.cpu].cost +
    VIDEO_PARTS[design.video].cost +
    MEDIA_PARTS[design.media].cost +
    RAM_PARTS[design.ram].cost +
    (design.backwardCompatible ? CONSOLE_BASE.backwardCost : 0);
  return Math.round((raw * CONSOLE_BOM_SCALE) / 100) * 100;
}

export function computeConsoleDevMonths(design: ConsoleDesign): number {
  return (
    CONSOLE_BASE.minMonths +
    CPU_PARTS[design.cpu].months +
    VIDEO_PARTS[design.video].months +
    MEDIA_PARTS[design.media].months +
    RAM_PARTS[design.ram].months +
    (design.backwardCompatible ? CONSOLE_BASE.backwardMonths : 0)
  );
}

export function computeConsoleRndBudget(design: ConsoleDesign): number {
  const cpuExtra = design.cpu === 'custom32' ? 32 : 0;
  const videoExtra = design.video === 'polygon' ? 10 : design.video === 'hybrid' ? 6 : 0;
  const mediaExtra =
    design.media === 'dvd'
      ? 9
      : design.media === 'cd4x'
        ? 7
        : design.media === 'cd2x'
          ? 4
          : design.media === 'cartridge'
            ? -40
            : 0;
  const ramExtra = design.ram === 'high' ? 4 : design.ram === 'mid' ? 2 : 0;
  const raw =
    CONSOLE_BASE.rndBase +
    cpuExtra +
    videoExtra +
    mediaExtra +
    ramExtra +
    (design.backwardCompatible ? CONSOLE_BASE.rndBackward : 0);
  // 市場ごとに分かれたハードメーカーが何世代も開発を続けられるよう調整。
  return Math.round(raw * 0.55);
}

const BASE_COMPANY_SEEDS = [
  {
    id: 'hokushin',
    name: '北辰電機',
    shortName: '北辰',
    nameEn: 'HOKUSHIN',
    color: '#c24a3b',
    home: 'jp' as const,
    kind: 'hardware' as const,
    cash: 540,
    debt: 170,
    brand: 78,
    tech: 72,
    softwareStrength: 44,
    marketingPower: 62,
    morale: 72,
    risk: 47,
    hardwareAmbition: 80,
    distribution: { jp: 95, na: 0, eu: 0 },
    genreAffinity: {
      rpg: 0.9,
      action: 1.15,
      sports: 1.05,
      sim: 1.0,
      family: 1.05,
      puzzle: 0.95,
      shooter: 1.05,
      adventure: 0.95,
    },
    devSlots: 5,
    hasMillionSeller: false,
    hitCount: 1,
    profile: '戦後から続く総合家電の雄。8bit機「ルミナス」で国内市場をリードしてきたが、ソフト開発はやや苦手。',
  },
  {
    id: 'atlantic',
    name: 'アトランティック・エレクトロニクス',
    shortName: 'アトランティック',
    nameEn: 'ATLANTIC',
    color: '#3c6e9b',
    home: 'na' as const,
    kind: 'hardware' as const,
    cash: 600,
    debt: 210,
    brand: 82,
    tech: 78,
    softwareStrength: 50,
    marketingPower: 75,
    morale: 75,
    risk: 55,
    hardwareAmbition: 85,
    distribution: { jp: 0, na: 96, eu: 0 },
    genreAffinity: {
      rpg: 0.85,
      action: 1.2,
      sports: 1.25,
      sim: 0.95,
      family: 1.0,
      puzzle: 0.9,
      shooter: 1.0,
      adventure: 1.0,
    },
    devSlots: 5,
    hasMillionSeller: true,
    hitCount: 1,
    profile: '北大陸の巨人。8bit機「コメット」で北米を掌握し、派手なCMでシェアを拡大してきた。',
  },
  {
    id: 'kowa',
    name: '光和トイ',
    shortName: '光和',
    nameEn: 'KOWA',
    color: '#d79a36',
    home: 'jp' as const,
    kind: 'software' as const,
    playable: true,
    cash: 84,
    debt: 8,
    brand: 55,
    tech: 38,
    softwareStrength: 58,
    marketingPower: 62,
    morale: 78,
    risk: 52,
    hardwareAmbition: 72,
    distribution: { jp: 88, na: 0, eu: 0 },
    genreAffinity: {
      rpg: 0.9,
      action: 0.92,
      sports: 0.95,
      sim: 0.95,
      family: 1.32,
      puzzle: 1.18,
      shooter: 0.85,
      adventure: 0.95,
    },
    devSlots: 4,
    hasMillionSeller: false,
    hitCount: 0,
    profile: '玩具とキャラクターIPが得意な老舗ソフト会社。家庭向けの粘り強い販売網を持つ。',
  },
  {
    id: 'globe',
    name: 'グローブ・インタラクティブ',
    shortName: 'グローブ',
    nameEn: 'GLOBE',
    color: '#3f8068',
    home: 'na' as const,
    kind: 'software' as const,
    playable: true,
    cash: 102,
    debt: 12,
    brand: 64,
    tech: 52,
    softwareStrength: 63,
    marketingPower: 80,
    morale: 76,
    risk: 68,
    hardwareAmbition: 78,
    distribution: { jp: 0, na: 92, eu: 0 },
    genreAffinity: {
      rpg: 0.82,
      action: 1.26,
      sports: 1.3,
      sim: 0.9,
      family: 0.98,
      puzzle: 0.85,
      shooter: 0.95,
      adventure: 0.9,
    },
    devSlots: 4,
    hasMillionSeller: true,
    hitCount: 1,
    profile: 'スポーツとアクションのヒットメーカー。大予算のマーケティングで北米市場を席巻する。',
  },
  {
    id: 'union',
    name: 'ユニオン・アーツ',
    shortName: 'ユニオン',
    nameEn: 'UNION',
    color: '#8064a2',
    home: 'eu' as const,
    kind: 'software' as const,
    playable: true,
    cash: 72,
    debt: 8,
    brand: 52,
    tech: 40,
    softwareStrength: 52,
    marketingPower: 58,
    morale: 72,
    risk: 44,
    hardwareAmbition: 42,
    distribution: { jp: 0, na: 0, eu: 90 },
    genreAffinity: {
      rpg: 0.85,
      action: 1.0,
      sports: 1.4,
      sim: 0.88,
      family: 1.14,
      puzzle: 0.95,
      shooter: 0.82,
      adventure: 0.9,
    },
    devSlots: 4,
    hasMillionSeller: false,
    hitCount: 0,
    profile: '西欧州のスポーツゲーム専門商社。多言語市場と代理店網に強いが、自社開発力は小さい。',
  },
  {
    id: 'stardust',
    name: 'スターダスト',
    shortName: 'スターダスト',
    nameEn: 'STARDUST',
    color: '#bd6585',
    home: 'jp' as const,
    kind: 'software' as const,
    playable: true,
    cash: 43,
    debt: 4,
    brand: 48,
    tech: 55,
    softwareStrength: 68,
    marketingPower: 45,
    morale: 84,
    risk: 60,
    hardwareAmbition: 82,
    distribution: { jp: 72, na: 0, eu: 0 },
    genreAffinity: {
      rpg: 1.38,
      action: 0.85,
      sports: 0.8,
      sim: 1.0,
      family: 0.85,
      puzzle: 0.9,
      shooter: 0.85,
      adventure: 1.24,
    },
    devSlots: 4,
    hasMillionSeller: false,
    hitCount: 0,
    profile: '小さな会社だが、RPGと物語性のあるタイトルに定評がある開発集団。ヒットが出れば一気に伸びる。',
  },
] as const;

export interface CompanySeedData {
  id: string;
  /** プレイヤーが開始会社として選べるか。AI専用の初期企業には未設定。 */
  playable?: boolean;
  name: string;
  shortName: string;
  nameEn: string;
  color: string;
  home: MarketId;
  kind: CompanyKind;
  cash: number;
  debt: number;
  brand: number;
  tech: number;
  softwareStrength: number;
  marketingPower: number;
  morale: number;
  risk: number;
  hardwareAmbition: number;
  distribution: Partial<Record<MarketId, number>>;
  genreAffinity: Record<GenreId, number>;
  devSlots: number;
  hasMillionSeller: boolean;
  hitCount: number;
  profile: string;
}

export interface LegacyConsoleSeed {
  id: string;
  ownerId: string;
  name: string;
  launchIndex: number;
  price: number;
  bom: number;
  installedBase: Partial<Record<MarketId, number>>;
  legacyLibrary: number;
  color: string;
}

/** 1986年時点の既存機は8bit世代。※内部ID lumina16 はセーブ互換のため旧名のまま。 */
const BASE_LEGACY_CONSOLES: LegacyConsoleSeed[] = [
  {
    id: 'lumina16',
    ownerId: 'hokushin',
    name: 'ルミナス',
    launchIndex: -49,
    price: 14_800,
    bom: 9_900,
    installedBase: {
      jp: 2_800_000,
      east_asia: 350_000,
      china: 180_000,
      india: 50_000,
      middle_east: 30_000,
    },
    legacyLibrary: 4.2,
    color: '#e0b35a',
  },
  {
    id: 'comet',
    ownerId: 'atlantic',
    name: 'コメット',
    launchIndex: -37,
    price: 14_800,
    bom: 9_900,
    installedBase: {
      na: 4_200_000,
      south_america: 320_000,
      east_asia: 100_000,
      china: 60_000,
      india: 40_000,
    },
    legacyLibrary: 4.0,
    color: '#6fb0c9',
  },
];

export interface LegacyGameSeed {
  id: string;
  ownerId: string;
  title: string;
  genre: GenreId;
  platformId: string;
  releaseIndex: number;
  quality: number;
  price: number;
  marketingBudget: number;
  lifetimeUnits: number;
  marketMix: Partial<Record<MarketId, number>>;
  isMillionSeller: boolean;
}

const BASE_LEGACY_GAMES: LegacyGameSeed[] = [
  {
    id: 'legacy-toys',
    ownerId: 'kowa',
    title: 'おもちゃの国へようこそ',
    genre: 'family',
    platformId: 'lumina16',
    releaseIndex: -19,
    quality: 78,
    price: 5_800,
    marketingBudget: 1.8,
    lifetimeUnits: 920_000,
    marketMix: { jp: 1, na: 0, eu: 0 },
    isMillionSeller: false,
  },
  {
    id: 'legacy-prism',
    ownerId: 'kowa',
    title: 'プリズム・パズル',
    genre: 'puzzle',
    platformId: 'lumina16',
    releaseIndex: -9,
    quality: 70,
    price: 4_800,
    marketingBudget: 0.9,
    lifetimeUnits: 360_000,
    marketMix: { jp: 1, na: 0, eu: 0 },
    isMillionSeller: false,
  },
  {
    id: 'legacy-grid',
    ownerId: 'globe',
    title: 'グリッド・ヒーローズ',
    genre: 'sports',
    platformId: 'comet',
    releaseIndex: -15,
    quality: 83,
    price: 6_800,
    marketingBudget: 2.8,
    lifetimeUnits: 1_250_000,
    marketMix: { jp: 0, na: 1, eu: 0 },
    isMillionSeller: true,
  },
  {
    id: 'legacy-cyber',
    ownerId: 'globe',
    title: 'サイバー・ラッシュ',
    genre: 'action',
    platformId: 'comet',
    releaseIndex: -6,
    quality: 74,
    price: 5_800,
    marketingBudget: 1.4,
    lifetimeUnits: 520_000,
    marketMix: { jp: 0, na: 1, eu: 0 },
    isMillionSeller: false,
  },
  {
    id: 'legacy-euro',
    ownerId: 'union',
    title: "ユーロ・リーグ",
    genre: 'sports',
    platformId: 'rheinland-vision',
    releaseIndex: -8,
    quality: 79,
    price: 5_800,
    marketingBudget: 1.6,
    lifetimeUnits: 620_000,
    marketMix: { jp: 0, na: 0, eu: 1 },
    isMillionSeller: false,
  },
  {
    id: 'legacy-arcana',
    ownerId: 'stardust',
    title: '蒼穹のアルカナ',
    genre: 'rpg',
    platformId: 'lumina16',
    releaseIndex: -11,
    quality: 86,
    price: 6_800,
    marketingBudget: 1.5,
    lifetimeUnits: 510_000,
    marketMix: { jp: 1, na: 0, eu: 0 },
    isMillionSeller: false,
  },
  {
    id: 'legacy-racing',
    ownerId: 'hokushin',
    title: 'ルミナス・レーシング',
    genre: 'action',
    platformId: 'lumina16',
    releaseIndex: -22,
    quality: 76,
    price: 5_800,
    marketingBudget: 1.9,
    lifetimeUnits: 960_000,
    marketMix: { jp: 1, na: 0, eu: 0 },
    isMillionSeller: false,
  },
  {
    id: 'legacy-cometwars',
    ownerId: 'atlantic',
    title: 'コメット・ウォーズ',
    genre: 'action',
    platformId: 'comet',
    releaseIndex: -17,
    quality: 80,
    price: 5_800,
    marketingBudget: 2.2,
    lifetimeUnits: 1_080_000,
    marketMix: { jp: 0, na: 1, eu: 0 },
    isMillionSeller: true,
  },
];

export interface InitialGameProjectSeed {
  ownerId: string;
  genre: GenreId;
  platformId: string;
  scale: 'small' | 'medium' | 'large';
  startIndex: number;
  releaseIndex: number;
}

/** 1986年1月時点ですでに開発が進んでいるタイトル。開始直後から紙面に動きを作る。 */
export const INITIAL_GAME_PROJECTS: InitialGameProjectSeed[] = [
  { ownerId: 'union', genre: 'sports', platformId: 'rheinland-vision', scale: 'medium', startIndex: -7, releaseIndex: 1 },
  { ownerId: 'kowa', genre: 'family', platformId: 'lumina16', scale: 'medium', startIndex: -6, releaseIndex: 3 },
  { ownerId: 'globe', genre: 'sports', platformId: 'comet', scale: 'medium', startIndex: -5, releaseIndex: 3 },
  { ownerId: 'hokushin', genre: 'action', platformId: 'lumina16', scale: 'medium', startIndex: -5, releaseIndex: 4 },
  { ownerId: 'atlantic', genre: 'sports', platformId: 'comet', scale: 'medium', startIndex: -6, releaseIndex: 4 },
  { ownerId: 'stardust', genre: 'rpg', platformId: 'lumina16', scale: 'medium', startIndex: -4, releaseIndex: 5 },
  { ownerId: 'hikari', genre: 'action', platformId: 'hikari-vision', scale: 'medium', startIndex: -4, releaseIndex: 4 },
  { ownerId: 'nisshin', genre: 'family', platformId: 'nisshin-cast', scale: 'medium', startIndex: -5, releaseIndex: 5 },
  { ownerId: 'northgate', genre: 'sports', platformId: 'northstar', scale: 'medium', startIndex: -3, releaseIndex: 4 },
  { ownerId: 'pacific', genre: 'action', platformId: 'pacific-wave', scale: 'medium', startIndex: -5, releaseIndex: 3 },
  { ownerId: 'rheinland', genre: 'sim', platformId: 'rheinland-vision', scale: 'medium', startIndex: -4, releaseIndex: 4 },
  { ownerId: 'albion', genre: 'puzzle', platformId: 'albion-micro', scale: 'medium', startIndex: -4, releaseIndex: 6 },
];

export interface InitialConsoleProjectSeed {
  ownerId: string;
  name: string;
  targetLaunchIndex: number;
  design: ConsoleDesign;
  priceMultiplier: number;
  royaltyRate: number;
  launchMarketing: number;
  marketingMonthly: number;
  marketingMonths: number;
}

export const INITIAL_CONSOLE_PROJECTS: InitialConsoleProjectSeed[] = [
  {
    ownerId: 'hokushin',
    name: 'ルミナスCD',
    targetLaunchIndex: 24,
    design: {
      cpu: 'licensed32',
      video: 'hybrid',
      media: 'cd2x',
      ram: 'mid',
      backwardCompatible: true,
      regionLock: true,
    },
    priceMultiplier: 1.24,
    royaltyRate: 0.12,
    launchMarketing: 16,
    marketingMonthly: 3,
    marketingMonths: 7,
  },
  {
    ownerId: 'atlantic',
    name: 'コメットCD',
    targetLaunchIndex: 29,
    design: {
      cpu: 'custom32',
      video: 'polygon',
      media: 'cd2x',
      ram: 'high',
      backwardCompatible: false,
      regionLock: true,
    },
    priceMultiplier: 1.36,
    royaltyRate: 0.12,
    launchMarketing: 22,
    marketingMonthly: 3,
    marketingMonths: 7,
  },
];

export const CONSOLE_COLORS = [
  '#e0b35a',
  '#6fb0c9',
  '#d86a5a',
  '#86b97a',
  '#b092d1',
  '#e28fae',
  '#9db4d3',
  '#d1c6a8',
  '#8fc4b6',
  '#cf8f62',
];

export const CONSOLE_NAMES: Record<string, string[]> = {
  hokushin: ['ルミナスCD', 'オーロラ', 'ルミナスX', 'ヘリオス', 'ルミナス・ネクスト'],
  atlantic: ['コメットCD', 'アトランティック32', 'ノヴァ', 'タイタン', 'アトランティックX'],
  kowa: ['プリズム', 'トイボックス', 'ワンダーギア', 'プリズム2'],
  globe: ['グローブキャスト', 'インターセプター', 'グローブマシン', 'グローブX'],
  union: ['ユニオン・ステーション', 'ユーロキャスト', 'コンチネンタル', 'ユニオンCD'],
  stardust: ['スターライト', 'ミーティア', 'スターダストCD', 'ルミナ', 'スターゲイザー'],
  nexus: ['ネクサス・プレイ', 'ネクサス・ネオ', 'ネクサス・ワン'],
  triton: ['トリトン・ビュー', 'トリトン・スフィア', 'トリトン・ネクスト'],
  aurora: ['オーロラ・ステーション', 'オーロラ・ドーム'],
  hikari: ['ヒカリステーション', 'ルクス', 'ネオ・ヒカリ', 'ヒカリ・ネクスト'],
  nisshin: ['ニッシン・ネクスト', 'サウンドスター', 'ニッシン2'],
  northgate: ['ノースゲート32', 'ノーススター2', 'ノースゲートCD'],
  pacific: ['パシフィック2', 'ウェーブHD', 'パシフィックCD'],
  rheinland: ['ラインラント2', 'ラインラントCD', 'ラインラント・ネクスト'],
  albion: ['アルビオン2', 'アルビオンCD', 'アルビオン・ネクスト'],
  orbit: ['オービット・コア', 'オービット・ゼロ'],
};

export const TITLE_PREFIXES: Record<GenreId, string[]> = {
  rpg: [
    '蒼穹の',
    '星屑の',
    '黄昏の',
    '忘却の',
    '水晶の',
    '紅蓮の',
    '深淵の',
    '白夜の',
    '海底の',
    '神話の',
    '砂塵の',
    '黎明の',
    '静寂の',
    '双月の',
    '魔導の',
    '聖域の',
  ],
  action: [
    'サイバー',
    'ブレード',
    'メガロ',
    'ハイパー',
    'ストリート',
    'バトル',
    'クライム',
    'アイアン',
    'ナイト',
    'ストーム',
    'ラッシュ',
    'ギア',
    'ヴァンガード',
    'ゼロ',
    'ダーク',
    'スカイ',
  ],
  sports: [
    'プロ',
    'グランド',
    'ワールド',
    'ウイニング',
    'スタジアム',
    'チャンピオン',
    'リーグ',
    'マスター',
    'スーパー',
    'ロード',
    'キング',
    'オリンピア',
    'ブレイク',
    'シャイニング',
    'ロイヤル',
    'トップ',
  ],
  sim: [
    'シティ',
    '株式会社',
    '王国',
    '夢',
    'キャンパス',
    '鉄道',
    '島',
    '未来',
    'レストラン',
    'ホビー',
    '学園',
    'タウン',
    'パーク',
    'マーケット',
    'フロンティア',
    'ビフォード',
  ],
  family: [
    'おもちゃの',
    'ぷちぷち',
    'ふわふわ',
    'わくわく',
    'のんびり',
    'キラキラ',
    'ちびっこ',
    '森の',
    'お菓子の',
    'しましま',
    'ふしぎな',
    'にこにこ',
    'まんぷく',
    'ぽかぽか',
    'とんとん',
    'ぐるぐる',
  ],
  puzzle: [
    'プリズム',
    'ブロック',
    'パズル',
    'ロジック',
    'ナンバー',
    'マジック',
    'キューブ',
    'スライド',
    'リンク',
    'ミラーズ',
    'カラフル',
    'シェイプ',
    'ワード',
    'タイル',
    'ジグソー',
    'ステップ',
  ],
  shooter: [
    '銀河',
    'サイバー',
    'メテオ',
    'アストロ',
    'ファントム',
    'スカイ',
    'ミサイル',
    'コスモ',
    'スター',
    'ブレイク',
    'エア',
    'ローグ',
    'バトル',
    'ストーム',
    'ゼロ',
    '光速',
  ],
  adventure: [
    '霧の',
    '真夜中の',
    '忘れられた',
    '青い',
    '赤い',
    '最後の',
    '秘密の',
    '静かな',
    '夢の',
    '時計仕掛けの',
    '嵐の',
    '砂の',
    '古書店',
    '路地裏',
    '白い',
    '黒い',
  ],
};

export const TITLE_SUFFIXES: Record<GenreId, string[]> = {
  rpg: [
    'アルカナ',
    'レクイエム',
    'クロニクル',
    'カタコンベ',
    'エクリプス',
    'オデッセイ',
    'フロンティア',
    'サーガ',
    'ラビリンス',
    'プロフェシー',
    'エピソード',
    'グランド',
    'スピリット',
    'ゲート',
    'ブレイド',
    'キングダム',
  ],
  action: [
    'ラッシュ',
    'ストライカー',
    'ブレイカー',
    'ファイター',
    'ラン',
    'ヒーロー',
    'エッジ',
    'フォース',
    'ショック',
    'パトロール',
    'リベリオン',
    'クロス',
    'ドライブ',
    'アタック',
    'スナイパー',
    'ギャンブル',
  ],
  sports: [
    'スタジアム',
    'イレブン',
    'リーグ',
    'スラム',
    'ダンク',
    'ランナー',
    'サーキット',
    'トーナメント',
    'ベースボール',
    'フットボール',
    'ボクシング',
    'テニス',
    'ゴルフ',
    'アスリート',
    'スプリント',
    'カップ',
  ],
  sim: [
    'ビルダー',
    '物語',
    '運営記',
    '経営術',
    'をつくろう',
    'シミュレーション',
    'プロジェクト',
    'ダイアリー',
    'ライフ',
    'プランナー',
    '開発記',
    'マネージャー',
    'アドベンチャー',
    'ファクトリー',
    'ラボ',
    'ドリーム',
  ],
  family: [
    '島',
    '国',
    'アドベンチャー',
    'ファーム',
    'パーク',
    'どうぶつ園',
    'パズル',
    'キッチン',
    'タウン',
    'ショップ',
    'ファンタジー',
    'ワールド',
    'たいけん',
    'ずかん',
    'ものがたり',
    'アイランド',
  ],
  puzzle: [
    'パラダイス',
    'ファクトリー',
    'ラボ',
    'マスター',
    'ドロップ',
    'リンク',
    'クロス',
    'タワー',
    'ボックス',
    'ロジック',
    'フィーバー',
    'コレクション',
    'トレイン',
    'ガーデン',
    'キッチン',
    'タイム',
  ],
  shooter: [
    'の嵐',
    'ストライク',
    'シューター',
    'ファイター',
    'インベーダー',
    'ウイング',
    'ブレイク',
    'アタック',
    'レイド',
    'フリート',
    'キャノン',
    'ソルジャー',
    'ミッション',
    'スウォーム',
    'エース',
    'バルカン',
  ],
  adventure: [
    '館',
    '事件簿',
    'アドベンチャー',
    '伝説',
    '記憶',
    '手紙',
    '迷宮',
    '島',
    '密室',
    '殺人事件',
    'ワールド',
    'ジャーナル',
    'パズル',
    '物語',
    'クロニクル',
    'ミステリー',
  ],
};

export const SERIES_SUFFIXES = ['II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

export const DESIGN_OPTIONS = {
  cpu: ['licensed32', 'custom32'] as CpuId[],
  video: ['sprite', 'hybrid', 'polygon'] as VideoId[],
  ram: ['low', 'mid', 'high'] as RamId[],
  media: ['cd1x', 'cd2x', 'cd4x'] as MediaId[],
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/* ------------------------------------------------------------------ */
/* 1986年の初期産業: 各市場10社のソフト会社と2〜3社のハードメーカー   */
/* ------------------------------------------------------------------ */

/** 新規起業する弱小ソフト会社の社名素材。市場ごとに組み合わせて使う。 */
export const STARTUP_NAME_PREFIXES: Record<MarketId, string[]> = {
  jp: [
    '青空', 'ひまわり', '銀河', 'ひばり', 'さくら', '星屑', 'みなと', '白鳥', 'あかつき',
    'こだま', '月光', 'はやぶさ', 'つばめ', '朝焼け', '風鈴', '若草', '北斗', 'まほろば',
    '未来', '潮騒', '夕凪', '雲雀', '常盤', '七宝', '千早', '若葉', '光', '惑星', '銀鈴',
    '東雲', '水無瀬', '花霞', '鶯', '新緑', '一番星', '小春日', '千鳥', '瑞穂', '真珠',
    '珊瑚', '松風', '椿', '藤波', '海鳴', '蛍', '雪解', '山茶花', '若紫', '飛鳥', '黎明',
  ],
  na: [
    'Bluebird', 'Sunset', 'Silver', 'Maple', 'Rocket', 'Pixel', 'Lucky', 'Golden', 'Iron',
    'Neon', 'Cedar', 'Harbor', 'Prairie', 'Summit', 'Copper', 'Starlight', 'Liberty', 'Pioneer',
    'Nova', 'Redwood', 'Bayside', 'Frontier', 'Canyon', 'Lantern', 'Falcon', 'Comet', 'Tidewater',
    'Meadow', 'Bronze', 'Atlas', 'Crimson', 'Echo', 'Granite', 'Highland', 'Indigo', 'Juniper',
    'Keystone', 'Lotus', 'Mustang', 'Northwind', 'Orchard', 'Pacific', 'Quartz', 'Rainbow',
    'Sierra', 'Timber', 'Upland', 'Voyager', 'Willow', 'Zephyr',
  ],
  eu: [
    'Alpine', 'Rhine', 'Verona', 'Lisbon', 'Nordic', 'Caledon', 'Iberia', 'Bavaria', 'Fjord',
    'Mosaic', 'Lumen', 'Tandem', 'Cobalt', 'Vienna', 'Amber', 'Cosmos', 'Delta', 'Emerald',
    'Aurora', 'Borealis', 'Tuscany', 'Danube', 'Baltic', 'Provence', 'Brabant', 'Celtic', 'Helios',
    'Lombard', 'Sorbonne', 'Balkan', 'Corso', 'Dolomite', 'Estuary', 'Flanders', 'Genoa',
    'Hanse', 'Istria', 'Jura', 'Kronos', 'Latium', 'Mistral', 'Normandy', 'Orpheus', 'Prague',
    'Quasar', 'Riviera', 'Savoie', 'Tyrol', 'Umbria', 'Valencia',
  ],
  east_eu: [
    'Baltic', 'Vistula', 'Carpathian', 'Danube', 'Silesian', 'Moravian', 'Adriatic', 'Slavic',
    'Pannonia', 'Krakow', 'Bohemian', 'Balkan', 'Cossack', 'Warsaw', 'Prague', 'Budapest',
    'Bucharest', 'Sofia', 'Tallinn', 'Zagreb', 'Belgrade', 'Riga', 'Vilnius', 'Oder', 'Tatra',
  ],
  china: [
    'Jade', 'Dragon', 'Yangtze', 'YellowRiver', 'Panda', 'Lotus', 'Silk', 'GreatWall', 'Bamboo',
    'Phoenix', 'Shanghai', 'Beijing', 'Sichuan', 'Canton', 'Ming', 'Qin', 'Terracotta', 'Kunlun',
    'Pearl', 'Tianjin',
  ],
  east_asia: [
    'Orchid', 'HanRiver', 'Seoul', 'Taipei', 'Formosa', 'Korea', 'Hangang', 'Busan', 'Incheon',
    'Mekong', 'Saigon', 'Hanoi', 'Bangkok', 'Malay', 'Penang', 'Java', 'Bali', 'Manila', 'Cebu',
    'Luzon',
  ],
  india: [
    'Ganges', 'Banyan', 'Delhi', 'Mumbai', 'Chennai', 'Bengal', 'Punjab', 'Deccan', 'Himalaya',
    'Lotus', 'Peacock', 'Taj', 'Calcutta', 'Bangalore', 'Goa', 'Kerala', 'Rajasthan', 'Indus',
    'Vedas', 'Monsoon',
  ],
  russia: [
    'Volga', 'Ural', 'Siberia', 'Neva', 'Baikal', 'Don', 'Amur', 'Kazan', 'Moscow', 'Leningrad',
    'Novgorod', 'Sakhalin', 'Kamchatka', 'Caucasus', 'Steppe', 'Aurora', 'Kremlin', 'Taiga', 'Ob',
    'Dnieper',
  ],
  middle_east: [
    'Cedar', 'Levant', 'Oasis', 'Sahara', 'Nile', 'Tigris', 'Euphrates', 'Anatolia', 'Persia',
    'Arabia', 'Sinai', 'Jordan', 'Phoenix', 'Cairo', 'Beirut', 'Damascus', 'Baghdad', 'Mecca',
    'Dubai', 'Tehran',
  ],
  africa: [
    'Savanna', 'Atlas', 'Kilimanjaro', 'Serengeti', 'Zambezi', 'Congo', 'Nile', 'Kalahari',
    'Sahara', 'Sahel', 'Accra', 'Lagos', 'Nairobi', 'Cape', 'Zulu', 'Mandela', 'Baobab', 'Acacia',
    'Mombasa', 'Ethiopia',
  ],
  south_america: [
    'Andes', 'Pampa', 'Rio', 'Amazon', 'Patagonia', 'Carnival', 'Samba', 'Tango', 'Cusco', 'Inca',
    'Maya', 'Aztec', 'Bahia', 'Iguazu', 'Gaucho', 'Llanos', 'Cordillera', 'Sierra', 'Tierra',
    'Maracaibo',
  ],
};

export const STARTUP_NAME_SUFFIXES: Record<MarketId, string[]> = {
  jp: [
    'ソフト', 'ゲームズ', 'スタジオ', 'インタラクティブ', 'デジタル', '工房', '企画',
    'エンターテインメント',
  ],
  na: [
    'Softworks', 'Games', 'Studios', 'Interactive', 'Digital', 'Entertainment', 'Workshop',
    'Pictures',
  ],
  eu: ['Games', 'Soft', 'Studios', 'Interactive', 'Digital', 'Media', 'Works', 'Arts'],
  east_eu: ['Games', 'Soft', 'Studios', 'Interactive', 'Digital', 'Works', 'Arts', 'Media'],
  china: ['Games', 'Soft', 'Studios', 'Interactive', 'Digital', 'Media', 'Works', 'Arts'],
  east_asia: ['Games', 'Soft', 'Studios', 'Interactive', 'Digital', 'Media', 'Works', 'Arts'],
  india: ['Games', 'Soft', 'Studios', 'Interactive', 'Digital', 'Media', 'Works', 'Arts'],
  russia: ['Games', 'Soft', 'Studios', 'Interactive', 'Digital', 'Media', 'Works', 'Arts'],
  middle_east: ['Games', 'Soft', 'Studios', 'Interactive', 'Digital', 'Media', 'Works', 'Arts'],
  africa: ['Games', 'Soft', 'Studios', 'Interactive', 'Digital', 'Media', 'Works', 'Arts'],
  south_america: ['Games', 'Soft', 'Studios', 'Interactive', 'Digital', 'Media', 'Works', 'Arts'],
};

function allGenresAffinity(overrides: Partial<Record<GenreId, number>> = {}): Record<GenreId, number> {
  const base: Record<GenreId, number> = {
    rpg: 1,
    action: 1,
    sports: 1,
    sim: 1,
    family: 1,
    puzzle: 1,
    shooter: 1,
    adventure: 1,
  };
  return { ...base, ...overrides };
}

const EXTRA_HARDWARE_SEEDS: CompanySeedData[] = [
  {
    id: 'hikari',
    name: 'ヒカリ電機',
    shortName: 'ヒカリ',
    nameEn: 'HIKARI',
    color: '#e07c3f',
    home: 'jp',
    kind: 'hardware',
    cash: 330,
    debt: 92,
    brand: 64,
    tech: 64,
    softwareStrength: 40,
    marketingPower: 56,
    morale: 72,
    risk: 60,
    hardwareAmbition: 86,
    distribution: { jp: 84, na: 0, eu: 0 },
    genreAffinity: allGenresAffinity({ action: 1.12, family: 1.08, sports: 0.94 }),
    devSlots: 4,
    hasMillionSeller: false,
    hitCount: 0,
    profile: 'AV機器と音響部品のメーカーが家庭用ゲーム機に本格参入。低価格ハードと自社の販売網を武器にする。',
  },
  {
    id: 'nisshin',
    name: '日新音響',
    shortName: '日新',
    nameEn: 'NISSHIN',
    color: '#8f6f4e',
    home: 'jp',
    kind: 'hardware',
    cash: 235,
    debt: 72,
    brand: 55,
    tech: 58,
    softwareStrength: 34,
    marketingPower: 48,
    morale: 70,
    risk: 50,
    hardwareAmbition: 76,
    distribution: { jp: 76, na: 0, eu: 0 },
    genreAffinity: allGenresAffinity({ family: 1.12, sim: 1.04, rpg: 1.06, shooter: 0.9 }),
    devSlots: 3,
    hasMillionSeller: false,
    hitCount: 0,
    profile: '音響機器と学習玩具から出発した中堅メーカー。堅実な設計と家庭向けタイトルで国内シェアを狙う。',
  },
  {
    id: 'northgate',
    name: 'ノースゲート・エレクトロニクス',
    shortName: 'ノースゲート',
    nameEn: 'NORTHGATE',
    color: '#4b7b8f',
    home: 'na',
    kind: 'hardware',
    cash: 365,
    debt: 118,
    brand: 68,
    tech: 65,
    softwareStrength: 42,
    marketingPower: 64,
    morale: 72,
    risk: 56,
    hardwareAmbition: 84,
    distribution: { jp: 0, na: 86, eu: 0 },
    genreAffinity: allGenresAffinity({ action: 1.18, sports: 1.14, rpg: 0.94, puzzle: 0.96 }),
    devSlots: 4,
    hasMillionSeller: false,
    hitCount: 0,
    profile: '北大陸の通信機器メーカー。通信技術を活かした本体で、アクションとスポーツの市場を切り崩しにかかる。',
  },
  {
    id: 'pacific',
    name: 'パシフィック・マイクロ',
    shortName: 'パシフィック',
    nameEn: 'PACIFIC MICRO',
    color: '#5d9b8a',
    home: 'na',
    kind: 'hardware',
    cash: 255,
    debt: 80,
    brand: 56,
    tech: 61,
    softwareStrength: 38,
    marketingPower: 52,
    morale: 70,
    risk: 58,
    hardwareAmbition: 80,
    distribution: { jp: 0, na: 78, eu: 0 },
    genreAffinity: allGenresAffinity({ action: 1.16, shooter: 1.1, family: 1.04, sports: 0.96 }),
    devSlots: 3,
    hasMillionSeller: false,
    hitCount: 0,
    profile: '西海岸の半導体設計会社がゲーム機に挑む。技術力は高いが、販売網と資金力はまだ限られる。',
  },
  {
    id: 'rheinland',
    name: 'ラインラント・テクニーク',
    shortName: 'ラインラント',
    nameEn: 'RHEINLAND',
    color: '#a37bbf',
    home: 'eu',
    kind: 'hardware',
    cash: 310,
    debt: 96,
    brand: 66,
    tech: 63,
    softwareStrength: 40,
    marketingPower: 55,
    morale: 72,
    risk: 54,
    hardwareAmbition: 83,
    distribution: { jp: 0, na: 0, eu: 84 },
    genreAffinity: allGenresAffinity({ sports: 1.18, sim: 1.12, action: 1.02, rpg: 0.94 }),
    devSlots: 4,
    hasMillionSeller: false,
    hitCount: 0,
    profile: '西欧州の精密機器メーカー。堅牢な本体とスポーツ・シミュレーション向けの設計で域内市場を固める。',
  },
  {
    id: 'albion',
    name: 'アルビオン・コンピューターズ',
    shortName: 'アルビオン',
    nameEn: 'ALBION',
    color: '#a95f70',
    home: 'eu',
    kind: 'hardware',
    cash: 225,
    debt: 72,
    brand: 58,
    tech: 57,
    softwareStrength: 36,
    marketingPower: 48,
    morale: 68,
    risk: 52,
    hardwareAmbition: 78,
    distribution: { jp: 0, na: 0, eu: 78 },
    genreAffinity: allGenresAffinity({ family: 1.14, puzzle: 1.12, adventure: 1.02, shooter: 0.9 }),
    devSlots: 3,
    hasMillionSeller: false,
    hitCount: 0,
    profile: '英国のホビー用コンピューター会社。パズルとファミリー向けの独自文化を持つプラットフォームを狙う。',
  },
];

const EXTRA_LEGACY_CONSOLES: LegacyConsoleSeed[] = [
  {
    id: 'hikari-vision',
    ownerId: 'hikari',
    name: 'ヒカリビジョン',
    launchIndex: -29,
    price: 13_800,
    bom: 9_000,
    installedBase: { jp: 1_650_000, east_asia: 150_000, china: 60_000 },
    legacyLibrary: 3.2,
    color: '#e07c3f',
  },
  {
    id: 'nisshin-cast',
    ownerId: 'nisshin',
    name: 'ニッシン・キャスト',
    launchIndex: -23,
    price: 12_800,
    bom: 8_500,
    installedBase: { jp: 1_150_000, east_asia: 100_000, china: 40_000 },
    legacyLibrary: 2.6,
    color: '#8f6f4e',
  },
  {
    id: 'northstar',
    ownerId: 'northgate',
    name: 'ノーススター',
    launchIndex: -27,
    price: 14_800,
    bom: 9_900,
    installedBase: { na: 2_250_000, south_america: 150_000, east_asia: 80_000 },
    legacyLibrary: 3.3,
    color: '#4b7b8f',
  },
  {
    id: 'pacific-wave',
    ownerId: 'pacific',
    name: 'パシフィック・ウェーブ',
    launchIndex: -21,
    price: 12_800,
    bom: 8_600,
    installedBase: { na: 1_500_000, south_america: 100_000, china: 30_000 },
    legacyLibrary: 2.7,
    color: '#5d9b8a',
  },
  {
    id: 'rheinland-vision',
    ownerId: 'rheinland',
    name: 'ラインラント・ビジョン',
    launchIndex: -26,
    price: 14_800,
    bom: 9_900,
    installedBase: {
      eu: 2_300_000,
      east_eu: 300_000,
      russia: 200_000,
      middle_east: 120_000,
      africa: 100_000,
      india: 50_000,
    },
    legacyLibrary: 3.2,
    color: '#a37bbf',
  },
  {
    id: 'albion-micro',
    ownerId: 'albion',
    name: 'アルビオン・マイクロ',
    launchIndex: -20,
    price: 12_800,
    bom: 8_600,
    installedBase: {
      eu: 1_450_000,
      east_eu: 150_000,
      russia: 80_000,
      middle_east: 60_000,
      africa: 60_000,
      south_america: 30_000,
    },
    legacyLibrary: 2.6,
    color: '#a95f70',
  },
];

/** 初期ハードメーカー（8社）と各市場の基幹タイトルを作るための、固定シードの生成。 */
const rosterRng = new Rng(0x1986c0de);
const usedRosterNames = new Set<string>([
  ...BASE_COMPANY_SEEDS.map((seed) => seed.name),
  ...EXTRA_HARDWARE_SEEDS.map((seed) => seed.name),
]);

function nextRosterName(market: MarketId): string {
  const prefixes = STARTUP_NAME_PREFIXES[market];
  const suffixes = STARTUP_NAME_SUFFIXES[market];
  for (let attempt = 0; attempt < 500; attempt += 1) {
    const prefix = rosterRng.pick(prefixes);
    const suffix = rosterRng.pick(suffixes);
    const name = market === 'jp' ? `${prefix}${suffix}` : `${prefix} ${suffix}`;
    if (!usedRosterNames.has(name)) {
      usedRosterNames.add(name);
      return name;
    }
  }
  let n = 2;
  while (true) {
    const name = `新興スタジオ ${n}`;
    if (!usedRosterNames.has(name)) {
      usedRosterNames.add(name);
      return name;
    }
    n += 1;
  }
}

function generatedAffinity(market: MarketId): Record<GenreId, number> {
  const affinity = allGenresAffinity();
  for (const genre of GENRE_IDS) {
    affinity[genre] = 0.86 + rosterRng.next() * 0.22;
  }
  const preference = MARKETS[market].genrePreference;
  const primary = rosterRng.weighted(
    GENRE_IDS.map((genre) => ({ value: genre, weight: preference[genre] })),
  );
  affinity[primary] = 1.22 + rosterRng.next() * 0.2;
  const secondary = rosterRng.weighted(
    GENRE_IDS.filter((genre) => genre !== primary).map((genre) => ({
      value: genre,
      weight: preference[genre],
    })),
  );
  affinity[secondary] = 1.1 + rosterRng.next() * 0.12;
  return affinity;
}

function generatedSoftwareSeed(market: MarketId, index: number): CompanySeedData {
  const name = nextRosterName(market);
  const affinity = generatedAffinity(market);
  const topGenre = [...GENRE_IDS].sort((a, b) => affinity[b] - affinity[a])[0] ?? 'action';
  const marketName = MARKETS[market].name;
  const hue = (index * 47 + MARKET_HUE_OFFSETS[market]) % 360;
  const cash = 34 + rosterRng.next() * 38;
  const softwareStrength = 44 + rosterRng.next() * 23;
  const homeReach = 58 + rosterRng.next() * 30;
  return {
    id: `studio-${market}-${String(index + 1).padStart(2, '0')}`,
    name,
    shortName: name,
    nameEn: name.toUpperCase(),
    color: `hsl(${hue} 42% 49%)`,
    home: market,
    kind: 'software',
    cash: Math.round(cash * 10) / 10,
    debt: 3 + rosterRng.int(7),
    brand: Math.round((28 + rosterRng.next() * 29) * 10) / 10,
    tech: Math.round((28 + rosterRng.next() * 29) * 10) / 10,
    softwareStrength: Math.round(softwareStrength * 10) / 10,
    marketingPower: Math.round((30 + rosterRng.next() * 32) * 10) / 10,
    morale: Math.round((68 + rosterRng.next() * 20) * 10) / 10,
    risk: Math.round((42 + rosterRng.next() * 30) * 10) / 10,
    hardwareAmbition: Math.round((24 + rosterRng.next() * 52) * 10) / 10,
    distribution: { [market]: homeReach },
    genreAffinity: affinity,
    devSlots: rosterRng.next() < 0.3 ? 4 : 3,
    hasMillionSeller: false,
    hitCount: 0,
    profile: `${marketName}を拠点にする中堅ソフト会社。${GENRES[topGenre].name}を得意とし、少人数の開発体制でヒットを狙う。`,
  };
}

const EXTRA_SOFTWARE_SEEDS: CompanySeedData[] = [
  ...Array.from({ length: 8 }, (_, index) => generatedSoftwareSeed('jp', index)),
  ...Array.from({ length: 9 }, (_, index) => generatedSoftwareSeed('na', index)),
  ...Array.from({ length: 9 }, (_, index) => generatedSoftwareSeed('eu', index)),
  ...Array.from({ length: 3 }, (_, index) => generatedSoftwareSeed('east_eu', index)),
  ...Array.from({ length: 4 }, (_, index) => generatedSoftwareSeed('china', index)),
  ...Array.from({ length: 3 }, (_, index) => generatedSoftwareSeed('east_asia', index)),
  ...Array.from({ length: 2 }, (_, index) => generatedSoftwareSeed('india', index)),
  ...Array.from({ length: 2 }, (_, index) => generatedSoftwareSeed('russia', index)),
  ...Array.from({ length: 1 }, (_, index) => generatedSoftwareSeed('middle_east', index)),
  ...Array.from({ length: 1 }, (_, index) => generatedSoftwareSeed('africa', index)),
  ...Array.from({ length: 3 }, (_, index) => generatedSoftwareSeed('south_america', index)),
];

export const COMPANY_SEEDS: CompanySeedData[] = [
  ...BASE_COMPANY_SEEDS,
  ...EXTRA_HARDWARE_SEEDS,
  ...EXTRA_SOFTWARE_SEEDS,
];

export const LEGACY_CONSOLES: LegacyConsoleSeed[] = [
  ...BASE_LEGACY_CONSOLES,
  ...EXTRA_LEGACY_CONSOLES,
];

const usedLegacyTitles = new Set<string>(BASE_LEGACY_GAMES.map((game) => game.title));

function nextLegacyTitle(genre: GenreId): string {
  const prefixes = TITLE_PREFIXES[genre];
  const suffixes = TITLE_SUFFIXES[genre];
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const title = `${rosterRng.pick(prefixes)}${rosterRng.pick(suffixes)}`;
    if (!usedLegacyTitles.has(title)) {
      usedLegacyTitles.add(title);
      return title;
    }
  }
  const title = `${rosterRng.pick(prefixes)}${rosterRng.pick(suffixes)}・新`;
  let n = 2;
  if (!usedLegacyTitles.has(title)) {
    usedLegacyTitles.add(title);
    return title;
  }
  while (true) {
    const candidate = `${title}${n}`;
    if (!usedLegacyTitles.has(candidate)) {
      usedLegacyTitles.add(candidate);
      return candidate;
    }
    n += 1;
  }
}

function generatedLegacyGameFor(
  owner: CompanySeedData,
  platform: LegacyConsoleSeed,
  index: number,
): LegacyGameSeed {
  const genre = rosterRng.weighted(
    GENRE_IDS.map((genreId) => ({
      value: genreId,
      weight: Math.pow(owner.genreAffinity[genreId], 2.4) * MARKETS[owner.home].genrePreference[genreId],
    })),
  );
  const quality = Math.round(
    Math.min(
      93,
      Math.max(
        45,
        53 +
          owner.softwareStrength * 0.3 +
          (owner.genreAffinity[genre] - 1) * 34 +
          (MARKETS[owner.home].genrePreference[genre] - 1) * 14 +
          rosterRng.normal(0, 5),
      ),
    ),
  );
  const platformBase = platform.installedBase[owner.home] || 1_000_000;
  const platformFactor = Math.min(1.8, Math.max(0.45, platformBase / 3_000_000));
  const baseUnit = owner.kind === 'hardware' ? 210_000 : 110_000;
  const spread = owner.kind === 'hardware' ? 1_150_000 : 820_000;
  const lifetimeUnits = Math.round(
    baseUnit * platformFactor +
      rosterRng.next() * spread * platformFactor * Math.pow(quality / 75, 2),
  );
  const scale: 'small' | 'medium' | 'large' =
    lifetimeUnits >= 800_000 ? 'large' : lifetimeUnits >= 300_000 ? 'medium' : 'small';
  const releaseIndex = Math.min(
    -2,
    platform.launchIndex + 2 + rosterRng.int(Math.max(1, -2 - (platform.launchIndex + 2))),
  );
  const price = scale === 'large' ? 6_800 : scale === 'medium' ? 5_800 : 4_800;
  return {
    id: `legacy-gen-${String(index + 1).padStart(2, '0')}`,
    ownerId: owner.id,
    title: nextLegacyTitle(genre),
    genre,
    platformId: platform.id,
    releaseIndex,
    quality,
    price,
    marketingBudget: Math.round((owner.kind === 'hardware' ? 1.2 + rosterRng.next() * 1.9 : 0.5 + rosterRng.next() * 1.8) * 10) / 10,
    lifetimeUnits,
    marketMix: { jp: owner.home === 'jp' ? 1 : 0, na: owner.home === 'na' ? 1 : 0, eu: owner.home === 'eu' ? 1 : 0 },
    isMillionSeller: lifetimeUnits >= 1_000_000,
  };
}

function generatedLegacyGames(): LegacyGameSeed[] {
  const games: LegacyGameSeed[] = [];
  for (const seed of EXTRA_HARDWARE_SEEDS) {
    const platform = EXTRA_LEGACY_CONSOLES.find((console) => console.ownerId === seed.id);
    if (platform) games.push(generatedLegacyGameFor(seed, platform, games.length));
  }
  for (const seed of EXTRA_SOFTWARE_SEEDS) {
    const homeConsoles = LEGACY_CONSOLES.filter(
      (console) => (console.installedBase[seed.home] ?? 0) > 0,
    );
    const platform = rosterRng.weighted(
      homeConsoles.map((console) => ({
        value: console,
        weight: Math.max(1, console.installedBase[seed.home] ?? 0),
      })),
    );
    games.push(generatedLegacyGameFor(seed, platform, games.length));
  }
  return games;
}

export const LEGACY_GAMES: LegacyGameSeed[] = [
  ...BASE_LEGACY_GAMES,
  ...generatedLegacyGames(),
];
