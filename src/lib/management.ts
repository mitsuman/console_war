import {
  COMPANY_SEEDS,
  GENRES,
  MARKETS,
  MEDIA_PARTS,
  isMediaAvailable,
} from '../sim/data';
import {
  BANK_INTEREST_RATE_MONTHLY,
  getFranchiseList,
  ManagementSession,
  getAvailablePortConsoles,
  getPlayerConsolePreview,
  getPlayerGamePreview,
  getPortSourceGames,
  getSequelChoices,
  getSuggestedConsoleName,
} from '../sim/engine';
import { SIMULATION_MONTHS, dateLabel, yearOf } from '../sim/time';
import type {
  CompanyState,
  ConsoleProjectState,
  ConsoleState,
  DevelopmentLineState,
  GameState,
  History,
  ManagementCommand,
  ManagementDifficulty,
  MarketId,
  MarketLaunchMode,
  MonthSnapshot,
  RoomMode,
} from '../sim/types';
import { TRADE_MODE_SPECS } from '../sim/trade';

export const MANAGEMENT_CAMPAIGN = '1986-2010';
export const MANAGEMENT_SAVE_SLOT_COUNT = 3;

export function managementSaveSlotKey(slot: number): string {
  return `disc-wars-199x-management-save-v2-${slot}`;
}

export type ManagementTab = 'office' | 'projects' | 'trade' | 'finance' | 'market';
export type ManagementActionKind =
  | 'game'
  | 'console'
  | 'price'
  | 'promo'
  | 'trade'
  | 'production'
  | 'hardware-production'
  | 'platform-contract'
  | 'platform-offer'
  | 'lines'
  | 'console-join'
  | 'bank'
  | 'port';

export const MANAGEMENT_DIFFICULTY_LABELS: Record<ManagementDifficulty, string> = {
  easy: '容易',
  normal: '標準',
  hard: '厳しい',
};

export interface SavedManagementGame {
  version: 2;
  kind: 'solo';
  /** 1986–2010版のキャンペーン識別子。8年間版のセーブとは互換性がない。 */
  campaign: string;
  seed: number;
  companyId: string;
  difficulty: ManagementDifficulty;
  commandsLog: ManagementCommand[][];
  queued: ManagementCommand[];
  savedAt: number;
}

export interface ManagementSaveSlot {
  slot: number;
  save: SavedManagementGame;
}

export const ROOM_HOTSEAT_SAVE_KEY = 'disc-wars-199x-room-hotseat-v1';

export interface SavedRoomGame {
  version: 2;
  kind: 'room';
  campaign: string;
  roomMode: RoomMode;
  seed: number;
  companyIds: string[];
  difficulty: ManagementDifficulty;
  /** 完了した各月の、全プレイヤー分のコマンド。 */
  plansLog: Array<Record<string, ManagementCommand[]>>;
  /** 現在の月にすでに提出された計画。 */
  pendingPlans: Record<string, ManagementCommand[]>;
  /** 次に行動する席。 */
  seatIndex: number;
  savedAt: number;
}

export const MANAGEMENT_ROOM_MODES: Record<RoomMode, string> = {
  hotseat: 'ホットシート',
  relay: '非同期リレー',
};

export interface ManagementCompanyInfo {
  id: string;
  name: string;
  shortName: string;
  color: string;
  homeName: string;
  difficulty: string;
  difficultyTone: 'easy' | 'normal' | 'hard' | 'brutal';
  outline: string;
}

const PICK_NOTES: Record<
  string,
  Pick<ManagementCompanyInfo, 'difficulty' | 'difficultyTone' | 'outline'>
> = {
  globe: {
    difficulty: 'おすすめ',
    difficultyTone: 'easy',
    outline: '北米発のヒットメーカー。軍資金と開発力のバランスが良く、初めての経営に。',
  },
  kowa: {
    difficulty: '標準',
    difficultyTone: 'normal',
    outline: '玩具とキャラクターIPが武器。国内の販売網が強く、堅実に積み上げる。',
  },
  union: {
    difficulty: '難しい',
    difficultyTone: 'hard',
    outline: '西欧州スポーツゲームの専門商社。資本と開発力は薄いが、西欧州の販路が武器。',
  },
  stardust: {
    difficulty: '挑戦',
    difficultyTone: 'brutal',
    outline: '小さなRPGスタジオ。資金は乏しいが開発力は随一。一発のヒットで逆転を狙う。',
  },
};

export const MANAGEMENT_GENRE_NAMES: Record<string, string> = Object.fromEntries(
  Object.values(GENRES).map((genre) => [genre.id, genre.name]),
);

export const MANAGEMENT_SCALE_LABELS = {
  small: '小品',
  medium: '中堅',
  large: '大作',
} as const;

export const MANAGEMENT_MARKETING_LABELS = {
  low: '控えめ',
  normal: '標準',
  high: '強気',
} as const;

export const MANAGEMENT_PROMOTION_LABELS = {
  light: '追加販促 1.5億円',
  standard: '追加販促 3.0億円',
  heavy: '追加販促 6.0億円',
} as const;

export const MANAGEMENT_PROMOTION_COST = {
  light: 1.5,
  standard: 3,
  heavy: 6,
} as const;

export const MANAGEMENT_ROYALTY_OPTIONS = [0.08, 0.1, 0.12, 0.15] as const;
export const MANAGEMENT_LAUNCH_MARKETING_OPTIONS = [6, 14, 24] as const;

export const MANAGEMENT_COMPANIES: ManagementCompanyInfo[] = COMPANY_SEEDS.filter(
  (seed) => seed.kind === 'software' && seed.playable === true,
).map((seed) => ({
  id: seed.id,
  name: seed.name,
  shortName: seed.shortName,
  color: seed.color,
  homeName: MARKETS[seed.home].name,
  ...PICK_NOTES[seed.id],
}));

export function getManagementCompanyInfo(companyId: string): ManagementCompanyInfo | undefined {
  return MANAGEMENT_COMPANIES.find((company) => company.id === companyId);
}

/** 新作・移植の販売方法の初期値。未進出の海外市場は現地化しない（コスト0）。 */
export function getDefaultGameMarkets(
  company: Pick<CompanyState, 'tradeModes'> | undefined,
  markets: MarketId[],
): Partial<Record<MarketId, MarketLaunchMode>> {
  return Object.fromEntries(
    markets.map((market) => [
      market,
      company && company.tradeModes[market] !== 'closed' ? 'localized' : 'export',
    ]),
  );
}

export function platformName(snapshot: MonthSnapshot, platformId: string): string {
  return (
    snapshot.consoles.find((console) => console.id === platformId)?.name ??
    snapshot.consoleProjects.find((project) => project.consoleId === platformId)?.name ??
    '不明なハード'
  );
}

export function findPlayer(snapshot: MonthSnapshot, playerId: string): CompanyState | undefined {
  return snapshot.companies.find((company) => company.id === playerId);
}

export function describeCommand(
  command: ManagementCommand,
  snapshot: MonthSnapshot,
  playerId?: string,
): { label: string; detail: string } {
  switch (command.type) {
    case 'start-game': {
      const platform = platformName(snapshot, command.platformId);
      const sequel = command.sequelIpId
        ? playerId
          ? getSequelChoices(snapshot, playerId, command.genre, snapshot.index + 1).find(
              (candidate) => candidate.ipId === command.sequelIpId,
            )
          : undefined
        : undefined;
      const displayTitle = command.sequelIpId
        ? sequel
          ? `続編「${sequel.nextTitle}」`
          : `続編（${MANAGEMENT_GENRE_NAMES[command.genre]}）`
        : `「${command.title || '無題'}」`;
      const player = playerId ? findPlayer(snapshot, playerId) : undefined;
      const line = command.lineId
        ? player?.developmentLines?.find((candidate) => candidate.id === command.lineId)
        : undefined;
      const print =
        typeof command.initialPrint === 'number'
          ? ` / 初回${(command.initialPrint / 10_000).toFixed(0)}万本`
          : command.initialPrint === 'auto'
            ? ' / 初回プレス自動'
            : '';
      return {
        label: '新作ソフトを企画',
        detail: `${displayTitle} / ${platform}${line ? ` / ${line.name}` : ''} / ${MANAGEMENT_SCALE_LABELS[command.scale]} / ${MANAGEMENT_MARKETING_LABELS[command.marketingLevel]}${print}`,
      };
    }
    case 'start-console':
      return {
        label: 'ハードを開発',
        detail: `「${command.name || '無題'}」 / ${MEDIA_PARTS[command.design.media].label} / ${command.price.toLocaleString('ja-JP')}円`,
      };
    case 'cut-console-price': {
      const console = snapshot.consoles.find((item) => item.id === command.consoleId);
      return {
        label: '本体を値下げ',
        detail: `「${console?.name ?? '自社ハード'}」を${command.newPrice.toLocaleString('ja-JP')}円へ`,
      };
    }
    case 'promote-game': {
      const game = snapshot.games.find((item) => item.id === command.gameId);
      return {
        label: '追加販促',
        detail: `「${game?.title ?? '自社タイトル'}」 / ${MANAGEMENT_PROMOTION_LABELS[command.tier]}`,
      };
    }
    case 'set-game-price': {
      const game = snapshot.games.find((item) => item.id === command.gameId);
      return {
        label: 'ソフト価格を調整',
        detail: `「${game?.title ?? '自社タイトル'}」を${command.newPrice.toLocaleString('ja-JP')}円へ`,
      };
    }
    case 'set-console-price': {
      const console = snapshot.consoles.find((item) => item.id === command.consoleId);
      return {
        label: 'ハード価格を調整',
        detail: `「${console?.name ?? '自社ハード'}」を${command.newPrice.toLocaleString('ja-JP')}円へ`,
      };
    }
    case 'set-game-marketing': {
      const game = snapshot.games.find((item) => item.id === command.gameId);
      return {
        label: '広告費を調整',
        detail: `「${game?.title ?? '自社タイトル'}」に追加広告費 ${command.amount.toFixed(1)}億円`,
      };
    }
    case 'set-console-marketing': {
      const console = snapshot.consoles.find((item) => item.id === command.consoleId);
      return {
        label: '広告費を調整',
        detail: `「${console?.name ?? '自社ハード'}」の月額広告費 ${command.monthlyBudget.toFixed(1)}億円`,
      };
    }
    case 'set-trade-policy': {
      const parts = Object.entries(command.modes ?? {})
        .filter(([, mode]) => mode !== undefined)
        .map(([market, mode]) => `${MARKETS[market as keyof typeof MARKETS].name}:${TRADE_MODE_SPECS[mode!].label}`);
      if (command.hedgeFx) parts.push('為替ヘッジ');
      return {
        label: '海外販路・為替',
        detail: parts.length > 0 ? parts.join(' / ') : '変更なし',
      };
    }
    case 'respond-platform-offer':
      return {
        label: '契約提案',
        detail: command.accept ? '独占契約を受諾' : '独占契約を拒否',
      };
    case 'sign-platform-contract': {
      const franchise = getFranchiseList(snapshot).find(
        (item) => item.ipId === command.ipId,
      );
      const method =
        command.method === 'funding'
          ? '資金援助'
          : command.method === 'royalty'
            ? 'ロイヤリティ優遇'
            : '資本提携';
      return {
        label: '販売契約',
        detail: `「${franchise?.ipTitle ?? command.ipId}」次${command.installments}作 / ${method}`,
      };
    }
    case 'manage-hardware-production-lines': {
      const added = command.operations.filter((operation) => operation.action === 'add');
      const changed = command.operations.length - added.length;
      const capacities = added
        .map((operation) => (operation.action === 'add' ? operation.capacity : 0))
        .filter((capacity) => capacity > 0)
        .map((capacity) => `${(capacity / 10_000).toFixed(0)}万台`);
      const parts = [];
      if (capacities.length > 0) parts.push(`ライン${capacities.join('・')}を開設`);
      if (changed > 0) parts.push(`割当・休止${changed}件`);
      return {
        label: '生産ライン',
        detail: parts.length > 0 ? parts.join(' / ') : '生産ラインを更新',
      };
    }
    case 'manage-development-lines':
      return {
        label: '開発ラインを増減',
        detail:
          command.operation.action === 'add'
            ? `${GENRES[command.operation.specialty].name}専門の新ラインを新設`
            : command.operation.action === 'remove'
              ? '開発ラインを1本閉鎖'
              : command.operation.action === 'add-hardware'
                ? 'ハード開発ラインを開設'
                : 'ハード開発ラインを閉鎖',
      };
    case 'join-console-project': {
      const project = snapshot.consoleProjects.find(
        (candidate) => candidate.id === command.projectId,
      );
      return {
        label: '新機種に参加',
        detail: `「${project?.name ?? '新機種'}」向けローンチタイトル（${GENRES[command.genre].name}）`,
      };
    }
    case 'bank-transaction':
      return {
        label: command.action === 'borrow' ? '銀行借入' : '銀行返済',
        detail: `${command.amount.toFixed(1)}億円`,
      };
    case 'port-game': {
      const source = snapshot.games.find((game) => game.id === command.sourceGameId);
      return {
        label: '既存タイトルを移植',
        detail: `「${source?.title ?? '自社タイトル'}」 → ${platformName(snapshot, command.platformId)}`,
      };
    }
    case 'set-production-plans': {
      const parts = command.plans.slice(0, 3).map((plan) => {
        const label =
          plan.target === 'game'
            ? snapshot.games.find((item) => item.id === plan.id)?.title
            : snapshot.consoles.find((item) => item.id === plan.id)?.name;
        const amount = plan.units === null ? '自動' : `${(plan.units / 10_000).toFixed(1)}万`;
        return `${label ?? '製品'}：${amount}`;
      });
      if (command.plans.length > 3) parts.push(`ほか${command.plans.length - 3}品目`);
      return { label: '生産・在庫計画', detail: parts.join(' / ') };
    }
    default:
      return { label: '経営アクション', detail: '' };
  }
}

export interface ManagementPortCandidate {
  game: GameState;
  sourcePlatformName: string;
  targets: ConsoleState[];
}

/** UI用：移植元にできる自社オリジナルと、まだ移植していない発売中ハード。今月の計画分も除外する。 */
export function getPortCandidates(
  snapshot: MonthSnapshot,
  playerId: string,
  queued: ManagementCommand[],
): ManagementPortCandidate[] {
  const queuedTargets = new Set<string>();
  for (const command of queued) {
    if (command.type === 'port-game') {
      queuedTargets.add(`${command.sourceGameId}:${command.platformId}`);
    }
  }
  return getPortSourceGames(snapshot, playerId)
    .map((game) => ({
      game,
      sourcePlatformName: platformName(snapshot, game.platformId),
      targets: getAvailablePortConsoles(snapshot, playerId, game.id).filter(
        (console) => !queuedTargets.has(`${game.id}:${console.id}`),
      ),
    }))
    .filter((candidate) => candidate.targets.length > 0);
}

export interface ManagementBankStatus {
  /** いま新規に借り入れられる額。企業価値が負の間は0。 */
  availableCredit: number;
  /** 企業価値が0以上で、新規借入ができるか。 */
  canBorrow: boolean;
  maxRepayment: number;
  monthlyInterest: number;
}

/** 経営モードUI用：借入余力・返済可能額・月次利息。 */
export function getBankStatus(company: CompanyState): ManagementBankStatus {
  const canBorrow = company.firmValue >= 0;
  return {
    availableCredit: canBorrow ? Math.max(0, company.creditLine - company.debt) : 0,
    canBorrow,
    maxRepayment: Math.max(0, Math.min(company.debt, company.cash)),
    monthlyInterest: company.debt * BANK_INTEREST_RATE_MONTHLY,
  };
}

export function nextMonthLabel(snapshot: MonthSnapshot): string {
  return dateLabel(snapshot.index + 1);
}

export function currentMonthLabel(snapshot: MonthSnapshot): string {
  return dateLabel(snapshot.index);
}

export function getOwnOrganicMillionSellers(snapshot: MonthSnapshot, playerId: string): number {
  return snapshot.games.filter(
    (game) =>
      game.ownerId === playerId &&
      !game.isLegacy &&
      !game.isPort &&
      game.lifetimeUnits >= 1_000_000,
  ).length;
}

function isDifficulty(value: unknown): value is ManagementDifficulty {
  return value === 'easy' || value === 'normal' || value === 'hard';
}

function parseCommandSafe(command: unknown): command is ManagementCommand {
  return Boolean(command && typeof command === 'object' && 'type' in command);
}

function parseManagementSave(raw: unknown): SavedManagementGame | null {
  try {
    if (!raw || typeof raw !== 'object') return null;
    const parsed = raw as Record<string, unknown>;
    if (typeof parsed.seed !== 'number' || !Number.isFinite(parsed.seed)) return null;
    if (typeof parsed.companyId !== 'string') return null;
    if (!MANAGEMENT_COMPANIES.some((company) => company.id === parsed.companyId)) return null;
    if (!Array.isArray(parsed.commandsLog) || parsed.commandsLog.length === 0) return null;
    if (!parsed.commandsLog.every((month) => Array.isArray(month))) return null;
    if (!parsed.commandsLog.every((month) => month.every((command) => parseCommandSafe(command)))) {
      return null;
    }
    const queued = Array.isArray(parsed.queued)
      ? parsed.queued.filter((command) => parseCommandSafe(command))
      : [];
    const savedAt = typeof parsed.savedAt === 'number' ? parsed.savedAt : 0;
    if (parsed.version !== 2 || parsed.kind !== 'solo') return null;
    if (parsed.campaign !== MANAGEMENT_CAMPAIGN) return null;
    if (!isDifficulty(parsed.difficulty)) return null;
    return {
      version: 2,
      kind: 'solo',
      campaign: MANAGEMENT_CAMPAIGN,
      seed: parsed.seed,
      companyId: parsed.companyId,
      difficulty: parsed.difficulty,
      commandsLog: parsed.commandsLog as ManagementCommand[][],
      queued,
      savedAt,
    };
  } catch {
    return null;
  }
}

export function loadManagementSaveSlots(): ManagementSaveSlot[] {
  const slots: ManagementSaveSlot[] = [];
  for (let slot = 1; slot <= MANAGEMENT_SAVE_SLOT_COUNT; slot += 1) {
    try {
      const raw = window.localStorage.getItem(managementSaveSlotKey(slot));
      if (!raw) continue;
      const save = parseManagementSave(JSON.parse(raw));
      if (save) slots.push({ slot, save });
    } catch {
      // Skip corrupt slots without blocking other saves.
    }
  }
  return slots;
}

/** 8年間版（1994〜2001）のセーブが残っているか。新しい25年間版とは互換性がない。 */
export function hasObsoleteCampaignSaves(): boolean {
  try {
    if (window.localStorage.getItem('disc-wars-199x-management-v1')) return true;
    for (let slot = 1; slot <= MANAGEMENT_SAVE_SLOT_COUNT; slot += 1) {
      const raw = window.localStorage.getItem(managementSaveSlotKey(slot));
      if (!raw) continue;
      const parsed = JSON.parse(raw) as { campaign?: unknown };
      if (parsed.campaign !== MANAGEMENT_CAMPAIGN) return true;
    }
    const roomRaw = window.localStorage.getItem(ROOM_HOTSEAT_SAVE_KEY);
    if (roomRaw) {
      const parsed = JSON.parse(roomRaw) as { campaign?: unknown };
      if (parsed.campaign !== MANAGEMENT_CAMPAIGN) return true;
    }
  } catch {
    // Corrupt storage is handled as an ordinary load failure.
  }
  return false;
}

export function loadManagementSaveSlot(slot: number): SavedManagementGame | null {
  try {
    const raw = window.localStorage.getItem(managementSaveSlotKey(slot));
    if (!raw) return null;
    return parseManagementSave(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function writeManagementSave(slot: number, save: SavedManagementGame): void {
  try {
    window.localStorage.setItem(managementSaveSlotKey(slot), JSON.stringify(save));
  } catch {
    // A prototype can keep running even if browser storage is unavailable.
  }
}

export function clearManagementSave(slot: number): void {
  try {
    window.localStorage.removeItem(managementSaveSlotKey(slot));
  } catch {
    // Ignore storage failures.
  }
}

export interface RestoredManagementGame {
  session: ManagementSession;
  history: History;
  snapshot: MonthSnapshot;
  queued: ManagementCommand[];
}

export function restoreManagementGame(save: SavedManagementGame): RestoredManagementGame | null {
  try {
    if (!MANAGEMENT_COMPANIES.some((company) => company.id === save.companyId)) return null;
    const session = new ManagementSession(save.seed, save.companyId, save.difficulty);
    for (const commands of save.commandsLog) {
      session.advanceMonth(commands);
    }
    const history = session.getHistory();
    const snapshot = history.snapshots[history.snapshots.length - 1];
    const queued = save.queued.filter((command) => parseCommandSafe(command));
    return { session, history, snapshot, queued };
  } catch {
    return null;
  }
}

function isCommandRecord(value: unknown): value is Record<string, ManagementCommand[]> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return Object.values(value).every(
    (commands) => Array.isArray(commands) && commands.every((command) => parseCommandSafe(command)),
  );
}

export function parseSavedRoomGame(raw: unknown): SavedRoomGame | null {
  try {
    if (!raw || typeof raw !== 'object') return null;
    const parsed = raw as Record<string, unknown>;
    if (parsed.version !== 2 || parsed.kind !== 'room') return null;
    if (parsed.campaign !== MANAGEMENT_CAMPAIGN) return null;
    if (parsed.roomMode !== 'hotseat' && parsed.roomMode !== 'relay') return null;
    if (typeof parsed.seed !== 'number' || !Number.isFinite(parsed.seed)) return null;
    if (!Array.isArray(parsed.companyIds)) return null;
    const companyIds = parsed.companyIds.filter(
      (id): id is string => typeof id === 'string' && MANAGEMENT_COMPANIES.some((company) => company.id === id),
    );
    if (companyIds.length !== parsed.companyIds.length) return null;
    if (companyIds.length < 2 || companyIds.length > 4) return null;
    if (new Set(companyIds).size !== companyIds.length) return null;
    if (!isDifficulty(parsed.difficulty)) return null;
    if (!Array.isArray(parsed.plansLog) || parsed.plansLog.length === 0) return null;
    if (!parsed.plansLog.every((entry) => isCommandRecord(entry))) return null;
    if (!isCommandRecord(parsed.pendingPlans ?? {})) return null;
    const seatIndex = typeof parsed.seatIndex === 'number' ? Math.floor(parsed.seatIndex) : 0;
    if (seatIndex < 0 || seatIndex >= companyIds.length) return null;
    return {
      version: 2,
      kind: 'room',
      campaign: MANAGEMENT_CAMPAIGN,
      roomMode: parsed.roomMode,
      seed: parsed.seed,
      companyIds,
      difficulty: parsed.difficulty,
      plansLog: parsed.plansLog as Array<Record<string, ManagementCommand[]>>,
      pendingPlans: (parsed.pendingPlans ?? {}) as Record<string, ManagementCommand[]>,
      seatIndex,
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : 0,
    };
  } catch {
    return null;
  }
}

export function roomFileText(room: SavedRoomGame): string {
  return JSON.stringify(room, null, 2);
}

export function roomFileName(room: SavedRoomGame): string {
  const resolved = Math.min(SIMULATION_MONTHS - 1, Math.max(0, room.plansLog.length - 1));
  const monthTag = String(resolved + 1).padStart(2, '0');
  return `discwars-room-${room.seed}-m${monthTag}-seat${room.seatIndex + 1}.json`;
}

export function parseSavedRoomFile(text: string): SavedRoomGame | null {
  try {
    return parseSavedRoomGame(JSON.parse(text));
  } catch {
    return null;
  }
}

export function createRoomSave(input: {
  roomMode: RoomMode;
  seed: number;
  companyIds: string[];
  difficulty: ManagementDifficulty;
  plansLog: Array<Record<string, ManagementCommand[]>>;
  pendingPlans?: Record<string, ManagementCommand[]>;
  seatIndex: number;
}): SavedRoomGame {
  return {
    version: 2,
    kind: 'room',
    campaign: MANAGEMENT_CAMPAIGN,
    roomMode: input.roomMode,
    seed: input.seed,
    companyIds: input.companyIds.slice(),
    difficulty: input.difficulty,
    plansLog: input.plansLog.map((entry) => ({ ...entry })),
    pendingPlans: { ...(input.pendingPlans ?? {}) },
    seatIndex: input.seatIndex,
    savedAt: Date.now(),
  };
}

export function writeRoomHotseatSave(room: SavedRoomGame): void {
  try {
    window.localStorage.setItem(ROOM_HOTSEAT_SAVE_KEY, roomFileText(room));
  } catch {
    // Ignore storage failures.
  }
}

export function loadRoomHotseatSave(): SavedRoomGame | null {
  try {
    const raw = window.localStorage.getItem(ROOM_HOTSEAT_SAVE_KEY);
    if (!raw) return null;
    const room = parseSavedRoomFile(raw);
    if (!room || room.roomMode !== 'hotseat') return null;
    return room;
  } catch {
    return null;
  }
}

export function clearRoomHotseatSave(): void {
  try {
    window.localStorage.removeItem(ROOM_HOTSEAT_SAVE_KEY);
  } catch {
    // Ignore storage failures.
  }
}

export interface RestoredRoomGame {
  session: ManagementSession;
  history: History;
  snapshot: MonthSnapshot;
  room: SavedRoomGame;
}

export function restoreRoomGame(room: SavedRoomGame): RestoredRoomGame | null {
  try {
    if (room.companyIds.length < 2) return null;
    const session = new ManagementSession(room.seed, room.companyIds, room.difficulty);
    for (const plans of room.plansLog) {
      session.advanceRoomMonth(plans);
    }
    const history = session.getHistory();
    const snapshot = history.snapshots[history.snapshots.length - 1];
    if (!snapshot) return null;
    return { session, history, snapshot, room };
  } catch {
    return null;
  }
}

export function savedGameDate(save: SavedManagementGame): string {
  const resolved = save.commandsLog.length;
  if (resolved <= 0) return dateLabel(0);
  return dateLabel(Math.min(SIMULATION_MONTHS - 1, resolved - 1));
}

export function savedRoomDate(room: SavedRoomGame): string {
  const resolved = room.plansLog.length;
  if (resolved <= 0) return dateLabel(0);
  return dateLabel(Math.min(SIMULATION_MONTHS - 1, resolved - 1));
}

export function savedGameYear(save: SavedManagementGame): number {
  const resolved = save.commandsLog.length;
  return yearOf(Math.min(SIMULATION_MONTHS - 1, Math.max(0, resolved - 1)));
}

/** UI 用：ハード参入・次世代機の目安を、現在の標準設計で一度だけ試算する。 */
export function defaultConsolePlan(snapshot: MonthSnapshot, playerId: string) {
  const startIndex = snapshot.index + 1;
  const startYear = yearOf(startIndex);
  const media = (['dvd', 'cd4x', 'cd2x', 'cd1x', 'cartridge'] as const).find((candidate) =>
    isMediaAvailable(candidate, startYear),
  ) ?? 'cartridge';
  const plan = {
    name: getSuggestedConsoleName(snapshot, playerId),
    design: {
      cpu: 'licensed32' as const,
      video: 'hybrid' as const,
      media,
      ram: 'mid' as const,
      backwardCompatible: false,
      regionLock: true,
    },
    price: 24_800,
    launchMarketing: 14,
    royaltyRate: 0.1,
    sourcing: 'domestic' as const,
  };
  return {
    ...plan,
    preview: getPlayerConsolePreview(snapshot, playerId, plan, snapshot.index + 1),
  };
}

export interface DevelopmentLineView {
  line: DevelopmentLineState;
  busy: boolean;
  busyReason?: string;
}

/** 開発ラインの稼働状況。実行待ちの計画で埋まるラインも「忙しい」として返す。 */
export function getDevelopmentLineViews(
  snapshot: MonthSnapshot,
  playerId: string,
  queued: ManagementCommand[] = [],
): DevelopmentLineView[] {
  const company = findPlayer(snapshot, playerId);
  if (!company?.developmentLines) return [];
  const busy = new Map<string, string>();
  for (const project of snapshot.gameProjects) {
    if (project.ownerId !== playerId || project.status !== 'active' || !project.lineId) continue;
    busy.set(project.lineId, `開発中: ${project.title}`);
  }
  const lines = company.developmentLines;
  for (const command of queued) {
    if (command.type === 'start-game' || command.type === 'join-console-project') {
      const lineId =
        command.type === 'start-game' && command.lineId
          ? command.lineId
          : lines.find((line) => !busy.has(line.id))?.id;
      if (lineId && !busy.has(lineId)) busy.set(lineId, '来月の計画で使用');
    }
  }
  return lines.map((line) => ({ line, busy: busy.has(line.id), busyReason: busy.get(line.id) }));
}

export interface ConsoleJoinCandidate {
  project: ConsoleProjectState;
  ownerName: string;
  monthsLeft: number;
}

/** 新機種への参加案内。発売18か月前の噂が流れた後、発売前の他社機だけを対象にする。 */
export function getConsoleJoinCandidates(
  snapshot: MonthSnapshot,
  playerId: string,
  startIndex = snapshot.index + 1,
): ConsoleJoinCandidate[] {
  const player = findPlayer(snapshot, playerId);
  if (!player) return [];
  const joined = new Set(
    snapshot.gameProjects
      .filter(
        (project) =>
          project.ownerId === playerId && project.status === 'active' && project.isLaunchTitle,
      )
      .map((project) => project.platformId),
  );
  return snapshot.consoleProjects
    .filter(
      (project) =>
        project.status === 'active' &&
        project.ownerId !== playerId &&
        project.rumorSent &&
        project.targetLaunchIndex > startIndex &&
        project.targetLaunchIndex - startIndex <= 18 &&
        !joined.has(project.consoleId),
    )
    .sort((a, b) => a.targetLaunchIndex - b.targetLaunchIndex)
    .map((project) => ({
      project,
      ownerName:
        snapshot.companies.find((company) => company.id === project.ownerId)?.shortName ??
        project.ownerId,
      monthsLeft: project.targetLaunchIndex - startIndex,
    }));
}

/** UI 用：その月に新作を追加できる枠を、まだ実行していない計画も差し引いて返す。 */
export function availableGameSlots(
  snapshot: MonthSnapshot,
  playerId: string,
  queued: ManagementCommand[],
): number {
  const company = findPlayer(snapshot, playerId);
  if (!company) return 0;
  if (company.developmentLines) {
    return getDevelopmentLineViews(snapshot, playerId, queued).filter((view) => !view.busy).length;
  }
  const active = snapshot.gameProjects.filter(
    (project) =>
      project.ownerId === playerId && project.status === 'active' && !project.isLaunchTitle,
  ).length;
  const queuedStarts = queued.filter(
    (command) => command.type === 'start-game' || command.type === 'join-console-project',
  ).length;
  return Math.max(0, company.devSlots - active - queuedStarts);
}

/** UI 用：まだ実行していない計画で埋まる開発ラインも含めた、来月のゲーム企画プレビュー。 */
export function previewGameForQueue(
  snapshot: MonthSnapshot,
  playerId: string,
  plan: Parameters<typeof getPlayerGamePreview>[2],
  queued: ManagementCommand[],
) {
  const preview = getPlayerGamePreview(snapshot, playerId, plan, snapshot.index + 1);
  if (preview.ok && plan.lineId) {
    const reserved = getDevelopmentLineViews(snapshot, playerId, queued).find(
      (view) => view.line.id === plan.lineId && view.busyReason === '来月の計画で使用',
    );
    if (reserved) {
      return { ...preview, ok: false, reason: 'その開発ラインは来月の計画で埋まっている。' };
    }
  }
  const duplicate = queued.some((command) => {
    if (command.type !== 'start-game') return false;
    if (command.sequelIpId || plan.sequelIpId) {
      return Boolean(command.sequelIpId && plan.sequelIpId && command.sequelIpId === plan.sequelIpId);
    }
    return command.title.trim().toLowerCase() === plan.title.trim().toLowerCase();
  });
  const remainingSlots = availableGameSlots(snapshot, playerId, queued);
  if (!duplicate && remainingSlots > 0) {
    // 成長のためのチェック。タイトル重複と枠だけは queued を考慮する。
    return preview;
  }
  if (duplicate) {
    return { ...preview, ok: false, reason: '同じタイトルが来月の計画にすでに入っている。' };
  }
  return { ...preview, ok: false, reason: '来月の開発ラインが埋まっている。' };
}
