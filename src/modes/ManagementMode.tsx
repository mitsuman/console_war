import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ACTIONS_PER_MONTH, ManagementSession } from '../sim/engine';
import { randomSeed } from '../sim/rng';
import type {
  CompanyKind,
  History,
  ManagementCommand,
  ManagementCommandResult,
  ManagementDifficulty,
  MarketId,
  MonthSnapshot,
  RoomMode,
} from '../sim/types';
import { dateLabel } from '../sim/time';
import { buildNewspaper } from '../lib/narrator';
import {
  MANAGEMENT_CAMPAIGN,
  MANAGEMENT_COMPANIES,
  MANAGEMENT_SAVE_SLOT_COUNT,
  clearManagementSave,
  clearRoomHotseatSave,
  createRoomSave,
  findPlayer,
  getManagementCompanyInfo,
  hasObsoleteCampaignSaves,
  loadManagementSaveSlot,
  loadManagementSaveSlots,
  loadRoomHotseatSave,
  parseSavedRoomFile,
  restoreManagementGame,
  restoreRoomGame,
  roomFileName,
  roomFileText,
  writeManagementSave,
  writeRoomHotseatSave,
  type ManagementActionKind,
  type ManagementSaveSlot,
  type ManagementTab,
  type SavedManagementGame,
  type SavedRoomGame,
} from '../lib/management';
import {
  AdvertisingModal,
  ConsoleModal,
  NewGameModal,
  PriceAdjustModal,
} from '../components/ManagementActionModals';
import {
  ProductionModal,
  TradeModal,
} from '../components/ManagementStrategyModals';
import { ManagementFinish } from '../components/ManagementFinish';
import { ManagementMarket } from '../components/ManagementMarket';
import { ManagementOffice } from '../components/ManagementOffice';
import { ManagementProjects } from '../components/ManagementProjects';
import { ManagementSetup } from '../components/ManagementSetup';
import { ManagementTopBar } from '../components/ManagementTopBar';
import { ManagementTrade } from '../components/ManagementTrade';
import { ManagementTutorial } from '../components/ManagementTutorial';
import { ManagementRoomFinish } from '../components/ManagementRoomFinish';
import { ManagementFinance } from '../components/ManagementFinance';
import { HardwareProductionModal } from '../components/HardwareProductionModal';
import { PlatformContractModal } from '../components/PlatformContractModal';
import { PlatformOfferModal } from '../components/PlatformOfferModal';
import { PortGameModal } from '../components/ManagementPortModal';
import {
  BankModal,
  DevelopmentLinesModal,
  NewConsoleJoinModal,
} from '../components/ManagementOrganizationModals';
import { RoomHandoffScreen } from '../components/RoomHandoffScreen';
import { RoomSetupModal } from '../components/RoomSetupModal';
import { getForeignMarkets } from '../sim/trade';

const DEFAULT_SEED = 37;
const DEFAULT_COMPANY = 'globe';
const TUTORIAL_STORAGE_KEY = 'disc-wars-199x-tutorial-seen-v1';
const MANAGEMENT_TAB_SHORTCUTS: ManagementTab[] = ['office', 'projects', 'trade', 'finance', 'market'];

type PlayMode = 'solo' | RoomMode;

interface RelayHandoffState {
  fileText: string;
  fileName: string;
  nextSeatNumber: number;
  nextCompanyName: string;
  submitted: boolean;
  resolvedMonthLabel?: string;
  latestHeadline?: string;
  latestDeck?: string;
}

function flattenRoomResults(
  session: ManagementSession,
  resultsByPlayer: Record<string, ManagementCommandResult[]>,
  snapshot: MonthSnapshot,
): ManagementCommandResult[] {
  const results: ManagementCommandResult[] = [];
  for (const playerId of session.playerIds) {
    const shortName = snapshot.companies.find((company) => company.id === playerId)?.shortName ?? playerId;
    for (const result of resultsByPlayer[playerId] ?? []) {
      results.push({ ...result, message: `${shortName}: ${result.message}` });
    }
  }
  return results;
}

function downloadTextFile(text: string, fileName: string): void {
  try {
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {
    // If downloads are blocked, the handoff screen offers a retry button.
  }
}

function parseSeed(value: string | null): number {
  if (!value) return DEFAULT_SEED;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 0) return DEFAULT_SEED;
  return Math.min(0xffffffff, Math.floor(parsed));
}

function readInitialSeed(): number {
  return parseSeed(new URLSearchParams(window.location.search).get('seed'));
}

function readInitialCompany(): string {
  const value = new URLSearchParams(window.location.search).get('company');
  if (value && MANAGEMENT_COMPANIES.some((company) => company.id === value)) return value;
  return DEFAULT_COMPANY;
}

function readInitialDifficulty(): ManagementDifficulty {
  const value = new URLSearchParams(window.location.search).get('difficulty');
  return value === 'easy' || value === 'hard' ? value : 'normal';
}

function readInitialSlot(): number {
  const params = new URLSearchParams(window.location.search);
  const parsed = Number.parseInt(params.get('slot') ?? '', 10);
  if (Number.isFinite(parsed) && parsed >= 1 && parsed <= MANAGEMENT_SAVE_SLOT_COUNT) return parsed;
  const used = new Set(loadManagementSaveSlots().map((entry) => entry.slot));
  for (let slot = 1; slot <= MANAGEMENT_SAVE_SLOT_COUNT; slot += 1) {
    if (!used.has(slot)) return slot;
  }
  return 1;
}

function companyKinds(history: History): Record<string, CompanyKind> {
  return Object.fromEntries(
    history.snapshots[0].companies.map((company) => [company.id, company.kind]),
  ) as Record<string, CompanyKind>;
}

export default function ManagementMode() {
  const [screen, setScreen] = useState<'setup' | 'playing'>('setup');
  const [playMode, setPlayMode] = useState<PlayMode>('solo');
  const [seedText, setSeedText] = useState(() => String(readInitialSeed()));
  const [selectedCompanyId, setSelectedCompanyId] = useState(readInitialCompany);
  const [difficulty, setDifficulty] = useState<ManagementDifficulty>(readInitialDifficulty);
  const [savedSlots, setSavedSlots] = useState<ManagementSaveSlot[]>(() =>
    loadManagementSaveSlots(),
  );
  const [activeSlot, setActiveSlot] = useState<number>(readInitialSlot);
  const [savedRoom, setSavedRoom] = useState<SavedRoomGame | null>(() => loadRoomHotseatSave());
  const [hasObsoleteSaves] = useState(() => hasObsoleteCampaignSaves());

  const [session, setSession] = useState<ManagementSession | null>(null);
  const [history, setHistory] = useState<History | null>(null);
  const [snapshot, setSnapshot] = useState<MonthSnapshot | null>(null);
  const [commandsLog, setCommandsLog] = useState<ManagementCommand[][]>([]);
  const [queued, setQueued] = useState<ManagementCommand[]>([]);
  const [tab, setTab] = useState<ManagementTab>('office');
  const [newsMarket, setNewsMarket] = useState<MarketId>('jp');
  const newsMarketKeyRef = useRef<string | undefined>(undefined);
  const [actionModal, setActionModal] = useState<ManagementActionKind | null>(null);
  const [finishOpen, setFinishOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [commandResults, setCommandResults] = useState<ManagementCommandResult[]>([]);
  const [seatIndex, setSeatIndex] = useState(0);
  const [pendingPlans, setPendingPlans] = useState<Record<string, ManagementCommand[]>>({});
  const [roomPlansLog, setRoomPlansLog] = useState<Array<Record<string, ManagementCommand[]>>>([]);
  const [relayHandoff, setRelayHandoff] = useState<RelayHandoffState | null>(null);
  const [roomSetupOpen, setRoomSetupOpen] = useState(false);

  const activePlayerId = session
    ? playMode === 'solo'
      ? session.playerId
      : (session.playerIds[seatIndex] ?? session.playerId)
    : undefined;
  const player = snapshot && activePlayerId ? findPlayer(snapshot, activePlayerId) : undefined;
  useEffect(() => {
    if (!player) return;
    const key = `${session?.seed ?? ''}:${player.id}:${seatIndex}`;
    if (newsMarketKeyRef.current === key) return;
    newsMarketKeyRef.current = key;
    setNewsMarket(player.home);
  }, [player, session, seatIndex]);
  const anyParticipantBankrupt =
    session && snapshot
      ? session.playerIds.some((id) => findPlayer(snapshot, id)?.status === 'bankrupt')
      : false;
  const finishReason: 'complete' | 'bankrupt' | null = session
    ? session.isComplete
      ? 'complete'
      : playMode === 'solo'
        ? player?.status === 'bankrupt'
          ? 'bankrupt'
          : null
        : anyParticipantBankrupt
          ? 'bankrupt'
          : null
    : null;
  const gameOver = finishReason !== null;
  const actionsLeft = Math.max(0, ACTIONS_PER_MONTH - queued.length);

  useEffect(() => {
    if (screen !== 'playing') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.isComposing) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (actionModal || finishOpen || tutorialOpen || relayHandoff) return;
      if (!session || !snapshot) return;
      const target = event.target;
      if (target instanceof Element && target.closest('input, textarea, select, [contenteditable="true"]')) {
        return;
      }
      const index = ['1', '2', '3', '4', '5'].indexOf(event.key);
      if (index < 0) return;
      event.preventDefault();
      setTab(MANAGEMENT_TAB_SHORTCUTS[index]);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen, actionModal, finishOpen, tutorialOpen, relayHandoff, session, snapshot]);

  const newspaper = useMemo(() => {
    if (!snapshot || !history || history.snapshots.length === 0) return null;
    return buildNewspaper(snapshot, history, newsMarket);
  }, [snapshot, history, newsMarket]);

  const initialKindById = useMemo(
    () => (history ? companyKinds(history) : {}),
    [history],
  );

  useEffect(() => {
    if (screen === 'playing') window.scrollTo({ top: 0, behavior: 'auto' });
  }, [session, screen]);

  useEffect(() => {
    if (screen !== 'playing' || playMode !== 'solo') return;
    try {
      if (!window.localStorage.getItem(TUTORIAL_STORAGE_KEY)) {
        setTutorialOpen(true);
      }
    } catch {
      // If storage is unavailable, let the help button remain the entry point.
    }
  }, [screen, playMode]);

  useEffect(() => {
    document.title =
      screen === 'playing' && snapshot
        ? `ディスクウォーズ 199X — 経営モード / ${dateLabel(snapshot.index)}`
        : 'ディスクウォーズ 199X — 経営モード';
  }, [screen, snapshot]);

  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set('mode', 'management');
    url.searchParams.set('slot', String(activeSlot));
    if (screen === 'playing' && session) {
      url.searchParams.set('seed', String(session.seed));
      url.searchParams.set('company', session.playerId);
      url.searchParams.set('difficulty', session.difficulty);
    } else {
      const parsed = Number.parseInt(seedText, 10);
      if (Number.isFinite(parsed) && parsed >= 0) url.searchParams.set('seed', String(parsed));
      url.searchParams.set('company', selectedCompanyId);
      url.searchParams.set('difficulty', difficulty);
    }
    window.history.replaceState(null, '', url);
  }, [screen, session, seedText, selectedCompanyId, difficulty, activeSlot]);

  useEffect(() => {
    if (screen !== 'playing' || playMode !== 'solo' || !session || !snapshot || !history) return;
    if (gameOver) {
      clearManagementSave(activeSlot);
      setSavedSlots(loadManagementSaveSlots());
      return;
    }
    if (activeSlot < 1 || activeSlot > MANAGEMENT_SAVE_SLOT_COUNT) return;
    const save: SavedManagementGame = {
      version: 2,
      kind: 'solo',
      campaign: MANAGEMENT_CAMPAIGN,
      seed: session.seed,
      companyId: session.playerId,
      difficulty: session.difficulty,
      commandsLog,
      queued,
      savedAt: Date.now(),
    };
    writeManagementSave(activeSlot, save);
    setSavedSlots(loadManagementSaveSlots());
  }, [screen, playMode, session, snapshot, history, commandsLog, queued, gameOver, activeSlot]);

  useEffect(() => {
    if (screen !== 'playing' || playMode !== 'hotseat' || !session || !snapshot || !history) return;
    if (gameOver) {
      clearRoomHotseatSave();
      setSavedRoom(null);
      return;
    }
    if (!activePlayerId) return;
    const room = createRoomSave({
      roomMode: 'hotseat',
      seed: session.seed,
      companyIds: session.playerIds,
      difficulty: session.difficulty,
      plansLog: roomPlansLog,
      pendingPlans: { ...pendingPlans, [activePlayerId]: queued },
      seatIndex,
    });
    writeRoomHotseatSave(room);
    setSavedRoom(room);
  }, [
    screen,
    playMode,
    session,
    snapshot,
    history,
    gameOver,
    roomPlansLog,
    pendingPlans,
    queued,
    seatIndex,
    activePlayerId,
  ]);

  const beginGame = useCallback(
    (
      seed: number,
      companyId: string,
      gameDifficulty: ManagementDifficulty,
      slot = activeSlot,
    ) => {
      if (!getManagementCompanyInfo(companyId)) return;
      if (slot < 1 || slot > MANAGEMENT_SAVE_SLOT_COUNT) return;
      const nextSession = new ManagementSession(seed, companyId, gameDifficulty);
      const first = nextSession.advanceMonth([]);
      const nextHistory = nextSession.getHistory();
      const save: SavedManagementGame = {
        version: 2,
        kind: 'solo',
        campaign: MANAGEMENT_CAMPAIGN,
        seed,
        companyId,
        difficulty: gameDifficulty,
        commandsLog: [[]],
        queued: [],
        savedAt: Date.now(),
      };
      writeManagementSave(slot, save);
      setActiveSlot(slot);
      setSavedSlots(loadManagementSaveSlots());
      setSession(nextSession);
      setHistory(nextHistory);
      setSnapshot(first.snapshot);
      setCommandsLog([[]]);
      setQueued([]);
      setTab('office');
      setActionModal(null);
      setFinishOpen(false);
      setCommandResults([]);
      setSeedText(String(seed));
      setSelectedCompanyId(companyId);
      setDifficulty(gameDifficulty);
      setPlayMode('solo');
      setSeatIndex(0);
      setPendingPlans({});
      setRoomPlansLog([]);
      setRelayHandoff(null);
      setRoomSetupOpen(false);
      setScreen('playing');
    },
    [activeSlot],
  );

  const beginRoomGame = useCallback(
    (
      seed: number,
      companyIds: string[],
      gameDifficulty: ManagementDifficulty,
      roomMode: RoomMode,
    ) => {
      const seats = companyIds.slice(0, 4);
      if (seats.length < 2 || seats.length > 4) return;
      if (new Set(seats).size !== seats.length) return;
      if (!seats.every((id) => getManagementCompanyInfo(id))) return;
      const nextSession = new ManagementSession(seed, seats, gameDifficulty);
      const first = nextSession.advanceRoomMonth({});
      const nextHistory = nextSession.getHistory();
      const plansLog: Array<Record<string, ManagementCommand[]>> = [{}];
      setSession(nextSession);
      setHistory(nextHistory);
      setSnapshot(first.snapshot);
      setCommandsLog([]);
      setQueued([]);
      setTab('office');
      setActionModal(null);
      setFinishOpen(false);
      setCommandResults([]);
      setPlayMode(roomMode);
      setSeatIndex(0);
      setPendingPlans({});
      setRoomPlansLog(plansLog);
      setRelayHandoff(null);
      setRoomSetupOpen(false);
      setTutorialOpen(false);
      setSeedText(String(seed));
      setSelectedCompanyId(seats[0]);
      setDifficulty(gameDifficulty);
      setScreen('playing');
      if (roomMode === 'hotseat') {
        const room = createRoomSave({
          roomMode: 'hotseat',
          seed,
          companyIds: seats,
          difficulty: gameDifficulty,
          plansLog,
          pendingPlans: {},
          seatIndex: 0,
        });
        writeRoomHotseatSave(room);
        setSavedRoom(room);
      }
    },
    [],
  );

  const handleStart = useCallback(() => {
    const seed = parseSeed(seedText);
    setSeedText(String(seed));
    beginGame(seed, selectedCompanyId, difficulty, activeSlot);
  }, [seedText, selectedCompanyId, difficulty, activeSlot, beginGame]);

  const handleResume = useCallback(
    (slot: number) => {
      const save = loadManagementSaveSlot(slot);
      if (!save) {
        setSavedSlots(loadManagementSaveSlots());
        return;
      }
      const restored = restoreManagementGame(save);
      if (!restored) {
        clearManagementSave(slot);
        setSavedSlots(loadManagementSaveSlots());
        return;
      }
      setActiveSlot(slot);
      setSession(restored.session);
      setHistory(restored.history);
      setSnapshot(restored.snapshot);
      setCommandsLog(save.commandsLog.map((month) => [...month]));
      setQueued(restored.queued);
      setSeedText(String(save.seed));
      setSelectedCompanyId(save.companyId);
      setDifficulty(restored.session.difficulty);
      setTab('office');
      setActionModal(null);
      setCommandResults([]);
      setFinishOpen(
        restored.session.isComplete ||
          restored.snapshot.companies.find(
            (company) => company.id === restored.session.playerId,
          )?.status === 'bankrupt',
      );
      setPlayMode('solo');
      setSeatIndex(0);
      setPendingPlans({});
      setRoomPlansLog([]);
      setRelayHandoff(null);
      setRoomSetupOpen(false);
      setScreen('playing');
    },
    [],
  );

  const resumeRoom = useCallback((room: SavedRoomGame) => {
    const restored = restoreRoomGame(room);
    if (!restored) {
      if (room.roomMode === 'hotseat') clearRoomHotseatSave();
      setSavedRoom(loadRoomHotseatSave());
      return;
    }
    const { session: nextSession, history: nextHistory, snapshot: nextSnapshot } = restored;
    const seatId = room.companyIds[room.seatIndex] ?? room.companyIds[0];
    setSession(nextSession);
    setHistory(nextHistory);
    setSnapshot(nextSnapshot);
    setPlayMode(room.roomMode);
    setSeatIndex(room.seatIndex);
    setPendingPlans({ ...room.pendingPlans });
    setRoomPlansLog(room.plansLog.map((entry) => ({ ...entry })));
    setQueued(room.roomMode === 'hotseat' ? (room.pendingPlans[seatId] ?? []) : []);
    setCommandsLog([]);
    setTab('office');
    setActionModal(null);
    setCommandResults([]);
    setRelayHandoff(null);
    setRoomSetupOpen(false);
    setSeedText(String(room.seed));
    setSelectedCompanyId(room.companyIds[0]);
    setDifficulty(room.difficulty);
    const over =
      nextSession.isComplete ||
      room.companyIds.some((id) => findPlayer(nextSnapshot, id)?.status === 'bankrupt');
    setFinishOpen(over);
    setScreen('playing');
    if (room.roomMode === 'hotseat') setSavedRoom(room);
  }, []);

  const goToSetup = useCallback(() => {
    setSavedSlots(loadManagementSaveSlots());
    setSavedRoom(loadRoomHotseatSave());
    setSession(null);
    setHistory(null);
    setSnapshot(null);
    setCommandsLog([]);
    setQueued([]);
    setActionModal(null);
    setFinishOpen(false);
    setCommandResults([]);
    setPlayMode('solo');
    setSeatIndex(0);
    setPendingPlans({});
    setRoomPlansLog([]);
    setRelayHandoff(null);
    setRoomSetupOpen(false);
    setTutorialOpen(false);
    setScreen('setup');
  }, []);

  const handleLeave = useCallback(() => {
    if (session && snapshot && playMode === 'solo') {
      if (!gameOver) {
        writeManagementSave(activeSlot, {
          version: 2,
          kind: 'solo',
          campaign: MANAGEMENT_CAMPAIGN,
          seed: session.seed,
          companyId: session.playerId,
          difficulty: session.difficulty,
          commandsLog,
          queued,
          savedAt: Date.now(),
        });
      } else {
        clearManagementSave(activeSlot);
      }
    } else if (session && snapshot && playMode === 'hotseat') {
      if (!gameOver) {
        const draft = activePlayerId ? { ...pendingPlans, [activePlayerId]: queued } : pendingPlans;
        const room = createRoomSave({
          roomMode: 'hotseat',
          seed: session.seed,
          companyIds: session.playerIds,
          difficulty: session.difficulty,
          plansLog: roomPlansLog,
          pendingPlans: draft,
          seatIndex,
        });
        writeRoomHotseatSave(room);
        setSavedRoom(room);
      } else {
        clearRoomHotseatSave();
        setSavedRoom(null);
      }
    } else if (session && snapshot && playMode === 'relay' && !gameOver) {
      const proceed = window.confirm(
        'リレーの進行状況をファイルに保存して、タイトルへ戻る。入力中の計画は保存されない。よろしいですか？',
      );
      if (!proceed) return;
      const room = createRoomSave({
        roomMode: 'relay',
        seed: session.seed,
        companyIds: session.playerIds,
        difficulty: session.difficulty,
        plansLog: roomPlansLog,
        pendingPlans,
        seatIndex,
      });
      downloadTextFile(roomFileText(room), roomFileName(room));
    }
    setSeedText(String(session?.seed ?? seedText));
    setSelectedCompanyId(session?.playerIds[0] ?? selectedCompanyId);
    setDifficulty(session?.difficulty ?? difficulty);
    goToSetup();
  }, [
    session,
    snapshot,
    gameOver,
    playMode,
    commandsLog,
    queued,
    seedText,
    selectedCompanyId,
    difficulty,
    activeSlot,
    activePlayerId,
    pendingPlans,
    roomPlansLog,
    seatIndex,
    goToSetup,
  ]);

  const handleDeleteSlot = useCallback(
    (slot: number) => {
      if (!window.confirm(`SLOT ${slot} のセーブを削除する？`)) return;
      clearManagementSave(slot);
      setSavedSlots(loadManagementSaveSlots());
    },
    [],
  );

  const handleStartRoom = useCallback(
    (roomMode: RoomMode, companyIds: string[]) => {
      setRoomSetupOpen(false);
      beginRoomGame(parseSeed(seedText), companyIds, difficulty, roomMode);
    },
    [seedText, difficulty, beginRoomGame],
  );

  const handleImportRoomFile = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const room = parseSavedRoomFile(text);
        if (!room) {
          window.alert('ルームファイルを読み込めなかった。壊れているか、以前の8年間版のファイルである可能性がある。');
          return;
        }
        resumeRoom(room);
      } catch {
        window.alert('ルームファイルを読み込めなかった。');
      }
    },
    [resumeRoom],
  );

  const handleDeleteRoom = useCallback(() => {
    if (!window.confirm('ホットシートルームのセーブを削除する？')) return;
    clearRoomHotseatSave();
    setSavedRoom(null);
  }, []);

  const switchSeat = useCallback(
    (nextIndex: number) => {
      if (playMode !== 'hotseat' || !session) return;
      if (nextIndex < 0 || nextIndex >= session.playerIds.length || nextIndex === seatIndex) return;
      const currentId = session.playerIds[seatIndex];
      const nextId = session.playerIds[nextIndex];
      const nextPending = { ...pendingPlans, [currentId]: queued };
      setPendingPlans(nextPending);
      setSeatIndex(nextIndex);
      setQueued(nextPending[nextId] ?? []);
      setActionModal(null);
    },
    [playMode, session, seatIndex, pendingPlans, queued],
  );

  const executeHotseatMonth = useCallback(() => {
    if (!session || !snapshot || playMode !== 'hotseat') return;
    const plans: Record<string, ManagementCommand[]> = {};
    for (const id of session.playerIds) {
      plans[id] = id === activePlayerId ? queued : (pendingPlans[id] ?? []);
    }
    const result = session.advanceRoomMonth(plans);
    setHistory(session.getHistory());
    setSnapshot(result.snapshot);
    setRoomPlansLog((log) => [...log, plans]);
    setPendingPlans({});
    setQueued([]);
    setSeatIndex(0);
    setCommandResults(flattenRoomResults(session, result.resultsByPlayer, result.snapshot));
    const over =
      session.isComplete ||
      session.playerIds.some((id) => findPlayer(result.snapshot, id)?.status === 'bankrupt');
    if (over) setFinishOpen(true);
  }, [session, snapshot, playMode, activePlayerId, queued, pendingPlans]);

  const submitRelayPlan = useCallback(() => {
    if (!session || !snapshot || playMode !== 'relay' || !activePlayerId) return;
    const plans: Record<string, ManagementCommand[]> = {
      ...pendingPlans,
      [activePlayerId]: queued,
    };
    const seatIds = session.playerIds;
    const lastSeat = seatIndex >= seatIds.length - 1;

    if (!lastSeat) {
      const nextSeatIndex = seatIndex + 1;
      const room = createRoomSave({
        roomMode: 'relay',
        seed: session.seed,
        companyIds: seatIds,
        difficulty: session.difficulty,
        plansLog: roomPlansLog,
        pendingPlans: plans,
        seatIndex: nextSeatIndex,
      });
      const fileText = roomFileText(room);
      const fileName = roomFileName(room);
      downloadTextFile(fileText, fileName);
      setPendingPlans(plans);
      setSeatIndex(nextSeatIndex);
      setQueued([]);
      setActionModal(null);
      setRelayHandoff({
        fileText,
        fileName,
        submitted: true,
        nextSeatNumber: nextSeatIndex + 1,
        nextCompanyName:
          snapshot.companies.find((company) => company.id === seatIds[nextSeatIndex])?.name ??
          seatIds[nextSeatIndex],
      });
      return;
    }

    const result = session.advanceRoomMonth(plans);
    const nextHistory = session.getHistory();
    const nextPlansLog = [...roomPlansLog, plans];
    setHistory(nextHistory);
    setSnapshot(result.snapshot);
    setRoomPlansLog(nextPlansLog);
    setPendingPlans({});
    setQueued([]);
    setSeatIndex(0);
    setActionModal(null);
    setCommandResults(flattenRoomResults(session, result.resultsByPlayer, result.snapshot));

    const over =
      session.isComplete ||
      seatIds.some((id) => findPlayer(result.snapshot, id)?.status === 'bankrupt');
    if (over) {
      setRelayHandoff(null);
      setFinishOpen(true);
      return;
    }

    const room = createRoomSave({
      roomMode: 'relay',
      seed: session.seed,
      companyIds: seatIds,
      difficulty: session.difficulty,
      plansLog: nextPlansLog,
      pendingPlans: {},
      seatIndex: 0,
    });
    const fileText = roomFileText(room);
    const fileName = roomFileName(room);
    downloadTextFile(fileText, fileName);
    const resolvedHome =
      result.snapshot.companies.find((company) => company.id === activePlayerId)?.home ?? 'jp';
    const newspaper = buildNewspaper(result.snapshot, nextHistory, resolvedHome);
    setRelayHandoff({
      fileText,
      fileName,
      submitted: false,
      nextSeatNumber: 1,
      nextCompanyName:
        result.snapshot.companies.find((company) => company.id === seatIds[0])?.name ?? seatIds[0],
      resolvedMonthLabel: dateLabel(result.snapshot.index),
      latestHeadline: newspaper.lead.headline,
      latestDeck: newspaper.lead.deck,
    });
  }, [
    session,
    snapshot,
    playMode,
    activePlayerId,
    queued,
    pendingPlans,
    seatIndex,
    roomPlansLog,
  ]);

  const handleAdvance = useCallback(() => {
    if (!session || !snapshot) return;
    if (gameOver) {
      setFinishOpen(true);
      return;
    }
    if (playMode === 'hotseat') {
      executeHotseatMonth();
      return;
    }
    if (playMode === 'relay') {
      submitRelayPlan();
      return;
    }
    const result = session.advanceMonth(queued);
    setHistory(session.getHistory());
    setSnapshot(result.snapshot);
    setCommandsLog((log) => [...log, queued]);
    setQueued([]);
    setCommandResults(result.commandResults);
    const nextPlayer = findPlayer(result.snapshot, session.playerId);
    if (session.isComplete || nextPlayer?.status === 'bankrupt') {
      setFinishOpen(true);
    }
  }, [
    session,
    snapshot,
    gameOver,
    playMode,
    queued,
    executeHotseatMonth,
    submitRelayPlan,
  ]);

  const openAction = useCallback(
    (kind: ManagementActionKind) => {
      if (gameOver) return;
      setActionModal(kind);
    },
    [gameOver],
  );

  const closeActionModal = useCallback(() => setActionModal(null), []);

  const queueCommand = useCallback((command: ManagementCommand) => {
    setQueued((current) =>
      current.length >= ACTIONS_PER_MONTH ? current : [...current, command],
    );
    setActionModal(null);
  }, []);

  const removeQueued = useCallback((index: number) => {
    setQueued((current) => current.filter((_, itemIndex) => itemIndex !== index));
  }, []);

  const restartSame = useCallback(() => {
    if (!session) return;
    beginGame(session.seed, session.playerId, session.difficulty, activeSlot);
  }, [session, beginGame, activeSlot]);

  const restartRoomSame = useCallback(() => {
    if (!session || playMode === 'solo') return;
    beginRoomGame(session.seed, session.playerIds, session.difficulty, playMode);
  }, [session, playMode, beginRoomGame]);

  const openFinish = useCallback(() => {
    if (gameOver) setFinishOpen(true);
  }, [gameOver]);

  const closeFinish = useCallback(() => setFinishOpen(false), []);

  const closeTutorial = useCallback(() => {
    setTutorialOpen(false);
    try {
      window.localStorage.setItem(TUTORIAL_STORAGE_KEY, '1');
    } catch {
      // Storage failure should not block play.
    }
  }, []);

  const openTutorial = useCallback(() => setTutorialOpen(true), []);

  const handleBackToWatch = useCallback(() => {
    const url = new URL(window.location.href);
    url.search = '';
    url.searchParams.set('seed', String(parseSeed(seedText)));
    window.location.assign(url.toString());
  }, [seedText]);

  const handleWatchSeed = useCallback(() => {
    const url = new URL(window.location.href);
    url.search = '';
    url.searchParams.set('seed', String(session?.seed ?? parseSeed(seedText)));
    window.open(url.toString(), '_blank', 'noopener,noreferrer');
  }, [session, seedText]);

  const handleFinishChooseCompany = useCallback(() => {
    if (session && snapshot) {
      if (playMode === 'solo') clearManagementSave(activeSlot);
      else if (playMode === 'hotseat') clearRoomHotseatSave();
    }
    setSeedText(String(session?.seed ?? seedText));
    setSelectedCompanyId(session?.playerIds[0] ?? selectedCompanyId);
    setDifficulty(session?.difficulty ?? difficulty);
    if (playMode === 'hotseat') setSavedRoom(null);
    goToSetup();
  }, [session, snapshot, playMode, activeSlot, seedText, selectedCompanyId, difficulty, goToSetup]);

  const handleOpenRoomSetup = useCallback(() => setRoomSetupOpen(true), []);

  const handleSaveRoomResultFile = useCallback(() => {
    if (!session || playMode === 'solo') return;
    const room = createRoomSave({
      roomMode: playMode,
      seed: session.seed,
      companyIds: session.playerIds,
      difficulty: session.difficulty,
      plansLog: roomPlansLog,
      pendingPlans,
      seatIndex,
    });
    downloadTextFile(roomFileText(room), roomFileName(room));
  }, [session, playMode, roomPlansLog, pendingPlans, seatIndex]);

  const handleResumeSavedRoom = useCallback(() => {
    if (savedRoom) resumeRoom(savedRoom);
  }, [savedRoom, resumeRoom]);

  if (relayHandoff) {
    return (
      <RoomHandoffScreen
        seed={session?.seed ?? parseSeed(seedText)}
        nextSeatNumber={relayHandoff.nextSeatNumber}
        totalSeats={session?.playerIds.length ?? 2}
        nextCompanyName={relayHandoff.nextCompanyName}
        fileName={relayHandoff.fileName}
        resolvedMonthLabel={relayHandoff.resolvedMonthLabel}
        latestHeadline={relayHandoff.latestHeadline}
        latestDeck={relayHandoff.latestDeck}
        submitted={relayHandoff.submitted}
        onDownload={() => downloadTextFile(relayHandoff.fileText, relayHandoff.fileName)}
        onTitle={() => goToSetup()}
      />
    );
  }

  if (screen !== 'playing' || !session || !snapshot || !history || !newspaper || !player) {
    return (
      <>
        <ManagementSetup
          seedText={seedText}
          selectedCompanyId={selectedCompanyId}
          difficulty={difficulty}
          savedSlots={savedSlots}
          savedRoom={savedRoom}
          hasObsoleteSaves={hasObsoleteSaves}
          activeSlot={activeSlot}
          onSeedTextChange={setSeedText}
          onSelectCompany={setSelectedCompanyId}
          onDifficultyChange={setDifficulty}
          onSelectSlot={setActiveSlot}
          onStart={handleStart}
          onResumeSlot={handleResume}
          onDeleteSlot={handleDeleteSlot}
          onOpenRoomSetup={handleOpenRoomSetup}
          onResumeRoom={handleResumeSavedRoom}
          onDeleteRoom={handleDeleteRoom}
          onImportRoomFile={handleImportRoomFile}
          onRandomSeed={() => setSeedText(String(randomSeed()))}
          onBackToWatch={handleBackToWatch}
        />
        {roomSetupOpen ? (
          <RoomSetupModal
            seed={parseSeed(seedText)}
            difficulty={difficulty}
            onClose={() => setRoomSetupOpen(false)}
            onStart={handleStartRoom}
          />
        ) : null}
      </>
    );
  }

  const activeProjects = snapshot.gameProjects.filter(
    (project) => project.ownerId === player.id && project.status === 'active',
  ).length;
  const advanceLabel =
    playMode === 'relay'
      ? '計画を提出'
      : playMode === 'hotseat'
        ? '全員の計画で翌月を実行'
        : undefined;

  return (
    <div className="management-shell">
      <ManagementTopBar
        company={player}
        snapshot={snapshot}
        actionsUsed={queued.length}
        actionsTotal={ACTIONS_PER_MONTH}
        gameOver={gameOver}
        finishReason={finishReason}
        advanceLabel={advanceLabel}
        onAdvance={handleAdvance}
        onOpenFinish={openFinish}
        onOpenTutorial={openTutorial}
        onLeave={handleLeave}
      />

      {playMode !== 'solo' ? (
        <div className="seat-bar" aria-label="社長の席">
          <div className="seat-bar__label">
            <span>{playMode === 'hotseat' ? 'HOTSEAT ROOM' : 'RELAY ROOM'}</span>
            <strong>
              {playMode === 'hotseat' ? '社長を切り替えて計画する' : '非同期リレー進行中'}
            </strong>
          </div>
          <div className="seat-bar__list" role="group" aria-label="社長の切り替え">
            {session.playerIds.map((id, index) => {
              const company = snapshot.companies.find((item) => item.id === id);
              const isCurrent = index === seatIndex;
              const submitted = Object.prototype.hasOwnProperty.call(pendingPlans, id);
              const planCount = isCurrent ? queued.length : (pendingPlans[id]?.length ?? 0);
              return (
                <button
                  key={id}
                  type="button"
                  className={`seat-bar__seat ${isCurrent ? 'is-current' : ''}`}
                  aria-pressed={isCurrent}
                  disabled={playMode !== 'hotseat' || index === seatIndex}
                  onClick={() => switchSeat(index)}
                >
                  <span>社長{index + 1}</span>
                  <strong>{company?.shortName ?? id}</strong>
                  <small>
                    {playMode === 'relay'
                      ? isCurrent
                        ? 'あなたの番'
                        : submitted
                          ? '提出済み'
                          : '待ち'
                      : `${planCount}/${ACTIONS_PER_MONTH}`}
                  </small>
                </button>
              );
            })}
          </div>
          <span className="seat-bar__hint">
            {playMode === 'hotseat'
              ? '全員の計画を入れて、右上の実行ボタンで翌月へ'
              : '計画を提出すると、次の社長へのルームファイルが保存される'}
          </span>
        </div>
      ) : null}

      {commandResults.length > 0 ? (
        <div
          className={`management-notice ${commandResults.some((item) => !item.ok) ? 'management-notice--error' : ''}`}
          role="status"
        >
          <span className="management-notice__label">実行結果</span>
          <ul>
            {commandResults.map((item, index) => (
              <li key={`${item.type}-${index}`} className={item.ok ? 'is-ok' : 'is-error'}>
                {item.message}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <nav className="management-tabs" aria-label="経営画面の切り替え">
        <button
          type="button"
          className={tab === 'office' ? 'is-active' : ''}
          aria-pressed={tab === 'office'}
          aria-keyshortcuts="1"
          title="経営会議（1キー）"
          onClick={() => setTab('office')}
        >
          <span className="management-tabs__number">01</span>
          <span>経営会議</span>
          <small>{gameOver ? '終了' : `${queued.length}/${ACTIONS_PER_MONTH}`}</small>
        </button>
        <button
          type="button"
          className={tab === 'projects' ? 'is-active' : ''}
          aria-pressed={tab === 'projects'}
          aria-keyshortcuts="2"
          title="開発・製品（2キー）"
          onClick={() => setTab('projects')}
        >
          <span className="management-tabs__number">02</span>
          <span>開発・製品</span>
          <small>{activeProjects}件</small>
        </button>
        <button
          type="button"
          className={tab === 'trade' ? 'is-active' : ''}
          aria-pressed={tab === 'trade'}
          aria-keyshortcuts="3"
          title="海外・生産（3キー）"
          onClick={() => setTab('trade')}
        >
          <span className="management-tabs__number">03</span>
          <span>海外・生産</span>
          <small>{getForeignMarkets(player.home).length}市場</small>
        </button>
        <button
          type="button"
          className={tab === 'finance' ? 'is-active' : ''}
          aria-pressed={tab === 'finance'}
          aria-keyshortcuts="4"
          title="財務・P/L（4キー）"
          onClick={() => setTab('finance')}
        >
          <span className="management-tabs__number">04</span>
          <span>財務・P/L</span>
          <small>月次</small>
        </button>
        <button
          type="button"
          className={tab === 'market' ? 'is-active' : ''}
          aria-pressed={tab === 'market'}
          aria-keyshortcuts="5"
          title="市場・業界（5キー）"
          onClick={() => setTab('market')}
        >
          <span className="management-tabs__number">05</span>
          <span>市場・業界</span>
          <small>最新号</small>
        </button>
        <span className="management-tabs__hint" aria-hidden="true">
          1–5キーで画面切替
        </span>
      </nav>

      <main className="management-main">
        {tab === 'office' ? (
          <ManagementOffice
            snapshot={snapshot}
            newspaper={newspaper}
            playerId={player.id}
            queued={queued}
            actionsLeft={actionsLeft}
            gameOver={gameOver}
            gameOverReason={finishReason}
            newsMarket={newsMarket}
            onNewsMarketChange={setNewsMarket}
            isRoom={playMode !== 'solo'}
            advanceLabel={advanceLabel}
            onOpenAction={openAction}
            onRemoveQueued={removeQueued}
            onAdvance={handleAdvance}
            onOpenFinish={openFinish}
            onSwitchTab={setTab}
          />
        ) : tab === 'projects' ? (
          <ManagementProjects snapshot={snapshot} playerId={player.id} queued={queued} />
        ) : tab === 'trade' ? (
          <ManagementTrade snapshot={snapshot} playerId={player.id} />
        ) : tab === 'finance' ? (
          <ManagementFinance
            snapshot={snapshot}
            history={history}
            playerId={player.id}
            onOpenBank={() => openAction('bank')}
          />
        ) : (
          <ManagementMarket
            snapshot={snapshot}
            history={history}
            newspaper={newspaper}
            market={newsMarket}
            onMarketChange={setNewsMarket}
            playerId={player.id}
            initialKindById={initialKindById}
          />
        )}
      </main>

      {actionModal === 'game' ? (
        <NewGameModal
          snapshot={snapshot}
          playerId={player.id}
          queued={queued}
          onClose={closeActionModal}
          onQueue={queueCommand}
        />
      ) : null}
      {actionModal === 'port' ? (
        <PortGameModal
          snapshot={snapshot}
          playerId={player.id}
          queued={queued}
          onClose={closeActionModal}
          onQueue={queueCommand}
        />
      ) : null}
      {actionModal === 'console' ? (
        <ConsoleModal
          snapshot={snapshot}
          playerId={player.id}
          queued={queued}
          onClose={closeActionModal}
          onQueue={queueCommand}
        />
      ) : null}
      {actionModal === 'price' ? (
        <PriceAdjustModal
          snapshot={snapshot}
          playerId={player.id}
          queued={queued}
          onClose={closeActionModal}
          onQueue={queueCommand}
        />
      ) : null}
      {actionModal === 'promo' ? (
        <AdvertisingModal
          snapshot={snapshot}
          playerId={player.id}
          queued={queued}
          onClose={closeActionModal}
          onQueue={queueCommand}
        />
      ) : null}

      {actionModal === 'trade' ? (
        <TradeModal
          snapshot={snapshot}
          playerId={player.id}
          queued={queued}
          onClose={closeActionModal}
          onQueue={queueCommand}
        />
      ) : null}
      {actionModal === 'production' ? (
        <ProductionModal
          snapshot={snapshot}
          playerId={player.id}
          queued={queued}
          onClose={closeActionModal}
          onQueue={queueCommand}
        />
      ) : null}
      {actionModal === 'hardware-production' ? (
        <HardwareProductionModal
          snapshot={snapshot}
          playerId={player.id}
          queued={queued}
          onClose={closeActionModal}
          onQueue={queueCommand}
        />
      ) : null}
      {actionModal === 'platform-contract' ? (
        <PlatformContractModal
          snapshot={snapshot}
          playerId={player.id}
          queued={queued}
          onClose={closeActionModal}
          onQueue={queueCommand}
        />
      ) : null}
      {actionModal === 'platform-offer' ? (
        <PlatformOfferModal
          snapshot={snapshot}
          playerId={player.id}
          queued={queued}
          onClose={closeActionModal}
          onQueue={queueCommand}
        />
      ) : null}

      {actionModal === 'lines' ? (
        <DevelopmentLinesModal
          snapshot={snapshot}
          playerId={player.id}
          queued={queued}
          onClose={closeActionModal}
          onQueue={queueCommand}
        />
      ) : null}
      {actionModal === 'console-join' ? (
        <NewConsoleJoinModal
          snapshot={snapshot}
          playerId={player.id}
          queued={queued}
          onClose={closeActionModal}
          onQueue={queueCommand}
        />
      ) : null}
      {actionModal === 'bank' ? (
        <BankModal
          snapshot={snapshot}
          playerId={player.id}
          queued={queued}
          onClose={closeActionModal}
          onQueue={queueCommand}
        />
      ) : null}

      {tutorialOpen ? <ManagementTutorial onClose={closeTutorial} /> : null}

      {finishOpen && finishReason ? (
        playMode === 'solo' ? (
          <ManagementFinish
            history={history}
            snapshot={snapshot}
            playerId={player.id}
            reason={finishReason}
            onClose={closeFinish}
            onRestart={restartSame}
            onChooseCompany={handleFinishChooseCompany}
            onWatchSeed={handleWatchSeed}
          />
        ) : (
          <ManagementRoomFinish
            history={history}
            snapshot={snapshot}
            playerIds={session.playerIds}
            reason={finishReason}
            roomMode={playMode}
            onClose={closeFinish}
            onRestart={restartRoomSame}
            onChooseCompany={handleFinishChooseCompany}
            onWatchSeed={handleWatchSeed}
            onSaveResultFile={handleSaveRoomResultFile}
          />
        )
      ) : null}
    </div>
  );
}
