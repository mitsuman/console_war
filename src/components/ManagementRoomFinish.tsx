import type { CSSProperties } from 'react';
import { MARKETS } from '../sim/data';
import type { History, MonthSnapshot, RoomMode } from '../sim/types';
import { END_YEAR, ERA_LABEL, SIMULATION_YEARS, dateLabel } from '../sim/time';
import { formatOku, formatUnits } from '../lib/format';
import { MANAGEMENT_ROOM_MODES } from '../lib/management';
import { ModalShell } from './ModalShell';

interface ManagementRoomFinishProps {
  history: History;
  snapshot: MonthSnapshot;
  playerIds: string[];
  reason: 'complete' | 'bankrupt';
  roomMode: RoomMode;
  onClose: () => void;
  onRestart: () => void;
  onChooseCompany: () => void;
  onWatchSeed: () => void;
  onSaveResultFile: () => void;
}

export function ManagementRoomFinish({
  history,
  snapshot,
  playerIds,
  reason,
  roomMode,
  onClose,
  onRestart,
  onChooseCompany,
  onWatchSeed,
  onSaveResultFile,
}: ManagementRoomFinishProps) {
  const ranked = [...snapshot.companies].sort((a, b) => b.firmValue - a.firmValue);
  const participants = playerIds
    .map((id, seatIndex) => {
      const company = snapshot.companies.find((item) => item.id === id);
      if (!company) return null;
      const rank = ranked.findIndex((item) => item.id === id) + 1;
      const topGame = snapshot.games
        .filter((game) => game.ownerId === id)
        .sort((a, b) => b.lifetimeUnits - a.lifetimeUnits)[0];
      return { seatIndex, company, rank, topGame };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
    .sort((a, b) => b.company.firmValue - a.company.firmValue);
  const winner = participants[0];
  const isComplete = reason === 'complete';
  const anyBankrupt = participants.some((entry) => entry.company.status === 'bankrupt');

  return (
    <ModalShell
      eyebrow={`${MANAGEMENT_ROOM_MODES[roomMode]} / FINAL ROOM REPORT`}
      title="ルーム経営の報告"
      subtitle={`${dateLabel(snapshot.index)}時点。観測シード${history.seed}の参加${participants.length}社をまとめた。`}
      onClose={onClose}
      wide
      footer={
        <div className="finale-actions">
          <span className="finale-seed">観測シード: {history.seed}</span>
          <div className="finale-actions__buttons">
            <button type="button" className="button button--ghost-dark" onClick={onSaveResultFile}>
              結果ファイルを保存
            </button>
            <button type="button" className="button button--ghost-dark" onClick={onWatchSeed}>
              このシードを観戦する
            </button>
            <button type="button" className="button button--ghost-dark" onClick={onChooseCompany}>
              別の会社で始める
            </button>
            <button type="button" className="button button--primary" onClick={onRestart}>
              同じメンバーで再挑戦
            </button>
          </div>
        </div>
      }
    >
      <section className="finale-opening">
        <div className="finale-kicker">
          {MANAGEMENT_ROOM_MODES[roomMode]} / {isComplete ? String(END_YEAR) : 'EARLY END'}
        </div>
        <h3>{isComplete ? `${SIMULATION_YEARS}年間、お疲れさまでした。` : 'ルームは、途中で幕を閉じた。'}</h3>
        <p className="management-finish__deck">
          {isComplete
            ? anyBankrupt
              ? `${END_YEAR}年12月、ルームの任期満了。倒産した社を含め、参加社の記録を並べる。`
              : `${END_YEAR}年12月、全員が任期を終えた。企業価値で社長たちの${SIMULATION_YEARS}年間を並べる。`
            : `${dateLabel(snapshot.index)}、参加者の一人が倒れた。その瞬間にルームは終了。参加社の記録を並べる。`}
        </p>
        {winner ? (
          <div
            className="champion-card management-finish__company"
            style={{ '--company-color': winner.company.color } as CSSProperties}
          >
            <div className="champion-card__crown">ROOM WINNER</div>
            <div className="champion-card__name">{winner.company.name}</div>
            <div className="champion-card__meta">
              <span>社長{winner.seatIndex + 1}</span>
              <span>{MARKETS[winner.company.home].name}拠点</span>
              <strong>
                参加{participants.length}社中 1位 / 総合{winner.rank}位
              </strong>
            </div>
          </div>
        ) : null}
        <div className="final-stats final-stats--room">
          <div>
            <span>参加社数</span>
            <strong>{participants.length}社</strong>
          </div>
          <div>
            <span>途中終了</span>
            <strong>{isComplete ? 'なし' : 'あり'}</strong>
          </div>
          <div>
            <span>総合トップ</span>
            <strong>{formatOku(ranked[0]?.firmValue ?? 0, 0)}</strong>
          </div>
          <div>
            <span>期間</span>
            <strong>{isComplete ? ERA_LABEL : `${dateLabel(snapshot.index)}まで`}</strong>
          </div>
        </div>
      </section>

      <section className="finale-section">
        <div className="finale-section__head">
          <div>
            <div className="eyebrow">THE PRESIDENTS</div>
            <h3>社長たちの最終成績</h3>
          </div>
        </div>
        <div className="room-finish-grid">
          {participants.map((entry, position) => (
            <article
              className={`room-finish-card ${position === 0 ? 'is-winner' : ''}`}
              key={entry.company.id}
              style={{ '--company-color': entry.company.color } as CSSProperties}
            >
              <div className="room-finish-card__top">
                <span>
                  <i aria-hidden="true" /> 社長{entry.seatIndex + 1}
                </span>
                <small>{entry.company.kind === 'hardware' ? 'ハードメーカー' : 'ソフト専業'}</small>
              </div>
              <h4>{entry.company.name}</h4>
              <div className="room-finish-card__figures">
                <div>
                  <span>総合順位</span>
                  <strong>{entry.rank}位</strong>
                </div>
                <div>
                  <span>企業価値</span>
                  <strong>{formatOku(entry.company.firmValue, 0)}</strong>
                </div>
                <div>
                  <span>現金 / 負債</span>
                  <strong>
                    {formatOku(entry.company.cash, 0)} / {formatOku(entry.company.debt, 0)}
                  </strong>
                </div>
                <div>
                  <span>状態</span>
                  <strong
                    className={entry.company.status === 'bankrupt' ? 'is-bankrupt' : 'is-active'}
                  >
                    {entry.company.status === 'bankrupt' ? '倒産' : '存続'}
                  </strong>
                </div>
              </div>
              <p className="room-finish-card__topgame">
                代表作：
                {entry.topGame
                  ? `「${entry.topGame.title}」 ${formatUnits(entry.topGame.lifetimeUnits, '本')}`
                  : 'なし'}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section className="finale-section">
        <div className="finale-section__head">
          <div>
            <div className="eyebrow">FINAL STANDINGS</div>
            <h3>最終企業ランキング</h3>
          </div>
        </div>
        <table className="finale-table finale-table--ranking">
          <thead>
            <tr>
              <th>#</th>
              <th>企業</th>
              <th>業態</th>
              <th>本拠地</th>
              <th className="num">企業価値</th>
            </tr>
          </thead>
          <tbody>
            {ranked.map((company, position) => {
              const seat = participants.find((entry) => entry.company.id === company.id);
              return (
                <tr key={company.id} className={seat ? 'is-participant' : ''}>
                  <td>{position + 1}</td>
                  <td>
                    <span
                      className="table-color-dot"
                      style={{ background: company.color }}
                      aria-hidden="true"
                    />
                    <strong>{company.name}</strong>
                    {seat ? <small>社長{seat.seatIndex + 1}</small> : null}
                  </td>
                  <td>
                    {company.status === 'bankrupt'
                      ? '倒産'
                      : company.kind === 'software'
                        ? 'ソフト専業'
                        : 'ハードメーカー'}
                  </td>
                  <td>{MARKETS[company.home].name}</td>
                  <td className="num">{formatOku(company.firmValue, 0)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <p className="finale-disclaimer">
        本作はフィクションです。企業名・製品名・出来事は実在のものと関係ありません。
      </p>
    </ModalShell>
  );
}
