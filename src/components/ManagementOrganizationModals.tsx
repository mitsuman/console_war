import { useMemo, useState } from 'react';
import { GENRES, GENRE_IDS, MEDIA_PARTS } from '../sim/data';
import {
  ACTIONS_PER_MONTH,
  BANK_INTEREST_RATE_MONTHLY,
  DEVELOPMENT_LINE_CLOSE_COST,
  DEVELOPMENT_LINE_MAINTENANCE,
  DEVELOPMENT_LINE_OPEN_COST,
  HARDWARE_LINE_CLOSE_COST,
  HARDWARE_LINE_MAINTENANCE,
  HARDWARE_LINE_OPEN_COST,
  MAX_DEVELOPMENT_LINES,
  MAX_HARDWARE_LINES,
  MIN_DEVELOPMENT_LINES,
} from '../sim/engine';
import type { GenreId, ManagementCommand, MonthSnapshot } from '../sim/types';
import { dateLabel } from '../sim/time';
import { formatOku, formatPercent } from '../lib/format';
import {
  findPlayer,
  getBankStatus,
  getConsoleJoinCandidates,
  getDevelopmentLineViews,
} from '../lib/management';
import { ModalShell } from './ModalShell';

interface ManagementOrganizationModalProps {
  snapshot: MonthSnapshot;
  playerId: string;
  queued: ManagementCommand[];
  onClose: () => void;
  onQueue: (command: ManagementCommand) => void;
}

export function DevelopmentLinesModal({
  snapshot,
  playerId,
  queued,
  onClose,
  onQueue,
}: ManagementOrganizationModalProps) {
  const company = findPlayer(snapshot, playerId);
  const views = useMemo(
    () => getDevelopmentLineViews(snapshot, playerId, queued),
    [snapshot, playerId, queued],
  );
  const rankedGenres = useMemo<GenreId[]>(() => {
    if (!company) return [...GENRE_IDS];
    return [...GENRE_IDS].sort((a, b) => company.genreAffinity[b] - company.genreAffinity[a]);
  }, [company]);
  const [specialty, setSpecialty] = useState<GenreId>(rankedGenres[0] ?? 'action');
  const actionsFull = queued.length >= ACTIONS_PER_MONTH;
  const queuedLineOperation = queued.some((command) => command.type === 'manage-development-lines');
  const canAct = !actionsFull && !queuedLineOperation;
  const total = views.length;
  const canAdd = canAct && total < MAX_DEVELOPMENT_LINES;

  if (!company) return null;

  const hardwareLines = company.hardwareDevelopmentLines ?? [];
  const activeConsoleProject = snapshot.consoleProjects.find(
    (project) => project.ownerId === playerId && project.status === 'active',
  );
  const queuedConsoleStart = queued.some((command) => command.type === 'start-console');
  const canAddHardware = canAct && hardwareLines.length < MAX_HARDWARE_LINES;
  const canRemoveHardware = canAct && !activeConsoleProject && !queuedConsoleStart;

  return (
    <ModalShell
      eyebrow="STUDIO ORGANIZATION / 行動1"
      title="開発ラインを増減"
      subtitle="ソフト開発ラインは通常のソフト開発を、ハード開発ラインは本体開発を担当する。ハードを作る場合は、先にハード開発ラインを開設する。"
      onClose={onClose}
      wide
      footer={
        <div className="mg-footer">
          <span className="mg-footer__note">
            ラインの開設・閉鎖は翌月の決算に計上。維持費は販管費に含まれる。ハード開発ラインはハード開発中に閉鎖できない。
          </span>
          <div className="mg-footer__buttons">
            <button type="button" className="button button--ghost-dark" onClick={onClose}>
              閉じる
            </button>
          </div>
        </div>
      }
    >
      <div className="mg-lines">
        <section className="mg-lines__section">
          <div className="mg-field__head">
            <span className="mg-label">ハード開発ライン</span>
            <span className="mg-field__hint">
              ハードを作る場合は、先に1本開設する。最大{MAX_HARDWARE_LINES}本。
            </span>
          </div>
          <div className="mg-lines__summary">
            <div>
              <span>現在のハードライン</span>
              <strong>
                {hardwareLines.length}本 / 最大{MAX_HARDWARE_LINES}本
              </strong>
            </div>
            <div>
              <span>維持費</span>
              <strong>1本あたり {HARDWARE_LINE_MAINTENANCE.toFixed(2)}億円 / 月</strong>
            </div>
            <div>
              <span>開設・閉鎖</span>
              <strong>
                開設 {HARDWARE_LINE_OPEN_COST.toFixed(1)}億円 / 閉鎖{' '}
                {HARDWARE_LINE_CLOSE_COST.toFixed(1)}億円
              </strong>
            </div>
          </div>

          {hardwareLines.length > 0 ? (
            <div className="mg-lines__list">
              {hardwareLines.map((line) => (
                <article
                  className={`mg-line-card ${activeConsoleProject ? 'is-busy' : ''}`}
                  key={line.id}
                >
                  <div className="mg-line-card__body">
                    <div className="mg-line-card__title">
                      <strong>{line.name}</strong>
                      <span>ハード開発</span>
                      <small>
                        {activeConsoleProject
                          ? `開発中: ${activeConsoleProject.name}`
                          : queuedConsoleStart
                            ? '来月の計画にハード開発が入っている'
                            : '空き'}
                      </small>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="button button--ghost-dark mg-line-card__remove"
                    disabled={!canRemoveHardware}
                    title={
                      activeConsoleProject
                        ? 'ハードを開発中は閉鎖できない'
                        : queuedConsoleStart
                          ? '来月の計画にハード開発が入っている'
                          : undefined
                    }
                    onClick={() =>
                      onQueue({
                        type: 'manage-development-lines',
                        operation: { action: 'remove-hardware', lineId: line.id },
                      })
                    }
                  >
                    閉鎖
                  </button>
                </article>
              ))}
            </div>
          ) : (
            <p className="mg-field__hint">
              ハード開発ラインは未設置。ハードに参入する前に、ここから開設する。
            </p>
          )}

          {hardwareLines.length === 0 ? (
            <button
              type="button"
              className="button button--primary"
              disabled={!canAddHardware}
              onClick={() =>
                onQueue({
                  type: 'manage-development-lines',
                  operation: { action: 'add-hardware' },
                })
              }
            >
              ハード開発ラインを開設（{HARDWARE_LINE_OPEN_COST.toFixed(1)}億円 / 行動1）
            </button>
          ) : null}
          {activeConsoleProject ? (
            <span className="mg-field__hint">
              「{activeConsoleProject.name}」の開発が終わるまで、このラインは閉鎖できない。
            </span>
          ) : null}
        </section>

        <section className="mg-lines__section">
          <div className="mg-field__head">
            <span className="mg-label">ソフト開発ライン</span>
            <span className="mg-field__hint">通常のソフト開発と新機種参加を担当する。</span>
          </div>
          <div className="mg-lines__summary">
            <div>
              <span>現在のライン</span>
              <strong>
                {total}本 / 最大{MAX_DEVELOPMENT_LINES}本
              </strong>
            </div>
            <div>
              <span>維持費</span>
              <strong>1本あたり {DEVELOPMENT_LINE_MAINTENANCE.toFixed(2)}億円 / 月</strong>
            </div>
            <div>
              <span>開設・閉鎖</span>
              <strong>
                開設 {DEVELOPMENT_LINE_OPEN_COST.toFixed(1)}億円 / 閉鎖{' '}
                {DEVELOPMENT_LINE_CLOSE_COST.toFixed(1)}億円
              </strong>
            </div>
          </div>

          <div className="mg-lines__list">
            {views.map((view) => (
              <article className={`mg-line-card ${view.busy ? 'is-busy' : ''}`} key={view.line.id}>
                <div className="mg-line-card__body">
                  <div className="mg-line-card__title">
                    <strong>{view.line.name}</strong>
                    <span>{GENRES[view.line.specialty].name}専門</span>
                    <small>{view.busy ? view.busyReason : '空き'}</small>
                  </div>
                  <div className="mg-line-card__proficiency">
                    <div>
                      <span>熟練度</span>
                      <strong>{view.line.proficiency}</strong>
                    </div>
                    <div className="mg-line-bar" aria-hidden="true">
                      <span style={{ width: `${view.line.proficiency}%` }} />
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="button button--ghost-dark mg-line-card__remove"
                  disabled={!canAct || view.busy || total <= MIN_DEVELOPMENT_LINES}
                  title={
                    view.busy
                      ? '開発中のラインは閉鎖できない'
                      : total <= MIN_DEVELOPMENT_LINES
                        ? '最後の1本は閉鎖できない'
                        : undefined
                  }
                  onClick={() =>
                    onQueue({
                      type: 'manage-development-lines',
                      operation: { action: 'remove', lineId: view.line.id },
                    })
                  }
                >
                  閉鎖
                </button>
              </article>
            ))}
          </div>

          <section className="mg-lines__add">
            <div className="mg-field__head">
              <span className="mg-label">新しいソフト開発ラインを開設</span>
              <span className="mg-field__hint">
                開設時の熟練度は32。育てるか、得意ジャンルの即戦力として使うか。
              </span>
            </div>
            <div className="mg-options mg-options--genres" role="group" aria-label="新ラインの得意ジャンル">
              {rankedGenres.map((item) => (
                <button
                  key={item}
                  type="button"
                  className={`mg-choice mg-choice--compact ${specialty === item ? 'is-selected' : ''}`}
                  aria-pressed={specialty === item}
                  onClick={() => setSpecialty(item)}
                >
                  {GENRES[item].name}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="button button--primary"
              disabled={!canAdd}
              onClick={() =>
                onQueue({
                  type: 'manage-development-lines',
                  operation: { action: 'add', specialty },
                })
              }
            >
              {GENRES[specialty].name}専門のラインを開設（行動1）
            </button>
          </section>
        </section>

        {actionsFull ? (
          <div className="mg-alert mg-alert--inside">
            <strong>行動枠が埋まっている</strong>
            <span>計画を1つ取り消してから追加する。</span>
          </div>
        ) : queuedLineOperation ? (
          <div className="mg-alert mg-alert--inside">
            <strong>来月の計画にライン変更が入っている</strong>
            <span>ラインの増減は1か月に1回。翌月にもう一度変更できる。</span>
          </div>
        ) : null}
      </div>
    </ModalShell>
  );
}

export function NewConsoleJoinModal({
  snapshot,
  playerId,
  queued,
  onClose,
  onQueue,
}: ManagementOrganizationModalProps) {
  const company = findPlayer(snapshot, playerId);
  const candidates = useMemo(
    () => getConsoleJoinCandidates(snapshot, playerId, snapshot.index + 1),
    [snapshot, playerId],
  );
  const lineViews = useMemo(
    () => getDevelopmentLineViews(snapshot, playerId, queued),
    [snapshot, playerId, queued],
  );
  const rankedGenres = useMemo<GenreId[]>(() => {
    if (!company) return [...GENRE_IDS];
    return [...GENRE_IDS].sort((a, b) => company.genreAffinity[b] - company.genreAffinity[a]);
  }, [company]);
  const [genres, setGenres] = useState<Record<string, GenreId>>(() =>
    Object.fromEntries(candidates.map((candidate) => [candidate.project.id, rankedGenres[0] ?? 'action'])),
  );
  const actionsFull = queued.length >= ACTIONS_PER_MONTH;
  const queuedJoin = queued.some((command) => command.type === 'join-console-project');
  const freeLines = lineViews.filter((view) => !view.busy).length;
  const canAct = !actionsFull && !queuedJoin;

  if (!company) return null;

  return (
    <ModalShell
      eyebrow="NEW PLATFORM / 行動1"
      title="新機種に参加する"
      subtitle="発売前の新機種には、立ち上げタイトルの開発案内が届く。参加するかどうかを自分で決められる。"
      onClose={onClose}
      wide
      footer={
        <div className="mg-footer">
          <span className="mg-footer__note">
            参加すると開発ラインを1本使用。開発ラインの固定費は自社負担、発売時の販促費・ロイヤルティも自社負担。
          </span>
          <div className="mg-footer__buttons">
            <button type="button" className="button button--ghost-dark" onClick={onClose}>
              閉じる
            </button>
          </div>
        </div>
      }
    >
      <div className="console-join">
        <div className="console-join__bar">
          <span>
            空き開発ライン <strong>{freeLines}本</strong>
          </span>
          <span>
            案内が届いている新機種 <strong>{candidates.length}件</strong>
          </span>
          <span>
            開発規模 <strong>大作（自動命名）</strong>
          </span>
        </div>

        {candidates.length === 0 ? (
          <div className="mg-alert mg-alert--inside">
            <strong>参加できる新機種はない</strong>
            <span>競合の新機種開発の噂が流れ、発売18か月前に入ると、ここに案内が届く。</span>
          </div>
        ) : (
          <div className="console-join__list">
            {candidates.map((candidate) => {
              const project = candidate.project;
              const genre = genres[project.id] ?? rankedGenres[0] ?? 'action';
              const canJoinHere = canAct && freeLines > 0;
              return (
                <article className="console-join__row" key={project.id}>
                  <div className="console-join__main">
                    <div className="console-join__head">
                      <div>
                        <span>NEW HARDWARE / {candidate.ownerName}</span>
                        <h3>「{project.name}」</h3>
                      </div>
                      <strong>発売まで {candidate.monthsLeft}か月</strong>
                    </div>
                    <div className="console-join__facts">
                      <span>{dateLabel(project.targetLaunchIndex)}発売予定</span>
                      <span>{MEDIA_PARTS[project.design.media].label}</span>
                      <span>ライセンス料 {formatPercent(project.royaltyRate)}</span>
                      <span>開発ライン固定費：自社負担</span>
                    </div>
                    <div className="console-join__specs">
                      <span>2D {project.specs.twoD}</span>
                      <span>3D {project.specs.threeD}</span>
                      <span>信頼性 {project.specs.reliability}</span>
                      <span>開発難易度 {project.specs.devDifficulty}</span>
                    </div>
                  </div>
                  <div className="console-join__action">
                    <label className="mg-label" htmlFor={`join-genre-${project.id}`}>
                      担当ジャンル
                    </label>
                    <select
                      id={`join-genre-${project.id}`}
                      className="mg-input"
                      value={genre}
                      onChange={(event) =>
                        setGenres((current) => ({
                          ...current,
                          [project.id]: event.target.value as GenreId,
                        }))
                      }
                    >
                      {rankedGenres.map((item) => (
                        <option key={item} value={item}>
                          {GENRES[item].name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="button button--primary"
                      disabled={!canJoinHere}
                      onClick={() =>
                        onQueue({
                          type: 'join-console-project',
                          projectId: project.id,
                          genre,
                        })
                      }
                    >
                      この新機種に参加（行動1）
                    </button>
                    {freeLines === 0 ? (
                      <small>空き開発ラインがない。ラインを1本空けてから参加する。</small>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <p className="console-join__note">
          参加すると、発売元の負担でローンチタイトルを1本開発する。タイトル名は自動で決まり、初回プレスは自動、
          海外販売は通常の海外販路に従う。発売時の販促費と、売上に対するプラットフォームのライセンス料は自社の負担。
        </p>
        {actionsFull ? (
          <div className="mg-alert mg-alert--inside">
            <strong>行動枠が埋まっている</strong>
            <span>計画を1つ取り消してから追加する。</span>
          </div>
        ) : queuedJoin ? (
          <div className="mg-alert mg-alert--inside">
            <strong>来月の計画に新機種参加が入っている</strong>
            <span>新機種への参加は1か月に1件。翌月にもう一度検討できる。</span>
          </div>
        ) : null}
      </div>
    </ModalShell>
  );
}


function formatBankInput(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '';
  return (Math.floor(value * 100) / 100).toString();
}

export function BankModal({
  snapshot,
  playerId,
  queued,
  onClose,
  onQueue,
}: ManagementOrganizationModalProps) {
  const company = findPlayer(snapshot, playerId);
  const bank = company
    ? getBankStatus(company)
    : { availableCredit: 0, canBorrow: false, maxRepayment: 0, monthlyInterest: 0 };
  const initialDirection: 'borrow' | 'repay' =
    bank.availableCredit > 0.01 ? 'borrow' : 'repay';
  const [direction, setDirection] = useState<'borrow' | 'repay'>(initialDirection);
  const [amountText, setAmountText] = useState(() =>
    formatBankInput(
      Math.min(
        10,
        initialDirection === 'borrow' ? bank.availableCredit : bank.maxRepayment,
      ),
    ),
  );
  const actionsFull = queued.length >= ACTIONS_PER_MONTH;
  const queuedBank = queued.some((command) => command.type === 'bank-transaction');
  const canAct = !actionsFull && !queuedBank;
  const hasCapacity = bank.availableCredit > 0.01 || bank.maxRepayment > 0.01;
  const limit = direction === 'borrow' ? bank.availableCredit : bank.maxRepayment;
  const amount = Number(amountText);
  const validAmount =
    amountText.trim() !== '' &&
    Number.isFinite(amount) &&
    amount > 0 &&
    amount <= limit + 0.0001;
  const canQueue = canAct && validAmount;

  let limitReason: string | null = null;
  if (amountText.trim() === '') {
    limitReason = '金額を入力する。';
  } else if (!Number.isFinite(amount) || amount <= 0) {
    limitReason = '0より大きな数値で入力する。';
  } else if (amount > limit + 0.0001) {
    limitReason =
      direction === 'borrow'
        ? `借入余力は${formatOku(limit, 1)}。`
        : `返済可能額は${formatOku(limit, 1)}（借入残高と手元資金の範囲）。`;
  }

  if (!company) return null;

  const afterCash = validAmount
    ? company.cash + (direction === 'borrow' ? amount : -amount)
    : company.cash;
  const afterDebt = validAmount
    ? company.debt + (direction === 'borrow' ? amount : -amount)
    : company.debt;
  const afterInterest = afterDebt * BANK_INTEREST_RATE_MONTHLY;
  const interestDelta = afterInterest - bank.monthlyInterest;

  const changeDirection = (next: 'borrow' | 'repay') => {
    if (next === direction) return;
    setDirection(next);
    const nextLimit = next === 'borrow' ? bank.availableCredit : bank.maxRepayment;
    setAmountText((current) => {
      const value = Number(current);
      if (Number.isFinite(value) && value > 0 && value <= nextLimit + 0.0001) {
        return current;
      }
      return formatBankInput(Math.min(10, nextLimit));
    });
  };

  const predefinedNote =
    direction === 'borrow'
      ? '借入は翌月の月初に実行。月末の借入残高に応じて利息が損益に計上される。'
      : '返済は翌月の月初に実行。借入残高が減ると、その月以降の利息負担が軽くなる。';

  return (
    <ModalShell
      eyebrow="BANKING / 行動1"
      title="銀行借入・返済"
      subtitle="新規の借入は企業価値が0以上のときだけ。返済で利息負担を減らす。どちらも1か月に1回、実行は翌月。"
      onClose={onClose}
      wide
      footer={
        <div className="mg-footer">
          <span className="mg-footer__note">
            月末時点で現金が0以下になると即倒産する。自動借入は行われない。月利は
            {formatPercent(BANK_INTEREST_RATE_MONTHLY, 1)}。
          </span>
          <div className="mg-footer__buttons">
            <button type="button" className="button button--ghost-dark" onClick={onClose}>
              やめる
            </button>
            <button
              type="button"
              className="button button--primary"
              disabled={!canQueue}
              onClick={() =>
                onQueue({
                  type: 'bank-transaction',
                  action: direction,
                  amount,
                })
              }
            >
              {direction === 'borrow' ? '借入' : '返済'}を計画に追加（行動1）
            </button>
          </div>
        </div>
      }
    >
      <div className="mg-form">
        <div className="bank-summary">
          <div>
            <span>借入枠</span>
            <strong>{formatOku(company.creditLine, 1)}</strong>
          </div>
          <div>
            <span>借入残高</span>
            <strong>{formatOku(company.debt, 1)}</strong>
          </div>
          <div>
            <span>借入余力</span>
            <strong>{formatOku(bank.availableCredit, 1)}</strong>
          </div>
          <div>
            <span>返済可能額</span>
            <strong>{formatOku(bank.maxRepayment, 1)}</strong>
          </div>
        </div>

        <div className="mg-form__grid">
          <div className="mg-form__main">
            <div className="mg-field">
              <div className="mg-field__head">
                <span className="mg-label">取引の種類</span>
                <span className="mg-field__hint">1か月に1回。実行は翌月。</span>
              </div>
              <div className="mg-options mg-options--two" role="group" aria-label="銀行取引の種類">
                <button
                  type="button"
                  className={`mg-choice ${direction === 'borrow' ? 'is-selected' : ''}`}
                  aria-pressed={direction === 'borrow'}
                  disabled={!canAct || bank.availableCredit <= 0.01}
                  onClick={() => changeDirection('borrow')}
                >
                  <strong>借入</strong>
                  <span>借入枠の範囲で手元資金を増やす</span>
                  <small>
                    {bank.canBorrow
                      ? `上限 ${formatOku(bank.availableCredit, 1)}`
                      : '企業価値が負のため借入不可'}
                  </small>
                </button>
                <button
                  type="button"
                  className={`mg-choice ${direction === 'repay' ? 'is-selected' : ''}`}
                  aria-pressed={direction === 'repay'}
                  disabled={!canAct || bank.maxRepayment <= 0.01}
                  onClick={() => changeDirection('repay')}
                >
                  <strong>返済</strong>
                  <span>手元資金の範囲で借入残高を減らす</span>
                  <small>上限 {formatOku(bank.maxRepayment, 1)}</small>
                </button>
              </div>
            </div>

            <div className="mg-field">
              <div className="mg-field__head">
                <span className="mg-label" id="bank-amount-label">
                  {direction === 'borrow' ? '借入額' : '返済額'}
                </span>
                <span className="mg-field__hint">上限 {formatOku(limit, 1)}</span>
              </div>
              <div className="bank-amount-row">
                <input
                  className="mg-input"
                  type="number"
                  min="0"
                  step="0.1"
                  value={amountText}
                  aria-labelledby="bank-amount-label"
                  disabled={!canAct || !hasCapacity}
                  onChange={(event) => setAmountText(event.target.value)}
                />
                <span>億円</span>
                <button
                  type="button"
                  className="button button--ghost-dark"
                  disabled={!canAct || limit <= 0}
                  onClick={() => setAmountText(formatBankInput(limit))}
                >
                  上限
                </button>
              </div>
              <p className={`bank-limit-note ${limitReason ? 'is-error' : ''}`}>
                {limitReason ?? predefinedNote}
              </p>
            </div>
          </div>

          <div className="mg-preview">
            <div className="mg-preview__top">
              <span className="mg-preview__badge">
                {direction === 'borrow' ? 'BORROW' : 'REPAY'}
              </span>
              <span className="mg-preview__platform">来月の月初・取引直後</span>
            </div>
            <h3>
              {direction === 'borrow' ? '借入' : '返済'}{' '}
              {validAmount ? formatOku(amount, 1) : '—'}
            </h3>
            <p className="mg-preview__sub">
              取引は翌月の月初に実行。利息は月末の借入残高に応じて損益へ。
            </p>
            <dl className="mg-preview__stats">
              <div>
                <dt>手元資金</dt>
                <dd>{formatOku(afterCash, 1)}</dd>
              </div>
              <div>
                <dt>借入残高</dt>
                <dd>{formatOku(afterDebt, 1)}</dd>
              </div>
              <div>
                <dt>月次利息</dt>
                <dd>{formatOku(afterInterest, 1)}</dd>
              </div>
              <div>
                <dt>利息の増減</dt>
                <dd
                  className={
                    interestDelta > 0
                      ? 'is-negative'
                      : interestDelta < 0
                        ? 'is-positive'
                        : undefined
                  }
                >
                  {interestDelta > 0 ? '+' : ''}
                  {formatOku(interestDelta, 1)}
                </dd>
              </div>
            </dl>
            <p className="mg-preview__note">
              借入枠 {formatOku(company.creditLine, 1)} / 月利{' '}
              {formatPercent(BANK_INTEREST_RATE_MONTHLY, 1)}。返済可能額は借入残高と手元資金の小さい方。
            </p>
          </div>
        </div>

        {actionsFull ? (
          <div className="mg-alert mg-alert--inside">
            <strong>行動枠が埋まっている</strong>
            <span>計画を1つ取り消してから追加する。</span>
          </div>
        ) : queuedBank ? (
          <div className="mg-alert mg-alert--inside">
            <strong>来月の計画に銀行取引が入っている</strong>
            <span>借入・返済は1か月に1回。翌月にもう一度取引できる。</span>
          </div>
        ) : !bank.canBorrow ? (
          <div className="mg-alert mg-alert--inside">
            <strong>企業価値が負のため借入できない</strong>
            <span>
              企業価値は{formatOku(company.firmValue, 1)}。0以上に戻るまで新しい借入れはできない。返済はできる。
            </span>
          </div>
        ) : !hasCapacity ? (
          <div className="mg-alert mg-alert--inside">
            <strong>借入・返済の余地がない</strong>
            <span>借入枠に余力がなく、返済に回せる手元資金もない。</span>
          </div>
        ) : null}
      </div>
    </ModalShell>
  );
}
