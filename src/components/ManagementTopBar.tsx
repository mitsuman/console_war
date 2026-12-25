import type { CSSProperties } from 'react';
import type { CompanyState, MonthSnapshot } from '../sim/types';
import { END_LABEL, dateLabel } from '../sim/time';
import { formatOku } from '../lib/format';
import { ActionPips } from './ActionPips';
import { HelpIcon, SparkIcon, StepIcon } from './Icons';

interface ManagementTopBarProps {
  company: CompanyState;
  snapshot: MonthSnapshot;
  actionsUsed: number;
  actionsTotal: number;
  gameOver: boolean;
  finishReason: 'complete' | 'bankrupt' | null;
  advanceLabel?: string;
  onAdvance: () => void;
  onOpenFinish: () => void;
  onOpenTutorial: () => void;
  onLeave: () => void;
}

export function ManagementTopBar({
  company,
  snapshot,
  actionsUsed,
  actionsTotal,
  gameOver,
  finishReason,
  advanceLabel,
  onAdvance,
  onOpenFinish,
  onOpenTutorial,
  onLeave,
}: ManagementTopBarProps) {
  const isBankrupt = finishReason === 'bankrupt';
  const primaryLabel = gameOver ? '結果を見る' : (advanceLabel ?? '翌月を実行');
  const primaryTitle = gameOver
    ? 'ここまでの結果を開く'
    : advanceLabel
      ? `${advanceLabel}（${dateLabel(snapshot.index + 1)}）`
      : `${dateLabel(snapshot.index + 1)}の経営を実行`;
  const settingsTitle = gameOver
    ? '会社選択に戻る'
    : advanceLabel === '計画を提出'
      ? '進行状況をファイルに保存して、タイトルへ戻る'
      : '会社選択に戻る（ここまでの経営は保存される）';

  return (
    <header className="management-bar">
      <div className="management-bar__brand">
        <span className="disc-logo" aria-hidden="true" />
        <div className="brand-copy">
          <div className="brand-title">
            ディスクウォーズ <span>199X</span>
          </div>
          <div className="brand-sub">経営モード / TURN-BASED</div>
        </div>
      </div>

      <div
        className="management-bar__company"
        style={{ '--company-color': company.color } as CSSProperties}
      >
        <span className="management-bar__company-pip" aria-hidden="true" />
        <div>
          <span className="management-bar__micro">YOUR COMPANY</span>
          <strong>{company.name}</strong>
        </div>
      </div>

      <div className="management-bar__date">
        <span className="management-bar__micro">LATEST CLOSE</span>
        <strong>{dateLabel(snapshot.index)}</strong>
        <small>
          {gameOver
            ? isBankrupt
              ? '経営破綻で終了'
              : `${END_LABEL}で任期満了`
            : `次の計画 ${dateLabel(snapshot.index + 1)}`}
        </small>
      </div>

      <div className="management-bar__stats">
        <div>
          <span>現金</span>
          <strong>{formatOku(company.cash)}</strong>
        </div>
        <div>
          <span>負債</span>
          <strong>{formatOku(company.debt)}</strong>
        </div>
        <div>
          <span>企業価値</span>
          <strong>{formatOku(company.firmValue, 0)}</strong>
        </div>
      </div>

      <div className="management-bar__actions">
        {gameOver ? null : <ActionPips used={actionsUsed} total={actionsTotal} compact />}
        <button
          type="button"
          className="icon-button management-bar__help"
          onClick={onOpenTutorial}
          aria-label="遊び方"
          title="遊び方"
        >
          <HelpIcon />
        </button>
        <button
          type="button"
          className="button button--ghost management-bar__settings"
          onClick={onLeave}
          title={settingsTitle}
        >
          設定
        </button>
        <button
          type="button"
          className={`button ${gameOver ? 'button--gold' : 'button--primary'} management-bar__cta`}
          onClick={gameOver ? onOpenFinish : onAdvance}
          title={primaryTitle}
        >
          {gameOver ? <SparkIcon /> : <StepIcon />}
          <span>{primaryLabel}</span>
        </button>
      </div>
    </header>
  );
}
