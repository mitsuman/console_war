import { describe, expect, it } from 'vitest';
import {
  BANK_INTEREST_RATE_MONTHLY,
  HARDWARE_LINE_CLOSE_COST,
  HARDWARE_LINE_OPEN_COST,
  getHardwareProductionLineMaintenanceCost,
  getHardwareProductionLineOpenCost,
  getFranchiseList,
  getPlatformDealQuote,
  getAvailablePortConsoles,
  getPlayerConsolePreview,
  getPlayerConsolePriceFloor,
  getPlayerGamePreview,
  getPlayerPortPreview,
  getPortSourceGames,
  getSequelChoices,
  getSuggestedConsoleName,
  ManagementSession,
  suggestNewGameTitle,
} from './engine';
import { SIMULATION_MONTHS, START_YEAR, dateLabel, yearOf } from './time';
import { GENRE_IDS, MARKET_IDS } from './data';
import { getForeignMarkets } from './trade';
import {
  getBankStatus,
  getDefaultGameMarkets,
  getDevelopmentLineViews,
  getOwnOrganicMillionSellers,
} from '../lib/management';
import { getEnterableWorldMarkets } from './world';
import type {
  ConsoleDesign,
  ConsolePlan,
  GamePlan,
  GenreId,
  ManagementCommand,
  MediaId,
  MonthSnapshot,
  Scale,
  CompanyState,
} from './types';

function installedTotal(snapshot: MonthSnapshot, consoleId: string): number {
  const console = snapshot.consoles.find((item) => item.id === consoleId);
  if (!console) return 0;
  return console.installedBase.jp + console.installedBase.na + console.installedBase.eu;
}

function firstGamePlan(snapshot: MonthSnapshot) {
  const platform = snapshot.consoles
    .filter((item) => item.active)
    .sort((a, b) => installedTotal(snapshot, b.id) - installedTotal(snapshot, a.id))[0];
  const title = suggestNewGameTitle(snapshot, 'action', 77);
  return {
    genre: 'action' as GenreId,
    scale: 'medium' as Scale,
    platformId: platform.id,
    title,
    marketingLevel: 'normal' as const,
    price: 5_800,
  };
}

function runFirstGameWithOptions(options: Pick<GamePlan, 'initialPrint' | 'markets'>) {
  const session = new ManagementSession(37, 'globe');
  session.advanceMonth([]);
  const current = session.getHistory().snapshots[0];
  const basePlan = firstGamePlan(current);
  const plan: GamePlan = { ...basePlan, ...options };
  const preview = getPlayerGamePreview(current, 'globe', plan, current.index + 1);
  const command: ManagementCommand = { type: 'start-game', ...plan };
  const startResult = session.advanceMonth([command]);
  for (let month = session.resolvedMonths; month <= preview.releaseIndex; month += 1) {
    session.advanceMonth([]);
  }
  const snapshot = session.getHistory().snapshots[preview.releaseIndex];
  const game = snapshot.games.find(
    (candidate) =>
      candidate.ownerId === 'globe' && candidate.title === preview.title && !candidate.isLegacy,
  );
  return { session, plan, preview, startResult, snapshot, game };
}

const balancedDesign: ConsoleDesign = {
  cpu: 'licensed32',
  video: 'hybrid',
  media: 'cartridge',
  ram: 'mid',
  backwardCompatible: false,
  regionLock: true,
};

function mediaForYear(year: number): MediaId {
  if (year >= 1999) return 'dvd';
  if (year >= 1994) return 'cd4x';
  if (year >= 1991) return 'cd2x';
  if (year >= 1988) return 'cd1x';
  return 'cartridge';
}

/** A test bot that plays a local-first, export-opening, line-aware strategy. */
function botCommands(snapshot: MonthSnapshot): ManagementCommand[] {
  const playerId = 'globe';
  const player = snapshot.companies.find((company) => company.id === playerId);
  if (!player || player.status !== 'active') return [];
  const nextStart = snapshot.index + 1;
  const commands: ManagementCommand[] = [];
  let ap = 3;
  const bankStatus = getBankStatus(player);
  if (player.cash < 35 && bankStatus.canBorrow && bankStatus.availableCredit > 1 && ap > 0) {
    commands.push({
      type: 'bank-transaction',
      action: 'borrow',
      amount: Math.min(bankStatus.availableCredit, Math.max(5, 35 - player.cash)),
    });
    ap -= 1;
  }
  const foreignMarkets = getForeignMarkets(player.home);
  const enterableForeign = new Set(getEnterableWorldMarkets(player));
  const closedForeign = foreignMarkets.filter(
    (market) => player.tradeModes[market] === 'closed' && enterableForeign.has(market),
  );

  // A competent player opens export channels once the company can afford the first games.
  if (player.kind === 'software' && closedForeign.length > 0 && player.cash > 35 && ap > 0) {
    commands.push({
      type: 'set-trade-policy',
      modes: Object.fromEntries(closedForeign.map((market) => [market, 'export'])),
    });
    ap -= 1;
  }

  const organicHits = getOwnOrganicMillionSellers(snapshot, playerId);
  const activeConsoleProject = snapshot.consoleProjects.some(
    (project) => project.ownerId === playerId && project.status === 'active',
  );
  const hardwareLines = player.hardwareDevelopmentLines ?? [];
  const consolePlan: ConsolePlan = {
    name: getSuggestedConsoleName(snapshot, playerId),
    design: { ...balancedDesign, media: mediaForYear(yearOf(nextStart)) },
    price: 24_800,
    launchMarketing: 14,
    royaltyRate: 0.1,
  };

  if (player.kind === 'software' && (organicHits > 0 || player.cash >= HARDWARE_LINE_OPEN_COST) && !activeConsoleProject) {
    if (hardwareLines.length === 0) {
      const preview = getPlayerConsolePreview(snapshot, playerId, consolePlan, nextStart, {
        allowMissingHardwareLine: true,
      });
      if (preview.ok && player.cash >= HARDWARE_LINE_OPEN_COST) {
        commands.push({ type: 'manage-development-lines', operation: { action: 'add-hardware' } });
        return commands;
      }
    } else if (ap > 0) {
      const preview = getPlayerConsolePreview(snapshot, playerId, consolePlan, nextStart);
      if (preview.ok) {
        commands.push({
          type: 'start-console',
          ...consolePlan,
          hardwareLineId: hardwareLines[0].id,
        });
        ap -= 1;
      }
    }
  }

  if (player.kind === 'hardware' && !activeConsoleProject && ap > 0 && hardwareLines[0]) {
    const newest = snapshot.consoles
      .filter((console) => console.ownerId === playerId && console.active)
      .sort((a, b) => b.launchIndex - a.launchIndex)[0];
    if (!newest || snapshot.index - newest.launchIndex >= 24) {
      const preview = getPlayerConsolePreview(snapshot, playerId, consolePlan, nextStart);
      if (preview.ok) {
        commands.push({
          type: 'start-console',
          ...consolePlan,
          hardwareLineId: hardwareLines[0].id,
        });
        ap -= 1;
      }
    }
  }

  const ownConsoleProject = snapshot.consoleProjects.find(
    (project) => project.ownerId === playerId && project.status === 'active',
  );
  if (ownConsoleProject && ap > 0) {
    const lines = player.hardwareProductionLines ?? [];
    const assigned = lines.find(
      (line) => line.assignedConsoleId === ownConsoleProject.consoleId && !line.paused,
    );
    if (!assigned) {
      const reusable = lines.find(
        (line) => !line.assignedConsoleId || line.assignedConsoleId !== ownConsoleProject.consoleId,
      );
      if (reusable) {
        commands.push({
          type: 'manage-hardware-production-lines',
          operations: [
            { action: 'assign', lineId: reusable.id, consoleId: ownConsoleProject.consoleId },
            { action: 'resume', lineId: reusable.id },
          ],
        });
        ap -= 1;
      } else {
        const capacity =
          player.cash >= getHardwareProductionLineOpenCost(100_000, nextStart) + 20
            ? 100_000
            : player.cash >= getHardwareProductionLineOpenCost(30_000, nextStart) + 20
              ? 30_000
              : 10_000;
        if (player.cash >= getHardwareProductionLineOpenCost(capacity, nextStart) + 10) {
          commands.push({
            type: 'manage-hardware-production-lines',
            operations: [
              { action: 'add', capacity, consoleId: ownConsoleProject.consoleId },
            ],
          });
          ap -= 1;
        }
      }
    }
  }

  const platform = snapshot.consoles
    .filter((console) => console.active && console.installedBase[player.home] > 0)
    .sort(
      (a, b) =>
        b.installedBase[player.home] - a.installedBase[player.home] || a.id.localeCompare(b.id),
    )[0];
  if (!platform) return commands;

  const freeLines = getDevelopmentLineViews(snapshot, playerId)
    .filter((view) => !view.busy)
    .map((view) => view.line)
    .sort((a, b) => b.proficiency - a.proficiency);
  if (freeLines.length === 0) return commands;

  const liquidity = player.cash + Math.max(0, player.creditLine - player.debt);
  let maxNewGames = Math.min(ap, player.cash >= 130 ? 3 : player.cash >= 8 ? 2 : liquidity > 10 ? 1 : 0);
  if (player.cash < 2) maxNewGames = 0;
  const scale: Scale = player.cash >= 180 ? 'large' : player.cash >= 28 ? 'medium' : 'small';
  const usedSequelIps = new Set<string>();
  let made = 0;
  let salt = snapshot.index * 17 + 3;

  for (const line of freeLines) {
    if (made >= maxNewGames || ap <= 0) break;
    let best: { plan: GamePlan; score: number } | null = null;
    for (const genre of GENRE_IDS) {
      const sequel = getSequelChoices(snapshot, playerId, genre, nextStart).find(
        (candidate) => !usedSequelIps.has(candidate.ipId),
      );
      const title = sequel ? sequel.nextTitle : suggestNewGameTitle(snapshot, genre, salt);
      salt += 1;
      for (const level of ['normal', 'high'] as const) {
        if (level === 'high' && player.cash < 90) continue;
        const enteredForeign = foreignMarkets.filter(
          (market) => player.distribution[market] > 0,
        );
        const markets = enteredForeign.length > 0
          ? Object.fromEntries(
              enteredForeign.map((market) => [market, player.cash > 72 ? 'localized' : 'export']),
            )
          : undefined;
        const basePlan: GamePlan = {
          genre,
          scale,
          platformId: platform.id,
          title,
          sequelIpId: sequel?.ipId,
          lineId: line.id,
          marketingLevel: level,
          price: scale === 'large' ? 6_800 : 5_800,
          markets,
        };
        let plan = basePlan;
        let preview = getPlayerGamePreview(snapshot, playerId, plan, nextStart);
        if (!preview.ok && markets && Object.values(markets).some((mode) => mode === 'localized')) {
          const exportPlan: GamePlan = {
            ...plan,
            markets: Object.fromEntries(foreignMarkets.map((market) => [market, 'export'])),
          };
          const exportPreview = getPlayerGamePreview(snapshot, playerId, exportPlan, nextStart);
          if (exportPreview.ok) {
            preview = exportPreview;
            plan = exportPlan;
          }
        }
        if (!preview.ok && scale === 'medium') {
          const smallPlan: GamePlan = {
            ...plan,
            scale: 'small',
            price: 4_800,
            marketingLevel: 'normal',
          };
          const smallPreview = getPlayerGamePreview(snapshot, playerId, smallPlan, nextStart);
          if (smallPreview.ok) {
            preview = smallPreview;
            plan = smallPlan;
          }
        }
        if (!preview.ok) continue;
        const releaseWeight = Math.pow(preview.qualityExpectation / 65, 3) * preview.ipBonus;
        const marketingWeight = 1 + 0.55 * Math.sqrt(preview.marketingBudget);
        const affordability = level === 'high' && player.cash < 80 ? 0.86 : 1;
        const score = releaseWeight * marketingWeight * affordability;
        if (!best || score > best.score) best = { plan, score };
      }
    }
    if (!best) continue;
    if (best.plan.sequelIpId) usedSequelIps.add(best.plan.sequelIpId);
    if (!best.plan.sequelIpId) {
      const queuedTitles = new Set(
        commands
          .filter((command): command is Extract<ManagementCommand, { type: 'start-game' }> =>
            command.type === 'start-game',
          )
          .map((command) => command.title),
      );
      if (queuedTitles.has(best.plan.title)) {
        let suffix = 2;
        let candidate = `${best.plan.title}・${suffix}`;
        while (queuedTitles.has(candidate)) {
          suffix += 1;
          candidate = `${best.plan.title}・${suffix}`;
        }
        best.plan.title = candidate.slice(0, 24);
      }
    }
    commands.push({ type: 'start-game', ...best.plan });
    made += 1;
    ap -= 1;
  }
  // 大型ソフトの企画を先に実行し、直後に始めるハードの看板ソフトが同じIPを
  // 自動で押さえないようにする（テスト用ボットの操作順）。
  const consoleIndex = commands.findIndex((command) => command.type === 'start-console');
  if (consoleIndex >= 0) {
    const [consoleCommand] = commands.splice(consoleIndex, 1);
    commands.push(consoleCommand);
  }
  return commands;
}

describe('management mode engine', () => {
  it('starts as a software company after the opening month', () => {
    const session = new ManagementSession(37, 'globe');
    expect(session.resolvedMonths).toBe(0);
    const first = session.advanceMonth([]);
    expect(first.snapshot.index).toBe(0);
    expect(first.snapshot.year).toBe(START_YEAR);
    expect(first.snapshot.month).toBe(1);
    const player = first.snapshot.companies.find((company) => company.id === 'globe')!;
    expect(player.kind).toBe('software');
    expect(player.status).toBe('active');
    expect(first.snapshot.consoleProjects.some((project) => project.ownerId === 'globe')).toBe(false);
  });

  it('queues a player game project and starts it at the next month', () => {
    const session = new ManagementSession(37, 'globe');
    session.advanceMonth([]);
    const current = session.getHistory().snapshots[0];
    const plan = firstGamePlan(current);
    const preview = getPlayerGamePreview(current, 'globe', plan, current.index + 1);
    expect(preview.ok).toBe(true);
    expect(preview.totalBudget).toBeGreaterThan(0);

    const result = session.advanceMonth([{ type: 'start-game', ...plan }]);
    expect(result.commandResults[0]?.ok).toBe(true);
    const project = result.snapshot.gameProjects.find(
      (item) => item.ownerId === 'globe' && item.title === plan.title,
    );
    expect(project).toBeDefined();
    expect(project?.platformId).toBe(plan.platformId);
    expect(project?.totalBudget).toBe(preview.totalBudget);
    expect(project?.releaseIndex).toBe(preview.releaseIndex);
  });

  it('requires a hardware development line before console development', () => {
    const session = new ManagementSession(37, 'globe');
    session.advanceMonth([]);
    const opening = session.getHistory().snapshots[0];
    const plan = {
      name: getSuggestedConsoleName(opening, 'globe'),
      design: balancedDesign,
      price: 24_800,
      launchMarketing: 14,
      royaltyRate: 0.1,
    };
    expect(opening.companies.find((company) => company.id === 'globe')?.hardwareDevelopmentLines).toHaveLength(0);
    const before = getPlayerConsolePreview(opening, 'globe', plan, opening.index + 1);
    expect(before.ok).toBe(false);
    expect(before.reason).toContain('ハード開発ライン');

    const rejected = session.advanceMonth([
      { type: 'start-console', ...plan, hardwareLineId: 'missing' },
    ]);
    expect(rejected.commandResults[0]?.ok).toBe(false);
    expect(rejected.commandResults[0]?.message).toContain('ハード開発ライン');
    expect(
      rejected.snapshot.consoleProjects.some((project) => project.ownerId === 'globe'),
    ).toBe(false);

    const added = session.advanceMonth([
      { type: 'manage-development-lines', operation: { action: 'add-hardware' } },
    ]);
    expect(added.commandResults[0]?.ok).toBe(true);
    const withLine = added.snapshot.companies.find((company) => company.id === 'globe')!;
    expect(withLine.hardwareDevelopmentLines).toHaveLength(1);
    expect(withLine.month.costs.organization).toBeCloseTo(HARDWARE_LINE_OPEN_COST, 5);
    expect(
      getPlayerConsolePreview(
        added.snapshot,
        'globe',
        plan,
        added.snapshot.index + 1,
      ).ok,
    ).toBe(true);

    const removed = session.advanceMonth([
      {
        type: 'manage-development-lines',
        operation: {
          action: 'remove-hardware',
          lineId: withLine.hardwareDevelopmentLines![0].id,
        },
      },
    ]);
    expect(removed.commandResults[0]?.ok).toBe(true);
    const withoutLine = removed.snapshot.companies.find((company) => company.id === 'globe')!;
    expect(withoutLine.hardwareDevelopmentLines).toHaveLength(0);
    expect(withoutLine.month.costs.organization).toBeCloseTo(HARDWARE_LINE_CLOSE_COST, 5);
  });

  it('keeps hardware development lines on hardware companies and blocks closing them mid-development', () => {
    const session = new ManagementSession(37, 'atlantic');
    session.advanceMonth([]);
    const opening = session.getHistory().snapshots[0];
    const hardwareCompany = opening.companies.find((company) => company.id === 'atlantic')!;
    expect(hardwareCompany.hardwareDevelopmentLines).toHaveLength(1);
    expect(
      opening.consoleProjects.some(
        (project) => project.ownerId === 'atlantic' && project.status === 'active',
      ),
    ).toBe(true);
    const result = session.advanceMonth([
      {
        type: 'manage-development-lines',
        operation: {
          action: 'remove-hardware',
          lineId: hardwareCompany.hardwareDevelopmentLines![0].id,
        },
      },
    ]);
    expect(result.commandResults[0]?.ok).toBe(false);
    expect(result.commandResults[0]?.message).toContain('ハードを開発中');
    expect(
      result.snapshot.companies.find((company) => company.id === 'atlantic')
        ?.hardwareDevelopmentLines,
    ).toHaveLength(1);
  });

  it('allows hardware development with a hardware line, even without a million seller or cash reserve', () => {
    const session = new ManagementSession(37, 'globe');
    session.advanceMonth([]);
    const added = session.advanceMonth([
      { type: 'manage-development-lines', operation: { action: 'add-hardware' } },
    ]);
    const current = added.snapshot;
    const withLine = current.companies.find((company) => company.id === 'globe')!;
    expect(getOwnOrganicMillionSellers(current, 'globe')).toBe(0);

    const state = (session as unknown as { state: MonthSnapshot }).state;
    const player = state.companies.find((company) => company.id === 'globe')!;
    player.cash = 80;

    const plan = {
      name: getSuggestedConsoleName(current, 'globe'),
      design: balancedDesign,
      price: 24_800,
      launchMarketing: 14,
      royaltyRate: 0.1,
      hardwareLineId: withLine.hardwareDevelopmentLines![0].id,
    };
    const preview = getPlayerConsolePreview(state, 'globe', plan, state.index + 1);
    expect(preview.ok).toBe(true);
    expect(preview.reason).toBeUndefined();

    const result = session.advanceMonth([{ type: 'start-console', ...plan }]);
    expect(result.commandResults[0]?.ok).toBe(true);
    expect(
      result.snapshot.consoleProjects.some((project) => project.ownerId === 'globe'),
    ).toBe(true);
    expect(
      result.snapshot.companies.find((company) => company.id === 'globe')?.month.costs.consoleRnd,
    ).toBeGreaterThan(0);
  });

  it('requires sufficient financing for 3D-era hardware development', () => {
    const session = new ManagementSession(37, 'globe');
    session.advanceMonth([]);
    const added = session.advanceMonth([
      { type: 'manage-development-lines', operation: { action: 'add-hardware' } },
    ]);
    const current = added.snapshot;
    const withLine = current.companies.find((company) => company.id === 'globe')!;
    const state = (session as unknown as { state: MonthSnapshot }).state;
    const player = state.companies.find((company) => company.id === 'globe')!;
    player.cash = 80;
    const plan: ConsolePlan = {
      name: getSuggestedConsoleName(current, 'globe'),
      design: {
        cpu: 'custom32',
        video: 'polygon',
        media: 'dvd',
        ram: 'high',
        backwardCompatible: false,
        regionLock: true,
      },
      price: 39_800,
      launchMarketing: 20,
      royaltyRate: 0.1,
      hardwareLineId: withLine.hardwareDevelopmentLines![0].id,
    };
    const preview = getPlayerConsolePreview(state, 'globe', plan, 240);
    expect(preview.ok).toBe(false);
    expect(preview.reason).toMatch(/研究開発費/);
  });

  it('promotes an active self-published title with a one-off marketing boost', () => {
    const session = new ManagementSession(37, 'globe');
    session.advanceMonth([]);
    let current = session.getHistory().snapshots[0];
    for (let month = 0; month < 8; month += 1) {
      if (current.games.some((game) => game.ownerId === 'globe' && !game.isLegacy && game.active)) {
        break;
      }
      current = session.advanceMonth([]).snapshot;
    }
    const game = current.games.find(
      (candidate) => candidate.ownerId === 'globe' && !candidate.isLegacy && candidate.active,
    );
    expect(game).toBeDefined();
    if (!game) return;
    const budgetBefore = game.marketingBudget;
    const result = session.advanceMonth([
      { type: 'promote-game', gameId: game.id, tier: 'light' },
    ]);
    expect(result.commandResults[0]?.ok).toBe(true);
    const after = result.snapshot.games.find((candidate) => candidate.id === game.id);
    expect(after).toBeDefined();
    expect((after?.marketingBudget ?? 0) - budgetBefore).toBeCloseTo(1.5, 5);
  });

  it('cuts the price of an owned, active console with a command', () => {
    const session = new ManagementSession(37, 'atlantic');
    session.advanceMonth([]);
    const current = session.getHistory().snapshots[0];
    const console = current.consoles.find(
      (candidate) => candidate.ownerId === 'atlantic' && candidate.active,
    );
    expect(console).toBeDefined();
    if (!console) return;
    const floor = getPlayerConsolePriceFloor(console);
    const newPrice = Math.max(floor, console.price - 1_000);
    expect(newPrice).toBeLessThan(console.price);
    const result = session.advanceMonth([
      { type: 'cut-console-price', consoleId: console.id, newPrice },
    ]);
    expect(result.commandResults[0]?.ok).toBe(true);
    expect(result.snapshot.consoles.find((item) => item.id === console.id)?.price).toBe(newPrice);
    expect(
      result.snapshot.events.some(
        (event) => event.kind === 'price_cut' && event.consoleId === console.id,
      ),
    ).toBe(true);
  });

  it('adjusts a released software title price and adds advertising budget', () => {
    const session = new ManagementSession(37, 'globe');
    session.advanceMonth([]);
    let current = session.getHistory().snapshots[0];
    for (let month = 0; month < 8; month += 1) {
      if (current.games.some((game) => game.ownerId === 'globe' && !game.isLegacy && game.active)) {
        break;
      }
      current = session.advanceMonth([]).snapshot;
    }
    const game = current.games.find(
      (candidate) => candidate.ownerId === 'globe' && !candidate.isLegacy && candidate.active,
    );
    expect(game).toBeDefined();
    if (!game) return;
    const newPrice = game.price >= 14_000 ? 9_800 : game.price + 1_000;
    const result = session.advanceMonth([
      { type: 'set-game-price', gameId: game.id, newPrice },
      { type: 'set-game-marketing', gameId: game.id, amount: 2.5 },
    ]);
    expect(result.commandResults.every((item) => item.ok)).toBe(true);
    const after = result.snapshot.games.find((candidate) => candidate.id === game.id);
    expect(after?.price).toBe(newPrice);
    expect((after?.marketingBudget ?? 0) - game.marketingBudget).toBeCloseTo(2.5, 5);
  });

  it('changes a hardware price and sets its monthly advertising budget', () => {
    const session = new ManagementSession(37, 'atlantic');
    session.advanceMonth([]);
    const current = session.getHistory().snapshots[0];
    const console = current.consoles.find(
      (candidate) => candidate.ownerId === 'atlantic' && candidate.active,
    );
    expect(console).toBeDefined();
    if (!console) return;
    const floor = getPlayerConsolePriceFloor(console);
    const newPrice = Math.min(49_800, console.price + 1_000);
    expect(newPrice).not.toBe(console.price);
    expect(newPrice).toBeGreaterThanOrEqual(floor);
    const result = session.advanceMonth([
      { type: 'set-console-price', consoleId: console.id, newPrice },
      { type: 'set-console-marketing', consoleId: console.id, monthlyBudget: 3.5 },
    ]);
    expect(result.commandResults.every((item) => item.ok)).toBe(true);
    const after = result.snapshot.consoles.find((item) => item.id === console.id);
    expect(after?.price).toBe(newPrice);
    expect(after?.marketingMonthly).toBe(3.5);
    expect(after?.marketingMonthsLeft ?? 0).toBeGreaterThanOrEqual(6);
  });

  it('opens a hardware production line and charges opening plus monthly maintenance', () => {
    const session = new ManagementSession(37, 'atlantic');
    session.advanceMonth([]);
    const before = session.getHistory().snapshots[0];
    const player = before.companies.find((company) => company.id === 'atlantic');
    const console = before.consoles.find(
      (candidate) =>
        candidate.ownerId === 'atlantic' &&
        candidate.active &&
        (player?.hardwareProductionLines ?? []).some(
          (line) => line.assignedConsoleId === candidate.id && !line.paused,
        ),
    );
    expect(player).toBeDefined();
    expect(console).toBeDefined();
    if (!player || !console) return;
    const lineCount = player.hardwareProductionLines?.length ?? 0;
    const productionBefore = console.month.production;
    const result = session.advanceMonth([
      {
        type: 'manage-hardware-production-lines',
        operations: [{ action: 'add', capacity: 100_000, consoleId: console.id }],
      },
    ]);
    expect(result.commandResults[0]?.ok).toBe(true);
    const afterPlayer = result.snapshot.companies.find((company) => company.id === 'atlantic');
    const afterConsole = result.snapshot.consoles.find((candidate) => candidate.id === console.id);
    expect(afterPlayer?.hardwareProductionLines?.length).toBe(lineCount + 1);
    expect(afterConsole?.month.production).toBe(productionBefore + 100_000);
    const maintenance = (afterPlayer?.hardwareProductionLines ?? []).reduce(
      (sum, line) => sum + getHardwareProductionLineMaintenanceCost(line.capacity, line.builtIndex ?? 0),
      0,
    );
    expect(afterPlayer?.month.costs.productionLine).toBeCloseTo(
      getHardwareProductionLineOpenCost(100_000, 1) + maintenance,
      5,
    );
  });

  it('pauses a production line without removing its capacity or fixed production obligation', () => {
    const session = new ManagementSession(37, 'atlantic');
    session.advanceMonth([]);
    const before = session.getHistory().snapshots[0];
    const player = before.companies.find((company) => company.id === 'atlantic');
    const line = (player?.hardwareProductionLines ?? []).find(
      (candidate) => candidate.assignedConsoleId && !candidate.paused,
    );
    const console = before.consoles.find(
      (candidate) => candidate.id === line?.assignedConsoleId && candidate.active,
    );
    expect(line).toBeDefined();
    expect(console).toBeDefined();
    if (!line || !console) return;
    const productionBefore = console.month.production;
    const result = session.advanceMonth([
      {
        type: 'manage-hardware-production-lines',
        operations: [{ action: 'pause', lineId: line.id }],
      },
    ]);
    expect(result.commandResults[0]?.ok).toBe(true);
    const afterPlayer = result.snapshot.companies.find((company) => company.id === 'atlantic');
    const afterConsole = result.snapshot.consoles.find((candidate) => candidate.id === console.id);
    expect(afterPlayer?.hardwareProductionLines?.find((item) => item.id === line.id)?.paused).toBe(
      true,
    );
    expect(afterConsole?.month.production).toBe(productionBefore - line.capacity);
  });

  it('formats legacy pre-1986 release dates correctly', () => {
    expect(dateLabel(-1)).toBe('1985年12月');
    expect(dateLabel(-12)).toBe('1985年1月');
    expect(dateLabel(-15)).toBe('1984年10月');
  });

  it('allows the same commands to be replayed deterministically for save data', () => {
    const first = new ManagementSession(37, 'globe');
    const second = new ManagementSession(37, 'globe');
    first.advanceMonth([]);
    second.advanceMonth([]);
    const snapshot = first.getHistory().snapshots[0];
    const plan = firstGamePlan(snapshot);
    const command: ManagementCommand = { type: 'start-game', ...plan };
    const firstResult = first.advanceMonth([command]);
    const secondResult = second.advanceMonth([command]);
    expect(JSON.stringify(firstResult.snapshot)).toBe(JSON.stringify(secondResult.snapshot));
    expect(firstResult.commandResults).toEqual(secondResult.commandResults);
  });

  it('can grow from a software house to a hardware maker under a simple strategy', () => {
    const session = new ManagementSession(37, 'globe');
    session.advanceMonth([]);
    const failures: string[] = [];
    let sawHardwareProject = false;

    for (let month = 1; month < SIMULATION_MONTHS; month += 1) {
      const history = session.getHistory();
      const current = history.snapshots[history.snapshots.length - 1];
      const commands = botCommands(current);
      if (
        current.companies.find((company) => company.id === 'globe')?.kind === 'software' &&
        commands.some((command) => command.type === 'start-console')
      ) {
        sawHardwareProject = true;
      }
      const result = session.advanceMonth(commands);
      for (const commandResult of result.commandResults) {
        if (!commandResult.ok) failures.push(`${result.snapshot.year}/${result.snapshot.month}: ${commandResult.message}`);
      }
    }

    expect(failures).toEqual([]);
    expect(sawHardwareProject).toBe(true);
    expect(session.isComplete).toBe(true);
    const final = session.getHistory().snapshots[SIMULATION_MONTHS - 1];
    const player = final.companies.find((company) => company.id === 'globe')!;
    expect(player.status).toBe('active');
    expect(player.kind).toBe('hardware');
    const ownConsoles = final.consoles.filter((console) => console.ownerId === 'globe');
    expect(ownConsoles.length).toBeGreaterThan(0);
    expect(ownConsoles.some((console) => console.lifetimeUnits > 1_000_000)).toBe(true);
  });

  it('reconfigures foreign trade channels and starts an FX hedge', () => {
    const session = new ManagementSession(37, 'globe');
    session.advanceMonth([]);
    const result = session.advanceMonth([
      { type: 'set-trade-policy', modes: { jp: 'subsidiary' }, hedgeFx: true },
    ]);
    expect(result.commandResults[0]?.ok).toBe(true);
    const player = result.snapshot.companies.find((company) => company.id === 'globe')!;
    expect(player.tradeModes.jp).toBe('subsidiary');
    expect(player.tradeModes.eu).toBe('closed');
    expect(player.fxHedgeMonths).toBe(11);
    expect(player.month.costs.trade).toBeGreaterThanOrEqual(11.5 - 0.001);
    expect(
      result.snapshot.events.some(
        (event) =>
          event.kind === 'market' &&
          event.companyId === 'globe' &&
          event.headline.includes('現地子会社'),
      ),
    ).toBe(true);
  });

  it('changes sourcing cost, speed, reliability and FX exposure in the console preview', () => {
    const session = new ManagementSession(37, 'globe');
    session.advanceMonth([]);
    const snapshot = session.getHistory().snapshots[0];
    const base: ConsolePlan = {
      name: 'テスト機',
      design: balancedDesign,
      price: 24_800,
      launchMarketing: 14,
      royaltyRate: 0.1,
    };
    const domestic = getPlayerConsolePreview(snapshot, 'globe', { ...base, sourcing: 'domestic' }, 1);
    const inhouse = getPlayerConsolePreview(snapshot, 'globe', { ...base, sourcing: 'inhouse' }, 1);
    const overseas = getPlayerConsolePreview(snapshot, 'globe', { ...base, sourcing: 'overseas' }, 1);
    expect(inhouse.bom).toBeLessThan(domestic.bom);
    expect(overseas.bom).toBeLessThan(inhouse.bom);
    expect(inhouse.totalBudget).toBeGreaterThan(domestic.totalBudget);
    expect(overseas.totalBudget).toBeLessThan(domestic.totalBudget);
    expect(inhouse.devMonths).toBeGreaterThan(domestic.devMonths);
    expect(overseas.devMonths).toBeLessThan(domestic.devMonths);
    expect(inhouse.specs.reliability).toBeGreaterThan(domestic.specs.reliability);
    expect(overseas.specs.reliability).toBeLessThan(domestic.specs.reliability);
    expect(inhouse.fxExposed).toBe(false);
    expect(overseas.fxExposed).toBe(true);
  });

  it('builds inventory from an explicit production plan and accounts for holding cost', () => {
    const sessionA = new ManagementSession(37, 'globe');
    sessionA.advanceMonth([]);
    const start = sessionA.getHistory().snapshots[0];
    const target = [...start.games]
      .filter((game) => game.ownerId === 'globe' && game.active)
      .sort((a, b) => b.lifetimeUnits - a.lifetimeUnits)[0];
    expect(target).toBeDefined();
    if (!target) return;
    const soldAuto = sessionA.advanceMonth([]).snapshot.games.find((game) => game.id === target.id)!;
    expect(soldAuto.month.units).toBeGreaterThan(0);

    const sessionB = new ManagementSession(37, 'globe');
    sessionB.advanceMonth([]);
    const plan = soldAuto.month.units + 100_000;
    const result = sessionB.advanceMonth([
      { type: 'set-production-plans', plans: [{ target: 'game', id: target.id, units: plan }] },
    ]);
    expect(result.commandResults[0]?.ok).toBe(true);
    const game = result.snapshot.games.find((item) => item.id === target.id)!;
    expect(game.month.units).toBe(soldAuto.month.units);
    expect(game.month.production).toBe(plan);
    expect(game.inventory).toBe(100_000);
    expect(game.month.inventoryEnd).toBe(100_000);
    const player = result.snapshot.companies.find((company) => company.id === 'globe')!;
    expect(player.month.costs.inventory).toBeGreaterThan(0);
  });

  it('can stop production with a zero plan, creating stockouts instead of sales', () => {
    const session = new ManagementSession(37, 'globe');
    session.advanceMonth([]);
    const start = session.getHistory().snapshots[0];
    const target = [...start.games]
      .filter((game) => game.ownerId === 'globe' && game.active)
      .sort((a, b) => b.lifetimeUnits - a.lifetimeUnits)[0];
    if (!target) return;
    const result = session.advanceMonth([
      { type: 'set-production-plans', plans: [{ target: 'game', id: target.id, units: 0 }] },
    ]);
    expect(result.commandResults[0]?.ok).toBe(true);
    const game = result.snapshot.games.find((item) => item.id === target.id)!;
    expect(game.month.units).toBe(0);
    expect(game.month.production).toBe(0);
    expect(game.month.stockoutUnits).toBeGreaterThan(0);
    expect(game.inventory).toBe(0);
  });

  it('applies difficulty modifiers to player starting funds and overhead', () => {
    const cashFor = (difficulty: 'easy' | 'normal' | 'hard') => {
      const session = new ManagementSession(37, 'globe', difficulty);
      return session
        .advanceMonth([])
        .snapshot.companies.find((company) => company.id === 'globe')!.cash;
    };
    const easy = cashFor('easy');
    const normal = cashFor('normal');
    const hard = cashFor('hard');
    expect(easy).toBeGreaterThan(normal);
    expect(normal).toBeGreaterThan(hard);
  });

  it('runs a room month with commands for two human companies', () => {
    const session = new ManagementSession(37, ['globe', 'kowa']);
    session.advanceRoomMonth({});
    const snapshot = session.getHistory().snapshots[0];
    const platform = snapshot.consoles
      .filter((console) => console.active)
      .sort((a, b) => installedTotal(snapshot, b.id) - installedTotal(snapshot, a.id))[0];
    const globeCommand: ManagementCommand = {
      type: 'start-game',
      genre: 'action',
      scale: 'medium',
      platformId: platform.id,
      title: '連携テストA',
      marketingLevel: 'normal',
      price: 5_800,
    };
    const kowaCommand: ManagementCommand = {
      type: 'start-game',
      genre: 'family',
      scale: 'medium',
      platformId: platform.id,
      title: '連携テストB',
      marketingLevel: 'normal',
      price: 5_800,
    };
    const result = session.advanceRoomMonth({ globe: [globeCommand], kowa: [kowaCommand] });
    expect(result.resultsByPlayer.globe[0]?.ok).toBe(true);
    expect(result.resultsByPlayer.kowa[0]?.ok).toBe(true);
    expect(
      result.snapshot.gameProjects.some(
        (project) => project.ownerId === 'globe' && project.title === '連携テストA',
      ),
    ).toBe(true);
    expect(
      result.snapshot.gameProjects.some(
        (project) => project.ownerId === 'kowa' && project.title === '連携テストB',
      ),
    ).toBe(true);
  });
  it('adds and removes a development line and applies its specialty to previews', () => {
    const session = new ManagementSession(37, 'globe');
    session.advanceMonth([]);
    const first = session.getHistory().snapshots[0];
    const globe = first.companies.find((company) => company.id === 'globe')!;
    const initialLines = globe.developmentLines ?? [];
    expect(initialLines).toHaveLength(globe.devSlots);
    expect(
      first.gameProjects.some((project) => project.ownerId === 'globe' && project.lineId),
    ).toBe(true);
    const idleLine = initialLines.find(
      (line) =>
        !first.gameProjects.some(
          (project) =>
            project.ownerId === 'globe' && project.status === 'active' && project.lineId === line.id,
        ),
    );
    expect(idleLine).toBeDefined();
    const preview = getPlayerGamePreview(
      first,
      'globe',
      { ...firstGamePlan(first), lineId: idleLine!.id },
      1,
    );
    expect(preview.ok).toBe(true);
    expect(preview.lineId).toBe(idleLine!.id);
    expect(preview.lineBonus).not.toBe(0);

    const beforeIds = new Set(initialLines.map((line) => line.id));
    const addResult = session.advanceMonth([
      { type: 'manage-development-lines', operation: { action: 'add', specialty: 'rpg' } },
    ]);
    expect(addResult.commandResults[0]?.ok).toBe(true);
    const addedCompany = addResult.snapshot.companies.find((company) => company.id === 'globe')!;
    expect(addedCompany.developmentLines).toHaveLength(initialLines.length + 1);
    expect(addedCompany.devSlots).toBe(initialLines.length + 1);
    expect(addedCompany.month.costs.organization).toBeCloseTo(8, 5);
    const addedLine = addedCompany.developmentLines!.find((line) => !beforeIds.has(line.id));
    expect(addedLine).toBeDefined();

    const removeResult = session.advanceMonth([
      {
        type: 'manage-development-lines',
        operation: { action: 'remove', lineId: addedLine!.id },
      },
    ]);
    expect(removeResult.commandResults[0]?.ok).toBe(true);
    const removedCompany = removeResult.snapshot.companies.find((company) => company.id === 'globe')!;
    expect(removedCompany.developmentLines).toHaveLength(initialLines.length);
    expect(removedCompany.month.costs.organization).toBeCloseTo(1.5, 5);
    expect(removedCompany.developmentLines!.some((line) => line.id === addedLine!.id)).toBe(false);
  });

  it('makes a manual first print binding, while auto print follows demand', () => {
    const manual = runFirstGameWithOptions({ initialPrint: 0 });
    const auto = runFirstGameWithOptions({});
    expect(manual.startResult.commandResults[0]?.ok).toBe(true);
    expect(auto.startResult.commandResults[0]?.ok).toBe(true);
    expect(manual.game).toBeDefined();
    expect(auto.game).toBeDefined();
    expect(manual.game!.initialPrint).toBe(0);
    expect(auto.game!.initialPrint).toBeNull();
    expect(manual.game!.month.units).toBe(0);
    expect(manual.game!.month.stockoutUnits).toBeGreaterThan(0);
    expect(auto.game!.month.units).toBeGreaterThan(0);
  });

  it('charges per-title localization and drops foreign markets set to skip', () => {
    const localized = runFirstGameWithOptions({
      markets: { jp: 'localized', eu: 'localized' },
    });
    expect(localized.preview.localizationCost).toBeGreaterThan(0);
    const localizedCompany = localized.startResult.snapshot.companies.find(
      (company) => company.id === 'globe',
    )!;
    expect(localizedCompany.month.costs.localization).toBeCloseTo(
      localized.preview.localizationCost ?? 0,
      5,
    );

    const skipped = runFirstGameWithOptions({ markets: { jp: 'skip', eu: 'skip' } });
    expect(skipped.preview.localizationCost).toBe(0);
    expect(skipped.game).toBeDefined();
    expect(skipped.game!.month.salesByMarket.jp).toBe(0);
    expect(skipped.game!.month.salesByMarket.eu).toBe(0);
    expect(skipped.game!.month.salesByMarket.na).toBeGreaterThan(0);
  });

  it('joins a rival new console explicitly while retaining a development line', () => {
    const session = new ManagementSession(37, 'globe');
    for (let month = 0; month < 12; month += 1) session.advanceMonth([]);
    const before = session.getHistory().snapshots[11];
    const rivalProject = before.consoleProjects.find(
      (project) =>
        project.status === 'active' &&
        project.ownerId !== 'globe' &&
        project.rumorSent &&
        project.targetLaunchIndex - 12 > 0 &&
        project.targetLaunchIndex - 12 <= 18,
    );
    expect(rivalProject).toBeDefined();
    const result = session.advanceMonth([
      {
        type: 'join-console-project',
        projectId: rivalProject!.id,
        genre: 'action',
      },
    ]);
    expect(result.commandResults[0]?.ok).toBe(true);
    const joined = result.snapshot.gameProjects.find(
      (project) =>
        project.ownerId === 'globe' &&
        project.isLaunchTitle &&
        project.platformId === rivalProject!.consoleId,
    );
    expect(joined).toBeDefined();
    expect(joined?.funderId).toBe(rivalProject!.ownerId);
    expect(joined?.lineId).toBeDefined();
  });
  it('unlocks newer media years for console designs', () => {
    const session = new ManagementSession(37, 'globe');
    session.advanceMonth([]);
    const snapshot = session.getHistory().snapshots[0];
    const plan = {
      name: '解禁テスト機',
      design: balancedDesign,
      price: 24_800,
      launchMarketing: 14,
      royaltyRate: 0.1,
    };
    const previewFor = (media: ConsoleDesign['media']) =>
      getPlayerConsolePreview(snapshot, 'globe', { ...plan, design: { ...balancedDesign, media } }, 1);
    expect(previewFor('cartridge').reason ?? '').not.toContain('解禁');
    expect(previewFor('cd2x').reason ?? '').toContain('1991年');
    expect(previewFor('dvd').reason ?? '').toContain('1999年');
  });

  it('does not force a human company into rival new-console support titles', () => {
    const session = new ManagementSession(37, 'kowa');
    let sawRivalProjectWhileActive = false;
    for (let month = 0; month < 80; month += 1) {
      const result = session.advanceMonth([]);
      if (
        result.snapshot.consoleProjects.some(
          (project) => project.ownerId !== 'kowa' && project.status === 'active',
        ) &&
        result.snapshot.companies.find((company) => company.id === 'kowa')?.status === 'active'
      ) {
        sawRivalProjectWhileActive = true;
      }
      expect(
        result.snapshot.gameProjects.some(
          (project) => project.ownerId === 'kowa' && project.funderId !== undefined,
        ),
      ).toBe(false);
    }
    expect(sawRivalProjectWhileActive).toBe(true);
  });
  it('lets the player borrow and repay explicitly and charges interest on the balance', () => {
    const session = new ManagementSession(37, 'globe');
    const opening = session.advanceMonth([]).snapshot;
    const openingCompany = opening.companies.find((company) => company.id === 'globe')!;
    expect(openingCompany.creditLine - openingCompany.debt).toBeGreaterThan(20);

    const borrowed = session.advanceMonth([
      { type: 'bank-transaction', action: 'borrow', amount: 20 },
    ]);
    expect(borrowed.commandResults[0]?.ok).toBe(true);
    const afterBorrow = borrowed.snapshot.companies.find((company) => company.id === 'globe')!;
    expect(afterBorrow.debt).toBeCloseTo(openingCompany.debt + 20, 6);
    expect(afterBorrow.cash).toBeCloseTo(
      openingCompany.cash + 20 + afterBorrow.month.netProfit,
      6,
    );
    expect(afterBorrow.month.costs.interest).toBeCloseTo((openingCompany.debt + 20) * BANK_INTEREST_RATE_MONTHLY, 6);

    const repaid = session.advanceMonth([
      { type: 'bank-transaction', action: 'repay', amount: 5 },
    ]);
    expect(repaid.commandResults[0]?.ok).toBe(true);
    const afterRepay = repaid.snapshot.companies.find((company) => company.id === 'globe')!;
    expect(afterRepay.debt).toBeCloseTo(afterBorrow.debt - 5, 6);
    expect(afterRepay.cash).toBeCloseTo(afterBorrow.cash - 5 + afterRepay.month.netProfit, 6);
    expect(afterRepay.month.costs.interest).toBeCloseTo((afterBorrow.debt - 5) * BANK_INTEREST_RATE_MONTHLY, 6);

    const invalid = session.advanceMonth([
      {
        type: 'bank-transaction',
        action: 'borrow',
        amount: afterRepay.creditLine - afterRepay.debt + 1,
      },
      { type: 'bank-transaction', action: 'repay', amount: afterRepay.debt + 1 },
    ]);
    expect(invalid.commandResults[0]?.ok).toBe(false);
    expect(invalid.commandResults[0]?.message).toContain('借入余力');
    expect(invalid.commandResults[1]?.ok).toBe(false);
    expect(invalid.commandResults[1]?.message).toContain('借入残高');
  });
  it('blocks new borrowing while firm value is negative and reflects it in bank status', () => {
    const session = new ManagementSession(37, 'globe');
    session.advanceMonth([]);
    const state = (session as unknown as { state: MonthSnapshot }).state;
    const company = state.companies.find((candidate) => candidate.id === 'globe')!;
    company.firmValue = -1;
    const status = getBankStatus(company);
    expect(status.canBorrow).toBe(false);
    expect(status.availableCredit).toBe(0);
    const result = session.advanceMonth([
      { type: 'bank-transaction', action: 'borrow', amount: 1 },
    ]);
    expect(result.commandResults[0]?.ok).toBe(false);
    expect(result.commandResults[0]?.message).toContain('企業価値');
    expect(
      result.snapshot.companies.find((candidate) => candidate.id === 'globe')?.debt,
    ).not.toBeGreaterThan(company.debt + 0.0001);
  });

  it('goes bankrupt at zero cash without automatic borrowing', () => {
    const session = new ManagementSession(37, 'globe');
    session.advanceMonth([]);
    const state = (session as unknown as { state: MonthSnapshot }).state;
    const company = state.companies.find((candidate) => candidate.id === 'globe')!;
    for (const game of state.games) {
      if (game.ownerId === company.id) game.active = false;
    }
    for (const project of state.gameProjects) {
      if (project.ownerId === company.id) project.status = 'cancelled';
    }
    company.cash = -1;
    company.firmValue = 100;
    company.creditLine = 1_000;
    company.debt = 0;
    const result = session.advanceMonth([]);
    const after = result.snapshot.companies.find((candidate) => candidate.id === 'globe')!;
    expect(after.status).toBe('bankrupt');
    expect(after.cash).toBe(0);
    expect(after.debt).toBe(0);
  });

  it('goes bankrupt when month-end cash lands exactly at zero', () => {
    const session = new ManagementSession(37, 'globe');
    session.advanceMonth([]);
    const state = (session as unknown as { state: MonthSnapshot }).state;
    const company = state.companies.find((candidate) => candidate.id === 'globe')!;
    for (const game of state.games) {
      if (game.ownerId === company.id) game.active = false;
    }
    for (const project of state.gameProjects) {
      if (project.ownerId === company.id) project.status = 'cancelled';
    }
    company.cash = 0;
    company.firmValue = 100;
    company.debt = 0;
    company.sgaModifier = 0;
    const result = session.advanceMonth([]);
    const after = result.snapshot.companies.find((candidate) => candidate.id === 'globe')!;
    expect(after.month.netProfit).toBe(0);
    expect(after.status).toBe('bankrupt');
    expect(after.cash).toBe(0);
  });

  it('ports a released original title to another platform and launches a separate game', () => {
    const session = new ManagementSession(37, 'globe');
    const opening = session.advanceMonth([]).snapshot;
    const sources = getPortSourceGames(opening, 'globe');
    expect(sources.length).toBeGreaterThan(0);
    const source = sources[0];
    const targets = getAvailablePortConsoles(opening, 'globe', source.id);
    expect(targets.length).toBeGreaterThan(0);
    const target = targets[0];
    const plan = {
      sourceGameId: source.id,
      platformId: target.id,
      marketingLevel: 'normal' as const,
      initialPrint: 'auto' as const,
    };
    const preview = getPlayerPortPreview(opening, 'globe', plan, 1);
    expect(preview.ok).toBe(true);
    expect(preview.title).toBe(source.title);
    expect(preview.sourcePlatformId).toBe(source.platformId);
    expect(preview.platformId).toBe(target.id);

    const result = session.advanceMonth([{ type: 'port-game', ...plan }]);
    expect(result.commandResults[0]?.ok).toBe(true);
    const project = result.snapshot.gameProjects.find(
      (candidate) => candidate.ownerId === 'globe' && candidate.isPort,
    );
    expect(project).toBeDefined();
    expect(project?.title).toBe(source.title);
    expect(project?.platformId).toBe(target.id);
    expect(project?.isSequel).toBe(false);
    expect(project?.portedFromGameId).toBe(source.id);
    expect(project?.ipId).toBe(source.ipId);
    expect(project?.totalBudget).toBe(preview.totalBudget);
    expect(project?.quality).toBe(preview.qualityExpectation);

    const duplicate = getPlayerPortPreview(result.snapshot, 'globe', plan, 2);
    expect(duplicate.ok).toBe(false);
    expect(
      getAvailablePortConsoles(result.snapshot, 'globe', source.id).some(
        (console) => console.id === target.id,
      ),
    ).toBe(false);

    for (let month = session.resolvedMonths; month <= preview.releaseIndex; month += 1) {
      session.advanceMonth([]);
    }
    const released = session.getHistory().snapshots[preview.releaseIndex];
    const portGame = released.games.find(
      (game) =>
        game.ownerId === 'globe' &&
        game.isPort &&
        game.portedFromGameId === source.id &&
        game.platformId === target.id,
    );
    expect(portGame).toBeDefined();
    expect(portGame?.title).toBe(source.title);
    expect(portGame?.quality).toBe(preview.qualityExpectation);
    expect(released.games.find((game) => game.id === source.id)?.active).toBe(true);
    expect(
      released.events.some(
        (event) => event.kind === 'port_release' && event.headline.includes(source.title),
      ),
    ).toBe(true);
  });

  it('lets a hardware player sign an exclusive popular-IP contract', () => {
    const session = new ManagementSession(37, 'atlantic');
    let opportunity:
      | {
          ipId: string;
          platformId: string;
          method: 'funding' | 'royalty' | 'equity';
        }
      | undefined;
    for (let month = 1; month < 120 && !opportunity; month += 1) {
      const result = session.advanceMonth([]);
      const snapshot = result.snapshot;
      const player = snapshot.companies.find((company) => company.id === 'atlantic');
      if (!player) break;
      const consoles = snapshot.consoles.filter(
        (console) => console.active && console.ownerId === 'atlantic',
      );
      for (const franchise of getFranchiseList(snapshot)) {
        if (franchise.ownerId === 'atlantic') continue;
        for (const console of consoles) {
          const quote = getPlatformDealQuote(
            snapshot,
            'atlantic',
            console.id,
            franchise.ownerId,
            franchise.ipId,
            1,
          );
          if (!quote) continue;
          const method: 'funding' | 'royalty' | 'equity' | undefined = quote.royaltyAvailable
            ? 'royalty'
            : player.cash >= quote.funding
              ? 'funding'
              : quote.equityAvailable && player.cash >= quote.equityInvestment
                ? 'equity'
                : undefined;
          if (method) {
            opportunity = { ipId: franchise.ipId, platformId: console.id, method };
            break;
          }
        }
        if (opportunity) break;
      }
    }

    expect(opportunity).toBeDefined();
    const result = session.advanceMonth([
      {
        type: 'sign-platform-contract',
        ipId: opportunity!.ipId,
        platformId: opportunity!.platformId,
        method: opportunity!.method,
        installments: 1,
      },
    ]);
    const commandResult = result.commandResults.find(
      (candidate) => candidate.type === 'sign-platform-contract',
    );
    expect(commandResult?.ok).toBe(true);
    const latest = session.getHistory().snapshots.at(-1)!;
    expect(
      latest.platformContracts.some(
        (contract) =>
          contract.hardwareCompanyId === 'atlantic' &&
          contract.softwareCompanyId !== 'atlantic' &&
          contract.installmentsRemaining === 1 &&
          contract.platformId === opportunity!.platformId,
      ),
    ).toBe(true);
  });

  it('receives and accepts a COM hardware platform-contract offer', () => {
    const session = new ManagementSession(37, 'globe');
    session.advanceMonth([]);
    let offer:
      | {
          id: string;
          ipId: string;
          hardwareCompanyId: string;
        }
      | undefined;
    for (let month = 1; month < 300 && !offer; month += 1) {
      const snapshot = session.getHistory().snapshots.at(-1)!;
      const commands = botCommands(snapshot).filter((command) =>
        [
          'start-game',
          'port-game',
          'set-trade-policy',
          'bank-transaction',
          'manage-development-lines',
        ].includes(command.type),
      );
      const result = session.advanceMonth(commands);
      const incoming = result.snapshot.platformOffers.find(
        (candidate) => candidate.softwareCompanyId === 'globe',
      );
      if (incoming) {
        offer = {
          id: incoming.id,
          ipId: incoming.ipId,
          hardwareCompanyId: incoming.hardwareCompanyId,
        };
      }
    }

    expect(offer).toBeDefined();
    const result = session.advanceMonth([
      { type: 'respond-platform-offer', offerId: offer!.id, accept: true },
    ]);
    const commandResult = result.commandResults.find(
      (candidate) => candidate.type === 'respond-platform-offer',
    );
    expect(commandResult?.ok).toBe(true);
    const latest = session.getHistory().snapshots.at(-1)!;
    expect(
      latest.platformContracts.some(
        (contract) =>
          contract.softwareCompanyId === 'globe' &&
          contract.hardwareCompanyId === offer!.hardwareCompanyId &&
          contract.ipId === offer!.ipId,
      ),
    ).toBe(true);
    expect(latest.platformOffers.some((candidate) => candidate.ipId === offer!.ipId)).toBe(false);
  });

  it('requires route-connected markets before opening a far market', () => {
    const session = new ManagementSession(37, 'kowa');
    session.advanceMonth([]);
    const blocked = session.advanceMonth([
      { type: 'set-trade-policy', modes: { eu: 'export' } },
    ]);
    const blockedResult = blocked.commandResults.find(
      (candidate) => candidate.type === 'set-trade-policy',
    );
    expect(blockedResult?.ok).toBe(false);
    expect(blockedResult?.message).toContain('北米');

    const northAmerica = session.advanceMonth([
      { type: 'set-trade-policy', modes: { na: 'export' } },
    ]);
    expect(
      northAmerica.commandResults.find((candidate) => candidate.type === 'set-trade-policy')
        ?.ok,
    ).toBe(true);

    const europe = session.advanceMonth([
      { type: 'set-trade-policy', modes: { eu: 'export' } },
    ]);
    expect(
      europe.commandResults.find((candidate) => candidate.type === 'set-trade-policy')?.ok,
    ).toBe(true);
  });

  it('defaults locked foreign markets to no localization and entered markets to localized', () => {
    const tradeModes = Object.fromEntries(
      MARKET_IDS.map((market) => [market, 'closed']),
    ) as CompanyState['tradeModes'];
    tradeModes.na = 'subsidiary';
    const defaults = getDefaultGameMarkets({ tradeModes }, ['na', 'eu', 'china']);
    expect(defaults.na).toBe('localized');
    expect(defaults.eu).toBe('export');
    expect(defaults.china).toBe('export');
  });
});
