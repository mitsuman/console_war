import { useMemo, useState } from 'react';
import {
  ACTIONS_PER_MONTH,
  HARDWARE_PRODUCTION_LINE_CAPACITIES,
  getHardwareProductionLineMaintenanceCost,
  getHardwareProductionLineOpenCost,
} from '../sim/engine';
import { formatOku, formatUnits } from '../lib/format';
import { dateLabel } from '../sim/time';
import { findPlayer } from '../lib/management';
import type {
  HardwareProductionLineCapacity,
  ManagementCommand,
  MonthSnapshot,
} from '../sim/types';
import { ModalShell } from './ModalShell';

interface HardwareProductionModalProps {
  snapshot: MonthSnapshot;
  playerId: string;
  queued: ManagementCommand[];
  onClose: () => void;
  onQueue: (command: ManagementCommand) => void;
}

interface PendingLine {
  tempId: string;
  capacity: HardwareProductionLineCapacity;
  consoleId?: string;
  paused: boolean;
}

const CAPACITY_LABEL: Record<HardwareProductionLineCapacity, string> = {
  10_000: '月産1万台',
  30_000: '月産3万台',
  100_000: '月産10万台',
};

export function HardwareProductionModal({
  snapshot,
  playerId,
  queued,
  onClose,
  onQueue,
}: HardwareProductionModalProps) {
  const player = findPlayer(snapshot, playerId);
  const lines = player?.hardwareProductionLines ?? [];
  const nextStart = snapshot.index + 1;
  const targets = useMemo(() => {
    const consoles = snapshot.consoles
      .filter((console) => console.ownerId === playerId && console.active)
      .map((console) => ({
        id: console.id,
        label: `${console.name}（在庫 ${formatUnits(console.inventory, '台')}）`,
      }));
    const projects = snapshot.consoleProjects
      .filter((project) => project.ownerId === playerId && project.status === 'active')
      .map((project) => ({
        id: project.consoleId,
        label: `${project.name}（開発中 / ${dateLabel(project.targetLaunchIndex)}発売予定）`,
      }));
    return [...consoles, ...projects];
  }, [snapshot, playerId]);

  const [assignments, setAssignments] = useState<Record<string, string>>(() =>
    Object.fromEntries(lines.map((line) => [line.id, line.assignedConsoleId ?? ''])),
  );
  const [paused, setPaused] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(lines.map((line) => [line.id, line.paused])),
  );
  const [pending, setPending] = useState<PendingLine[]>([]);
  const [nextTemp, setNextTemp] = useState(1);

  if (!player) return null;
  const actionsFull = queued.length >= ACTIONS_PER_MONTH;
  const alreadyQueued = queued.some(
    (command) => command.type === 'manage-hardware-production-lines',
  );
  const totalCapacity =
    lines.reduce((sum, line) => sum + line.capacity, 0) +
    pending.reduce((sum, line) => sum + line.capacity, 0);
  const runningCapacity =
    lines.reduce(
      (sum, line) => sum + (!paused[line.id] && assignments[line.id] ? line.capacity : 0),
      0,
    ) + pending.reduce((sum, line) => sum + (!line.paused && line.consoleId ? line.capacity : 0), 0);
  const monthlyMaintenance =
    lines.reduce(
      (sum, line) =>
        sum +
        getHardwareProductionLineMaintenanceCost(line.capacity, line.builtIndex ?? 0),
      0,
    ) +
    pending.reduce(
      (sum, line) =>
        sum + getHardwareProductionLineMaintenanceCost(line.capacity, nextStart),
      0,
    );
  const openingCost = pending.reduce(
    (sum, line) => sum + getHardwareProductionLineOpenCost(line.capacity, nextStart),
    0,
  );

  const operations: Extract<ManagementCommand, { type: 'manage-hardware-production-lines' }>['operations'] = [];
  for (const line of lines) {
    const nextAssignment = assignments[line.id] ?? '';
    const nextPaused = paused[line.id] ?? line.paused;
    if (nextAssignment !== (line.assignedConsoleId ?? '')) {
      operations.push({ action: 'assign', lineId: line.id, consoleId: nextAssignment || undefined });
    }
    if (nextPaused !== line.paused) {
      operations.push({ action: nextPaused ? 'pause' : 'resume', lineId: line.id });
    }
  }
  for (const line of pending) {
    operations.push({
      action: 'add',
      capacity: line.capacity,
      consoleId: line.consoleId,
      paused: line.paused,
    });
  }
  const canQueue = operations.length > 0 && !actionsFull && !alreadyQueued;

  const addPending = (capacity: HardwareProductionLineCapacity) => {
    setPending((current) => [
      ...current,
      { tempId: `pending-${nextTemp}`, capacity, paused: false },
    ]);
    setNextTemp((value) => value + 1);
  };

  const updatePending = (tempId: string, patch: Partial<PendingLine>) => {
    setPending((current) =>
      current.map((line) => (line.tempId === tempId ? { ...line, ...patch } : line)),
    );
  };

  const handleSubmit = () => {
    if (!canQueue) return;
    onQueue({ type: 'manage-hardware-production-lines', operations });
  };

  return (
    <ModalShell
      eyebrow="HARDWARE PRODUCTION / 行動1"
      title="ハード生産ライン"
      subtitle="生産ラインは月産能力ぶんを固定で作り、売れなければ在庫になる。割当と休止を管理する。"
      onClose={onClose}
      wide
      footer={
        <div className="mg-footer">
          <span className="mg-footer__note">
            開設費は実行時に一度だけ、維持費は休止中のラインも含めて毎月発生する。実行するまで取り消せる。
          </span>
          <div className="mg-footer__buttons">
            <button type="button" className="button button--ghost-dark" onClick={onClose}>
              やめる
            </button>
            <button
              type="button"
              className="button button--primary"
              disabled={!canQueue}
              onClick={handleSubmit}
            >
              生産ラインを更新（行動1）
            </button>
          </div>
        </div>
      }
    >
      <div className="production-line-summary">
        <div>
          <span>総生産能力</span>
          <strong>{formatUnits(totalCapacity, '台')} / 月</strong>
        </div>
        <div>
          <span>稼働能力</span>
          <strong>{formatUnits(runningCapacity, '台')} / 月</strong>
        </div>
        <div>
          <span>月次維持費</span>
          <strong>{formatOku(monthlyMaintenance, 1)}</strong>
        </div>
        <div>
          <span>今回の開設費</span>
          <strong>{formatOku(openingCost, 1)}</strong>
        </div>
      </div>

      {alreadyQueued ? (
        <p className="mg-alert mg-alert--inside">
          <strong>来月の計画に生産ラインの変更が入っている</strong>
          <span>実行するか、計画から取り消してから追加する。</span>
        </p>
      ) : null}
      {actionsFull ? (
        <p className="mg-alert mg-alert--inside">
          <strong>行動枠が埋まっている</strong>
          <span>計画を1つ取り消してから追加する。</span>
        </p>
      ) : null}

      <div className="production-line-section">
        <h3>保有している生産ライン</h3>
        {lines.length === 0 ? (
          <p className="empty-copy">生産ラインがない。下のボタンから開設する。</p>
        ) : (
          <div className="production-line-list">
            {lines.map((line) => (
              <div className="production-line-row" key={line.id}>
                <div className="production-line-row__head">
                  <div>
                    <span className="mg-label">{CAPACITY_LABEL[line.capacity]}</span>
                    <strong>
                      {formatOku(
                        getHardwareProductionLineMaintenanceCost(
                          line.capacity,
                          line.builtIndex ?? 0,
                        ),
                        2,
                      )}{' '}
                      / 月
                    </strong>
                  </div>
                  <button
                    type="button"
                    className={`mg-choice mg-choice--compact ${paused[line.id] ? 'is-selected' : ''}`}
                    onClick={() =>
                      setPaused((current) => ({ ...current, [line.id]: !current[line.id] }))
                    }
                  >
                    {paused[line.id] ? '休止中' : '稼働中'}
                  </button>
                </div>
                <label className="production-line-row__target">
                  <span>生産する機種</span>
                  <select
                    className="mg-input"
                    value={assignments[line.id] ?? ''}
                    onChange={(event) =>
                      setAssignments((current) => ({ ...current, [line.id]: event.target.value }))
                    }
                  >
                    <option value="">未割当（稼働しない）</option>
                    {targets.map((target) => (
                      <option key={target.id} value={target.id}>
                        {target.label}
                      </option>
                    ))}
                    {(assignments[line.id] ?? '') !== '' &&
                    !targets.some((target) => target.id === assignments[line.id]) ? (
                      <option value={assignments[line.id]}>{assignments[line.id]}（対応なし）</option>
                    ) : null}
                  </select>
                </label>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="production-line-section">
        <h3>生産ラインを追加</h3>
        <div className="production-line-add">
          {HARDWARE_PRODUCTION_LINE_CAPACITIES.map((capacity) => (
            <button
              key={capacity}
              type="button"
              className="button button--ghost-dark"
              onClick={() => addPending(capacity)}
            >
              {CAPACITY_LABEL[capacity]}（開設 {formatOku(getHardwareProductionLineOpenCost(capacity, nextStart), 1)}）
            </button>
          ))}
        </div>
        {pending.length > 0 ? (
          <div className="production-line-list production-line-list--pending">
            {pending.map((line) => (
              <div className="production-line-row" key={line.tempId}>
                <div className="production-line-row__head">
                  <div>
                    <span className="mg-label">{CAPACITY_LABEL[line.capacity]} / 新規</span>
                    <strong>
                      {formatOku(getHardwareProductionLineOpenCost(line.capacity, nextStart), 1)} を開設時に計上
                    </strong>
                  </div>
                  <div className="production-line-row__actions">
                    <button
                      type="button"
                      className={`mg-choice mg-choice--compact ${line.paused ? 'is-selected' : ''}`}
                      onClick={() => updatePending(line.tempId, { paused: !line.paused })}
                    >
                      {line.paused ? '休止で開設' : '稼働で開設'}
                    </button>
                    <button
                      type="button"
                      className="button button--ghost-dark"
                      onClick={() =>
                        setPending((current) => current.filter((item) => item.tempId !== line.tempId))
                      }
                    >
                      取り消し
                    </button>
                  </div>
                </div>
                <label className="production-line-row__target">
                  <span>生産する機種</span>
                  <select
                    className="mg-input"
                    value={line.consoleId ?? ''}
                    onChange={(event) =>
                      updatePending(line.tempId, { consoleId: event.target.value || undefined })
                    }
                  >
                    <option value="">未割当（休止中）</option>
                    {targets.map((target) => (
                      <option key={target.id} value={target.id}>
                        {target.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </ModalShell>
  );
}
