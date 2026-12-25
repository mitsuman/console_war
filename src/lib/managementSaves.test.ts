import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  MANAGEMENT_SAVE_SLOT_COUNT,
  createRoomSave,
  loadManagementSaveSlots,
  managementSaveSlotKey,
  parseSavedRoomFile,
  restoreRoomGame,
  roomFileText,
  writeManagementSave,
  type SavedManagementGame,
} from './management';
import {
  ManagementSession,
  getPlayerGamePreview,
  suggestNewGameTitle,
} from '../sim/engine';
import type { MonthSnapshot } from '../sim/types';

class MemoryStorage {
  private data = new Map<string, string>();

  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.data.set(key, String(value));
  }

  removeItem(key: string): void {
    this.data.delete(key);
  }
}

let storage: MemoryStorage;

beforeEach(() => {
  storage = new MemoryStorage();
  (globalThis as unknown as { window: { localStorage: MemoryStorage } }).window = {
    localStorage: storage,
  };
});

afterEach(() => {
  delete (globalThis as unknown as { window?: unknown }).window;
});

function soloSave(seed: number, difficulty: SavedManagementGame['difficulty']): SavedManagementGame {
  return {
    version: 2,
    kind: 'solo',
    campaign: '1986-2010',
    seed,
    companyId: 'globe',
    difficulty,
    commandsLog: [[]],
    queued: [],
    savedAt: 1,
  };
}

function installedTotal(snapshot: MonthSnapshot, consoleId: string): number {
  const target = snapshot.consoles.find((console) => console.id === consoleId);
  if (!target) return 0;
  return target.installedBase.jp + target.installedBase.na + target.installedBase.eu;
}

describe('management save slots', () => {
  it('keeps three independent solo slots and preserves difficulty', () => {
    writeManagementSave(1, soloSave(11, 'easy'));
    writeManagementSave(3, soloSave(33, 'hard'));
    const slots = loadManagementSaveSlots();
    expect(slots.map((entry) => entry.slot)).toEqual([1, 3]);
    expect(slots[0].save.difficulty).toBe('easy');
    expect(slots[1].save.difficulty).toBe('hard');
    expect(storage.getItem(managementSaveSlotKey(2))).toBeNull();
    expect(MANAGEMENT_SAVE_SLOT_COUNT).toBe(3);
  });

  it('ignores saves from the previous 8-year campaign', () => {
    writeManagementSave(1, soloSave(11, 'normal'));
    writeManagementSave(3, soloSave(33, 'hard'));
    storage.setItem(
      managementSaveSlotKey(2),
      JSON.stringify({
        version: 2,
        kind: 'solo',
        seed: 1994,
        companyId: 'kowa',
        difficulty: 'normal',
        commandsLog: [[]],
        queued: [],
        savedAt: 99,
      }),
    );
    expect(loadManagementSaveSlots().map((entry) => entry.slot)).toEqual([1, 3]);
  });
});

describe('room file save and restore', () => {
  it('round-trips a multi-player month through the downloadable room file', () => {
    const session = new ManagementSession(37, ['globe', 'kowa', 'union'], 'normal');
    const first = session.advanceRoomMonth({});
    const platform = first.snapshot.consoles
      .filter((console) => console.active)
      .sort((a, b) => installedTotal(first.snapshot, b.id) - installedTotal(first.snapshot, a.id))[0];
    expect(platform).toBeDefined();
    const plan = {
      genre: 'action' as const,
      scale: 'medium' as const,
      platformId: platform.id,
      title: suggestNewGameTitle(first.snapshot, 'action', 77),
      marketingLevel: 'normal' as const,
      price: 5_800,
    };
    expect(getPlayerGamePreview(first.snapshot, 'globe', plan, 1).ok).toBe(true);
    const globePlan = [{ type: 'start-game' as const, ...plan }];
    const monthPlan = { globe: globePlan, kowa: [], union: [] };
    const second = session.advanceRoomMonth(monthPlan);
    const pending = { globe: [] };
    const room = createRoomSave({
      roomMode: 'relay',
      seed: 37,
      companyIds: ['globe', 'kowa', 'union'],
      difficulty: 'normal',
      plansLog: [{}, monthPlan],
      pendingPlans: pending,
      seatIndex: 1,
    });
    const parsed = parseSavedRoomFile(roomFileText(room));
    expect(parsed).not.toBeNull();
    const restored = restoreRoomGame(parsed!);
    expect(restored).not.toBeNull();
    expect(restored!.snapshot).toEqual(second.snapshot);
    expect(restored!.session.playerIds).toEqual(['globe', 'kowa', 'union']);
    expect(restored!.room.seatIndex).toBe(1);
    expect(restored!.room.pendingPlans).toEqual(pending);
  });

  it('rejects truncated or out-of-range room files', () => {
    expect(parseSavedRoomFile('not json')).toBeNull();
    expect(parseSavedRoomFile(JSON.stringify({ version: 2, kind: 'room' }))).toBeNull();
    const session = new ManagementSession(37, ['globe', 'kowa'], 'normal');
    session.advanceRoomMonth({});
    const room = createRoomSave({
      roomMode: 'hotseat',
      seed: 37,
      companyIds: ['globe', 'kowa'],
      difficulty: 'normal',
      plansLog: [{}],
      pendingPlans: {},
      seatIndex: 7,
    });
    expect(parseSavedRoomFile(roomFileText(room))).toBeNull();
  });
});
