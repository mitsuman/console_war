import { useState } from 'react';
import {
  MANAGEMENT_COMPANIES,
  MANAGEMENT_DIFFICULTY_LABELS,
  MANAGEMENT_ROOM_MODES,
  getManagementCompanyInfo,
} from '../lib/management';
import type { ManagementDifficulty, RoomMode } from '../sim/types';
import { ModalShell } from './ModalShell';

interface RoomSetupModalProps {
  seed: number;
  difficulty: ManagementDifficulty;
  onClose: () => void;
  onStart: (roomMode: RoomMode, companyIds: string[]) => void;
}

const DEFAULT_ORDER = ['globe', 'kowa', 'union', 'stardust'];
const COUNTS = [2, 3, 4] as const;

export function RoomSetupModal({ seed, difficulty, onClose, onStart }: RoomSetupModalProps) {
  const [roomMode, setRoomMode] = useState<RoomMode>('hotseat');
  const [count, setCount] = useState<number>(2);
  const [companyIds, setCompanyIds] = useState<string[]>(['globe', 'kowa']);

  const changeCount = (nextCount: number) => {
    setCount(nextCount);
    setCompanyIds((current) => {
      const next = current.slice(0, nextCount);
      const pool = [...MANAGEMENT_COMPANIES.map((company) => company.id), ...DEFAULT_ORDER];
      for (const candidate of pool) {
        if (next.length >= nextCount) break;
        if (!next.includes(candidate)) next.push(candidate);
      }
      return next;
    });
  };

  const updateCompany = (seatIndex: number, companyId: string) => {
    setCompanyIds((current) =>
      current.map((value, index) => (index === seatIndex ? companyId : value)),
    );
  };

  const seats = companyIds.slice(0, count);
  const unique = new Set(seats).size === count;
  const allValid = seats.every((id) => Boolean(getManagementCompanyInfo(id)));
  const canStart = unique && allValid && seats.length === count;

  return (
    <ModalShell
      eyebrow="ROOM PLAY / 2—4 PRESIDENTS"
      title="みんなで経営する"
      subtitle="同じ会社を2人で持つことはできない。社長の数だけ、ソフト会社を選ぶ。"
      onClose={onClose}
      footer={
        <div className="mg-footer">
          <span className="mg-footer__note">
            観測シード {seed} / 難易度 {MANAGEMENT_DIFFICULTY_LABELS[difficulty]}
          </span>
          <div className="mg-footer__buttons">
            <button type="button" className="button button--ghost-dark" onClick={onClose}>
              やめる
            </button>
            <button
              type="button"
              className="button button--primary"
              disabled={!canStart}
              onClick={() => onStart(roomMode, seats)}
            >
              このメンバーで始める
            </button>
          </div>
        </div>
      }
    >
      <div className="room-setup">
        <div className="mg-field">
          <div className="mg-field__head">
            <span className="mg-label">遊び方</span>
            <span className="mg-field__hint">ホットシートは同じ端末。リレーはファイルを渡す。</span>
          </div>
          <div className="mg-options mg-options--two" role="group" aria-label="ルームの遊び方">
            <button
              type="button"
              className={`mg-choice mg-choice--card ${roomMode === 'hotseat' ? 'is-selected' : ''}`}
              aria-pressed={roomMode === 'hotseat'}
              onClick={() => setRoomMode('hotseat')}
            >
              <strong>{MANAGEMENT_ROOM_MODES.hotseat}</strong>
              <span>1台の画面で社長を切り替え、全員の計画をまとめて月を実行する。</span>
            </button>
            <button
              type="button"
              className={`mg-choice mg-choice--card ${roomMode === 'relay' ? 'is-selected' : ''}`}
              aria-pressed={roomMode === 'relay'}
              onClick={() => setRoomMode('relay')}
            >
              <strong>{MANAGEMENT_ROOM_MODES.relay}</strong>
              <span>各社長が計画をファイルで次の社長へ。サーバーなしの非同期ターン。</span>
            </button>
          </div>
        </div>

        <div className="mg-field">
          <div className="mg-field__head">
            <span className="mg-label">社長の人数</span>
            <span className="mg-field__hint">2〜4人</span>
          </div>
          <div className="mg-options mg-options--three" role="group" aria-label="社長の人数">
            {COUNTS.map((value) => (
              <button
                key={value}
                type="button"
                className={`mg-choice mg-choice--compact ${count === value ? 'is-selected' : ''}`}
                aria-pressed={count === value}
                onClick={() => changeCount(value)}
              >
                {value}人
              </button>
            ))}
          </div>
        </div>

        <div className="mg-field">
          <div className="mg-field__head">
            <span className="mg-label">座席と会社</span>
            <span className="mg-field__hint">会社は重複不可</span>
          </div>
          <div className="room-seat-list">
            {seats.map((companyId, index) => {
              const info = getManagementCompanyInfo(companyId);
              const duplicate = seats.indexOf(companyId) !== index;
              return (
                <div className={`room-seat-row ${duplicate ? 'is-invalid' : ''}`} key={index}>
                  <div className="room-seat-row__label">
                    <span className="room-seat-row__seat">社長{index + 1}</span>
                    <span
                      className="room-seat-row__pip"
                      style={{ background: info?.color ?? 'var(--gold)' }}
                      aria-hidden="true"
                    />
                  </div>
                  <select
                    className="mg-input"
                    value={companyId}
                    aria-label={`社長${index + 1}の会社`}
                    onChange={(event) => updateCompany(index, event.target.value)}
                  >
                    {MANAGEMENT_COMPANIES.map((company) => (
                      <option key={company.id} value={company.id}>
                        {company.name}（{company.difficulty}）
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>
        </div>

        {!unique ? (
          <div className="mg-alert mg-alert--inside">
            <strong>同じ会社を2人の社長が選んでいる</strong>
            <span>会社を入れ替えて、全員が別の会社になるようにする。</span>
          </div>
        ) : null}

        <p className="mg-trade-hint">
          {roomMode === 'hotseat'
            ? 'ホットシート：社長の計画は画面に表示される。計画を入れたら「翌月を実行」で全員分をまとめて決算する。'
            : '非同期リレー：社長1から順に計画を提出し、ルームファイルを次の社長へ渡す。最後の社長が提出すると月が決算され、次の月のファイルができる。'}
          {' '}いずれかの参加者が倒産すると、その時点でルーム終了。
        </p>
      </div>
    </ModalShell>
  );
}
