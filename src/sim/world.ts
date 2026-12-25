import { MARKET_IDS } from './data';
import type { MarketId } from './types';

/**
 * 世界市場の隣接ネットワーク。
 * 日本から西欧州へは北米を経由する経路しかない（東欧州・ロシアは西欧州側の支線）。
 */
export const MARKET_CONNECTIONS: Record<MarketId, MarketId[]> = {
  jp: ['na', 'east_asia'],
  na: ['jp', 'eu', 'south_america'],
  eu: ['na', 'east_eu'],
  east_eu: ['eu', 'russia'],
  china: ['east_asia', 'india'],
  east_asia: ['jp', 'china'],
  india: ['china', 'middle_east', 'africa'],
  russia: ['east_eu'],
  middle_east: ['india', 'africa'],
  africa: ['india', 'middle_east', 'south_america'],
  south_america: ['africa', 'na'],
};

/** 地図背景用の簡略化した大陸シルエット（1000x520）。 */
export const WORLD_LAND_PATHS: string[] = [
  'M70 150 C92 105 158 72 232 82 C282 90 300 120 280 155 C262 185 232 186 207 221 C187 251 176 300 145 316 C120 281 126 236 96 211 C76 191 60 170 70 150 Z',
  'M235 305 C270 286 315 300 330 341 C341 386 311 436 296 466 C281 491 265 501 250 471 C230 431 215 386 220 346 C225 331 225 316 235 305 Z',
  'M455 150 C470 115 515 95 560 100 C590 105 595 130 575 150 C555 170 520 178 490 175 C470 180 450 165 455 150 Z',
  'M480 205 C520 190 575 195 615 225 C635 250 625 285 600 320 C580 360 570 400 545 445 C525 470 510 440 500 400 C480 350 460 300 460 255 C460 235 470 220 480 205 Z',
  'M600 120 C650 85 725 65 800 70 C880 75 930 95 955 135 C960 165 935 185 905 200 C870 225 840 240 810 265 C780 295 740 300 705 285 C670 270 640 250 620 230 C600 210 590 195 585 175 C580 155 590 135 600 120 Z',
  'M800 380 C830 355 875 350 905 370 C935 390 940 420 925 450 C900 475 860 480 825 460 C795 445 785 410 800 380 Z',
  'M895 195 C915 180 935 175 945 185 C950 200 945 220 930 235 C915 230 905 215 895 205 Z',
];

export const WORLD_MARKET_EDGES: Array<[MarketId, MarketId]> = Object.values(
  MARKET_CONNECTIONS,
).length > 0
  ? (() => {
      const edges: Array<[MarketId, MarketId]> = [];
      for (const market of MARKET_IDS) {
        for (const neighbor of MARKET_CONNECTIONS[market]) {
          if (MARKET_IDS.indexOf(market) < MARKET_IDS.indexOf(neighbor)) {
            edges.push([market, neighbor]);
          }
        }
      }
      return edges;
    })()
  : [];

export const WORLD_MAP_WIDTH = 1000;
export const WORLD_MAP_HEIGHT = 520;

/** 世界地図・ネットワーク図で使うノード位置（1000x520）。 */
export const WORLD_MARKET_POSITIONS: Record<MarketId, { x: number; y: number }> = {
  jp: { x: 922, y: 176 },
  na: { x: 168, y: 182 },
  eu: { x: 489, y: 163 },
  east_eu: { x: 568, y: 146 },
  china: { x: 800, y: 206 },
  east_asia: { x: 870, y: 191 },
  india: { x: 723, y: 281 },
  russia: { x: 712, y: 107 },
  middle_east: { x: 622, y: 247 },
  africa: { x: 543, y: 349 },
  south_america: { x: 273, y: 391 },
};

export interface WorldCompanyPresence {
  home: MarketId;
  distribution: Record<MarketId, number>;
}

export function hasMarketPresence(company: WorldCompanyPresence, market: MarketId): boolean {
  return company.home === market || company.distribution[market] > 0;
}

/** 本拠地から、すでに販路を持つ市場だけをたどって到達できる市場。 */
export function getReachableWorldMarkets(company: WorldCompanyPresence): Set<MarketId> {
  const visited = new Set<MarketId>([company.home]);
  const queue: MarketId[] = [company.home];
  while (queue.length > 0) {
    const market = queue.shift()!;
    for (const neighbor of MARKET_CONNECTIONS[market]) {
      if (visited.has(neighbor)) continue;
      if (!hasMarketPresence(company, neighbor)) continue;
      visited.add(neighbor);
      queue.push(neighbor);
    }
  }
  return visited;
}

/** 次の一手で新規に開拓できる、隣接フロンティア市場。 */
export function getEnterableWorldMarkets(company: WorldCompanyPresence): MarketId[] {
  const reachable = getReachableWorldMarkets(company);
  return MARKET_IDS.filter(
    (market) =>
      !hasMarketPresence(company, market) &&
      MARKET_CONNECTIONS[market].some((neighbor) => reachable.has(neighbor)),
  );
}

/** ネットワーク上の最短経路（販路の有無は無視）。 */
export function findWorldMarketRoute(from: MarketId, to: MarketId): MarketId[] | undefined {
  if (from === to) return [from];
  const queue: MarketId[][] = [[from]];
  const visited = new Set<MarketId>([from]);
  while (queue.length > 0) {
    const route = queue.shift()!;
    const current = route[route.length - 1];
    for (const neighbor of MARKET_CONNECTIONS[current]) {
      const nextRoute = [...route, neighbor];
      if (neighbor === to) return nextRoute;
      if (visited.has(neighbor)) continue;
      visited.add(neighbor);
      queue.push(nextRoute);
    }
  }
  return undefined;
}

export interface WorldRouteRequirement {
  /** 本拠地から対象市場までの経路。 */
  route: MarketId[];
  /** 対象市場へ進出する前に、先に開拓が必要な市場。不要なら undefined。 */
  requiredMarket?: MarketId;
  enterable: boolean;
  active: boolean;
  reachable: boolean;
}

export function getWorldRouteRequirement(
  company: WorldCompanyPresence,
  target: MarketId,
): WorldRouteRequirement {
  const active = hasMarketPresence(company, target);
  const reachable = getReachableWorldMarkets(company).has(target);
  const enterable = getEnterableWorldMarkets(company).includes(target);
  const route = findWorldMarketRoute(company.home, target) ?? [];
  if (active || enterable) {
    return { route, active, reachable, enterable };
  }
  const intermediate = route.slice(1, -1);
  const requiredMarket = intermediate.find((market) => !hasMarketPresence(company, market));
  return {
    route,
    requiredMarket: requiredMarket ?? (route.length > 1 ? route[route.length - 1] : undefined),
    enterable,
    active,
    reachable,
  };
}
