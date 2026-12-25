import { describe, expect, it } from 'vitest';
import {
  DEVELOPMENT_LINE_MAINTENANCE,
  HARDWARE_LINE_MAINTENANCE,
  MONTHLY_STARTUP_CHANCE_PER_MARKET,
  consoleDevelopmentMonths,
  getDevelopmentLineCosts,
  getPlatformPerformance,
  getPlatformSoftwareDemandFactor,
  getHardwareDevelopmentBudget,
  getHardwareProductionLineOpenCost,
  hardwareBreakageRate,
  hardwareSuccessorDiscardRate,
  runSimulation,
  softwareDevelopmentMonths,
  startupChanceForIndustryMargin,
} from './engine';
import type { CompanyState, ConsoleDesign, MonthSnapshot } from './types';
import { GAMING_HOUSEHOLD_CONSOLE_LIMIT, MARKET_IDS } from './data';
import { END_YEAR, SIMULATION_MONTHS, START_YEAR } from './time';

function stableDigest(text: string): string {
  let first = 2166136261;
  let second = 2246822519;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    first = Math.imul(first ^ code, 16777619) >>> 0;
    second = Math.imul(second ^ (code + index), 3266489917) >>> 0;
  }
  return `${text.length}:${first.toString(16)}:${second.toString(16)}`;
}

function historyFingerprint(history: ReturnType<typeof runSimulation>): string {
  return [
    `${history.seed}:${history.months}:${history.startYear}:${history.startMonth}`,
    ...history.snapshots.map((snapshot) => stableDigest(JSON.stringify(snapshot))),
  ].join('|');
}

describe('industry simulation', () => {
  it('is deterministic for a given seed', () => {
    const first = runSimulation(37);
    const second = runSimulation(37);
    expect(first.snapshots).toHaveLength(SIMULATION_MONTHS);
    expect(first.snapshots[0].year).toBe(START_YEAR);
    expect(first.snapshots[first.snapshots.length - 1].year).toBe(END_YEAR);
    expect(historyFingerprint(first)).toBe(historyFingerprint(second));
  });

  it('starts with per-market industries, local-only operations, startups and rare new-IP hits', () => {
    const history = runSimulation(37);
    const first = history.snapshots[0];
    const final = history.snapshots[history.snapshots.length - 1];
    const maxCd = Math.max(...history.snapshots.map((s) => s.market.cdHardwareShare));
    const maxDvd = Math.max(...history.snapshots.map((s) => s.market.dvdHardwareShare));
    const entries = history.snapshots.flatMap((s) => s.events).filter((e) => e.kind === 'company_entry');
    const allEvents = history.snapshots.flatMap((s) => s.events);

    // 11 markets. 日本・北米・西欧州に会社が集まり、その他の地域は小規模なソフト会社から始まる。
    const initialSoftwareByMarket = {
      jp: 10,
      na: 10,
      eu: 10,
      east_eu: 3,
      china: 4,
      east_asia: 3,
      india: 2,
      russia: 2,
      middle_east: 1,
      africa: 1,
      south_america: 3,
    } as const;
    const initialHardwareByMarket = {
      jp: 3,
      na: 3,
      eu: 2,
      east_eu: 0,
      china: 0,
      east_asia: 0,
      india: 0,
      russia: 0,
      middle_east: 0,
      africa: 0,
      south_america: 0,
    } as const;
    for (const market of MARKET_IDS) {
      expect(first.companies.filter((c) => c.home === market && c.kind === 'software')).toHaveLength(
        initialSoftwareByMarket[market],
      );
      expect(first.companies.filter((c) => c.home === market && c.kind === 'hardware')).toHaveLength(
        initialHardwareByMarket[market],
      );
    }
    expect(first.companies).toHaveLength(57);
    expect(first.consoles).toHaveLength(8);
    for (const company of first.companies.filter((candidate) => candidate.kind === 'hardware')) {
      expect(company.hardwareDevelopmentLines).toHaveLength(1);
    }

    // Nobody is operating overseas in January 1986, including legacy installations.
    for (const company of first.companies) {
      expect(company.tradeModes[company.home]).toBe('domestic');
      for (const market of MARKET_IDS) {
        if (market === company.home) continue;
        expect(company.tradeModes[market]).toBe('closed');
        expect(company.distribution[market]).toBe(0);
      }
    }
    // 販路は未開拓でも、旧世代機の並行輸入・既存普及は各地に残っている。
    expect(
      first.consoles.some((console) =>
        MARKET_IDS.some(
          (market) =>
            market !== first.companies.find((company) => company.id === console.ownerId)?.home &&
            console.installedBase[market] > 0,
        ),
      ),
    ).toBe(true);
    for (const game of first.games) {
      if (!game.isLegacy) continue;
      const owner = first.companies.find((company) => company.id === game.ownerId)!;
      for (const market of MARKET_IDS) {
        if (market === owner.home) continue;
        expect(game.lifetimeSalesByMarket[market]).toBe(0);
      }
    }

    // Fixed scheduled entrants are gone: every entry is a monthly startup in one of the world markets.
    expect(MONTHLY_STARTUP_CHANCE_PER_MARKET).toBe(0.1);
    expect(entries.length).toBeGreaterThan(20);
    for (const entry of entries) {
      expect(entry.companyId).toMatch(/^startup-(jp|na|eu|east_eu|china|east_asia|india|russia|middle_east|africa|south_america)-/);
      expect(entry.monthIndex).toBeGreaterThan(0);
    }
    for (const market of MARKET_IDS) {
      expect(
        entries.some((entry) => {
          const company = final.companies.find((candidate) => candidate.id === entry.companyId);
          return company?.home === market;
        }),
      ).toBe(true);
    }
    expect(final.companies.length).toBeGreaterThan(80);

    // Later, some companies gradually expand overseas.
    expect(allEvents.some((event) => event.kind === 'market_entry')).toBe(true);
    expect(final.companies.some((company) => company.distribution.jp > 0 && company.distribution.na > 0)).toBe(true);

    expect(final.consoles.length).toBeGreaterThan(2);
    expect(final.market.hardwareUnits).toBeGreaterThan(0);
    expect(final.market.softwareUnits).toBeGreaterThan(0);
    const totalSold = final.consoles.reduce((sum, console) => sum + console.lifetimeUnits, 0);
    const activeUnits = final.consoles.reduce(
      (sum, console) => sum + Object.values(console.installedBase).reduce((total, value) => total + value, 0),
      0,
    );
    expect(activeUnits).toBeLessThan(totalSold);
    expect(final.games.some((game) => game.lastMarketingChangeIndex !== undefined)).toBe(true);
    expect(final.consoles.some((console) => console.lastMarketingChangeIndex !== undefined)).toBe(true);
    expect(maxCd).toBeGreaterThan(0.5);
    expect(maxDvd).toBeGreaterThan(0.5);
    expect(final.games.some((game) => game.lifetimeUnits >= 1_000_000)).toBe(true);

    // 長期シリーズ、ハードを牽引する看板作、独占販売契約が歴史の中で機能している。
    const maxSeries = history.snapshots.reduce(
      (max, snapshot) =>
        snapshot.games.reduce((seriesMax, game) => Math.max(seriesMax, game.seriesNumber), max),
      0,
    );
    expect(maxSeries).toBeGreaterThanOrEqual(6);
    expect(
      history.snapshots.some((snapshot) =>
        snapshot.consoles.some(
          (console) => (console.systemSellerMomentum ?? 0) > 0.15 && console.systemSellerTitle,
        ),
      ),
    ).toBe(true);
    const contracts = history.snapshots.flatMap((snapshot) => snapshot.platformContracts);
    expect(new Set(contracts.map((contract) => contract.method))).toEqual(
      new Set(['funding', 'royalty', 'equity']),
    );
    expect(allEvents.some((event) => event.kind === 'platform_deal')).toBe(true);

    // 各市場のゲーム世帯は増え、実稼働台数は世帯数×2台を超えない。
    for (const market of MARKET_IDS) {
      expect(final.gamingHouseholds[market]).toBeGreaterThan(first.gamingHouseholds[market]);
      for (const snapshot of history.snapshots) {
        const active = snapshot.consoles.reduce(
          (sum, console) => sum + console.installedBase[market],
          0,
        );
        expect(active).toBeLessThanOrEqual(
          snapshot.gamingHouseholds[market] * GAMING_HOUSEHOLD_CONSOLE_LIMIT,
        );
      }
    }
    // 2台上限を超える購入で既存機が入替・廃棄される月が発生する。
    expect(
      history.snapshots.some((snapshot) =>
        Object.values(snapshot.market.householdDiscardUnits).some((units) => units > 0),
      ),
    ).toBe(true);
  });

  it('raises hardware development and production costs from the 8bit era to the 3D era', () => {
    const eightBit = {
      cpu: 'legacy16' as const,
      video: 'sprite' as const,
      media: 'cartridge' as const,
      ram: 'low' as const,
      backwardCompatible: false,
      regionLock: true,
    };
    const threeD = {
      cpu: 'custom32' as const,
      video: 'polygon' as const,
      media: 'cd4x' as const,
      ram: 'high' as const,
      backwardCompatible: false,
      regionLock: true,
    };
    const earlyBudget = getHardwareDevelopmentBudget(eightBit, 0);
    const midBudget = getHardwareDevelopmentBudget(threeD, 96);
    const lateBudget = getHardwareDevelopmentBudget(threeD, 240);
    expect(midBudget).toBeGreaterThan(earlyBudget * 3);
    expect(lateBudget).toBeGreaterThan(midBudget * 1.5);
    expect(getHardwareProductionLineOpenCost(100_000, 240)).toBeGreaterThan(
      getHardwareProductionLineOpenCost(100_000, 0) * 3,
    );
  });

  it('uses fixed production-line output, carries inventory and sets launch prices without automatic cuts', () => {
    const history = runSimulation(37);
    const final = history.snapshots[history.snapshots.length - 1];
    const priceCuts = history.snapshots
      .flatMap((snapshot) => snapshot.events)
      .filter((event) => event.kind === 'price_cut');
    expect(priceCuts).toHaveLength(0);
    expect(history.snapshots.some((snapshot) => snapshot.games.some((game) => game.lastPriceChangeIndex !== undefined))).toBe(false);
    expect(final.consoles.every((console) => console.price === console.launchPrice)).toBe(true);

    const hardwareCompanies = final.companies.filter(
      (company) => company.status === 'active' && company.kind === 'hardware',
    );
    expect(hardwareCompanies.some((company) => (company.hardwareProductionLines ?? []).length > 0)).toBe(
      true,
    );
    const consoleWithLines = final.consoles.find((console) => {
      const owner = final.companies.find((company) => company.id === console.ownerId);
      return (
        console.active &&
        (owner?.hardwareProductionLines ?? []).some(
          (line) => line.assignedConsoleId === console.id && !line.paused,
        )
      );
    });
    expect(consoleWithLines).toBeDefined();
    if (consoleWithLines) {
      const owner = final.companies.find((company) => company.id === consoleWithLines.ownerId);
      const expectedProduction = (owner?.hardwareProductionLines ?? [])
        .filter((line) => line.assignedConsoleId === consoleWithLines.id && !line.paused)
        .reduce((sum, line) => sum + line.capacity, 0);
      expect(consoleWithLines.month.production).toBe(expectedProduction);
    }

    expect(
      history.snapshots.some((snapshot) =>
        snapshot.consoles.some(
          (console) =>
            console.inventory > 0 && console.month.production > console.month.hardwareUnits,
        ),
      ),
    ).toBe(true);
    expect(final.consoles.some((console) => console.active && console.price > 20_000)).toBe(true);
  });

  it('values software more on higher-performance hardware', () => {
    const lowSpecs = { twoD: 58, threeD: 25, audio: 32, load: 75, reliability: 90, devDifficulty: 30 };
    const highSpecs = { twoD: 62, threeD: 72, audio: 54, load: 90, reliability: 88, devDifficulty: 60 };
    const low = getPlatformPerformance(lowSpecs, 'action', 'large', 240);
    const high = getPlatformPerformance(highSpecs, 'action', 'large', 240);
    expect(high.score).toBeGreaterThan(low.score);
    expect(high.qualityBonus).toBeGreaterThan(low.qualityBonus);
    expect(getPlatformSoftwareDemandFactor(highSpecs, 240)).toBeGreaterThan(
      getPlatformSoftwareDemandFactor(lowSpecs, 240),
    );
  });

  it('produces different histories from different seeds', () => {
    const first = runSimulation(1);
    const second = runSimulation(2025);
    const finalA = first.snapshots[first.snapshots.length - 1];
    const finalB = second.snapshots[second.snapshots.length - 1];
    expect(JSON.stringify(finalA.companies.map((company) => company.firmValue))).not.toBe(
      JSON.stringify(finalB.companies.map((company) => company.firmValue)),
    );
  });

  it('keeps COM software entrants financially prepared and alive after hardware entry', () => {
    const history = runSimulation(123);
    const final = history.snapshots[history.snapshots.length - 1];
    const entries = history.snapshots
      .flatMap((snapshot) => snapshot.events)
      .filter((event) => event.kind === 'hardware_entry');
    expect(entries.length).toBeGreaterThan(0);
    for (const entry of entries) {
      const snapshot = history.snapshots.find((item) => item.index === entry.monthIndex)!;
      const owner = snapshot.companies.find((company) => company.id === entry.companyId)!;
      expect(owner.hardwareDevelopmentLines?.length ?? 0).toBeGreaterThan(0);
      const afterTwoYears =
        history.snapshots[Math.min(history.snapshots.length - 1, entry.monthIndex + 24)];
      expect(
        afterTwoYears.companies.find((company) => company.id === entry.companyId)?.status,
      ).toBe('active');
      expect(
        final.companies.find((company) => company.id === entry.companyId)?.status,
      ).toBe('active');
    }
  });

  it('lowers startup chance when the industry is in the red and raises it when profitable', () => {
    expect(MONTHLY_STARTUP_CHANCE_PER_MARKET).toBe(0.1);
    expect(startupChanceForIndustryMargin(-0.2)).toBeLessThan(MONTHLY_STARTUP_CHANCE_PER_MARKET);
    expect(startupChanceForIndustryMargin(0.2)).toBeGreaterThan(MONTHLY_STARTUP_CHANCE_PER_MARKET);
    expect(startupChanceForIndustryMargin(-0.4)).toBeLessThan(
      startupChanceForIndustryMargin(-0.05),
    );
    expect(startupChanceForIndustryMargin(0.4)).toBeGreaterThan(
      startupChanceForIndustryMargin(0.05),
    );
  });

  it('shortens 1980s development and lengthens later console generations', () => {
    const design: ConsoleDesign = {
      cpu: 'licensed32',
      video: 'hybrid',
      media: 'cartridge',
      ram: 'mid',
      backwardCompatible: false,
      regionLock: true,
    };
    expect(softwareDevelopmentMonths(14, 0)).toBeLessThan(softwareDevelopmentMonths(14, 60));
    const earlyHardware = consoleDevelopmentMonths(design, 1, 0, false);
    const laterHardware = consoleDevelopmentMonths(design, 1, 60, false);
    expect(earlyHardware).toBeLessThan(laterHardware);
    expect(consoleDevelopmentMonths(design, 4, 60, false)).toBeGreaterThan(laterHardware);
  });

  it('increases hardware failure and successor-replacement attrition over time', () => {
    expect(hardwareBreakageRate(48)).toBeGreaterThan(hardwareBreakageRate(12));
    expect(hardwareBreakageRate(120)).toBeGreaterThan(hardwareBreakageRate(48));
    expect(hardwareSuccessorDiscardRate(24)).toBeGreaterThan(hardwareSuccessorDiscardRate(1));
    expect(hardwareSuccessorDiscardRate(120)).toBeGreaterThan(hardwareSuccessorDiscardRate(24));
  });

  it('raises busy development line fixed costs by 1.2x for software and 2x for hardware', () => {
    const company = {
      id: 'demo',
      devSlots: 2,
      hardwareDevelopmentLines: [{ id: 'demo-hardware-line-1', name: 'ハード開発ライン' }],
    } as unknown as CompanyState;
    const idleState = { gameProjects: [], consoleProjects: [] } as unknown as MonthSnapshot;
    const idle = getDevelopmentLineCosts(company, idleState);
    expect(idle.software).toBeCloseTo(2 * DEVELOPMENT_LINE_MAINTENANCE, 6);
    expect(idle.hardware).toBeCloseTo(HARDWARE_LINE_MAINTENANCE, 6);

    const busyState = {
      gameProjects: [
        { ownerId: 'demo', status: 'active' },
        { ownerId: 'demo', status: 'active' },
      ],
      consoleProjects: [{ ownerId: 'demo', status: 'active' }],
    } as unknown as MonthSnapshot;
    const busy = getDevelopmentLineCosts(company, busyState);
    expect(busy.software).toBeCloseTo(2 * DEVELOPMENT_LINE_MAINTENANCE * 1.2, 6);
    expect(busy.hardware).toBeCloseTo(HARDWARE_LINE_MAINTENANCE * 2, 6);
  });
});
