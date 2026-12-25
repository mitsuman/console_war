import { useMemo, useState } from 'react';
import {
  ACTIONS_PER_MONTH,
  getFranchiseList,
  getPlatformDealQuote,
} from '../sim/engine';
import { formatOku, formatPercent, formatUnits } from '../lib/format';
import { dateLabel } from '../sim/time';
import { findPlayer } from '../lib/management';
import type {
  ConsoleState,
  ManagementCommand,
  MonthSnapshot,
  PlatformContractMethod,
} from '../sim/types';
import { ModalShell } from './ModalShell';

interface PlatformContractModalProps {
  snapshot: MonthSnapshot;
  playerId: string;
  queued: ManagementCommand[];
  onClose: () => void;
  onQueue: (command: ManagementCommand) => void;
}

const METHOD_LABELS: Record<PlatformContractMethod, string> = {
  funding: '資金援助',
  royalty: 'ロイヤリティ優遇',
  equity: '資本提携',
};

function installedTotal(console: ConsoleState): number {
  return Object.values(console.installedBase).reduce((sum, value) => sum + value, 0);
}

export function PlatformContractModal({
  snapshot,
  playerId,
  queued,
  onClose,
  onQueue,
}: PlatformContractModalProps) {
  const player = findPlayer(snapshot, playerId);
  const ownConsoles = useMemo(
    () =>
      snapshot.consoles
        .filter((console) => console.ownerId === playerId && console.active)
        .sort((a, b) => installedTotal(b) - installedTotal(a)),
    [snapshot, playerId],
  );
  const franchises = useMemo(
    () =>
      getFranchiseList(snapshot)
        .filter((franchise) => {
          if (!franchise.canSignNextSequel || franchise.ownerId === playerId) return false;
          const owner = snapshot.companies.find((company) => company.id === franchise.ownerId);
          if (!owner || owner.kind !== 'software' || owner.status !== 'active') return false;
          const contracted = (snapshot.platformContracts ?? []).some(
            (contract) =>
              contract.ipId === franchise.ipId &&
              contract.installmentsRemaining > 0 &&
              contract.endIndex >= snapshot.index,
          );
          return !contracted;
        })
        .slice(0, 20),
    [snapshot, playerId],
  );
  const [ipId, setIpId] = useState(franchises[0]?.ipId ?? '');
  const [platformId, setPlatformId] = useState(ownConsoles[0]?.id ?? '');
  const [installments, setInstallments] = useState(1);
  const [method, setMethod] = useState<PlatformContractMethod>('funding');

  if (!player) return null;
  const franchise = franchises.find((item) => item.ipId === ipId) ?? franchises[0];
  const quote =
    franchise && platformId
      ? getPlatformDealQuote(
          snapshot,
          playerId,
          platformId,
          franchise.ownerId,
          franchise.ipId,
          installments,
        )
      : null;
  const actionsFull = queued.length >= ACTIONS_PER_MONTH;
  const alreadyQueued = queued.some(
    (command) =>
      command.type === 'sign-platform-contract' && command.ipId === franchise?.ipId,
  );
  const canFunding = Boolean(quote && player.cash >= quote.funding);
  const canEquity = Boolean(quote && quote.equityAvailable && player.cash >= quote.equityInvestment);
  const canRoyalty = Boolean(quote?.royaltyAvailable);
  const availableMethods: PlatformContractMethod[] = [
    ...(canRoyalty ? (['royalty'] as PlatformContractMethod[]) : []),
    ...(canFunding ? (['funding'] as PlatformContractMethod[]) : []),
    ...(canEquity ? (['equity'] as PlatformContractMethod[]) : []),
  ];
  const effectiveMethod = availableMethods.includes(method)
    ? method
    : availableMethods[0];
  const selectedMethod = effectiveMethod;
  const cashCost =
    selectedMethod === 'funding'
      ? quote?.funding ?? 0
      : selectedMethod === 'equity'
        ? quote?.equityInvestment ?? 0
        : 0;
  const canQueue = Boolean(
    quote &&
      franchise &&
      selectedMethod &&
      !alreadyQueued &&
      !actionsFull &&
      availableMethods.length > 0,
  );

  const handleSubmit = () => {
    if (!canQueue || !quote || !franchise || !selectedMethod) return;
    onQueue({
      type: 'sign-platform-contract',
      ipId: franchise.ipId,
      platformId: quote.platformId,
      method: selectedMethod,
      installments,
    });
  };

  const methodDescription = (candidate: PlatformContractMethod) => {
    if (!quote) return '';
    if (candidate === 'royalty') {
      return quote.royaltyAvailable
        ? `ロイヤルティを${(quote.royaltyDiscount * 100).toFixed(1)}ポイント減免（上限${(quote.maxRoyaltyDiscount * 100).toFixed(1)}）`
        : `必要${(quote.royaltyDiscount * 100).toFixed(1)}ポイント（上限${(quote.maxRoyaltyDiscount * 100).toFixed(1)}）`;
    }
    if (candidate === 'funding') {
      return `資金援助 ${formatOku(quote.funding, 1)}`;
    }
    return quote.equityAvailable
      ? `株式 ${formatPercent(quote.equityStake, 1)} を ${formatOku(quote.equityInvestment, 1)} で取得`
      : `必要${formatPercent(quote.equityStake, 1)}（上限${formatPercent(quote.maxEquityStake, 1)}）`;
  };

  return (
    <ModalShell
      eyebrow="PLATFORM EXCLUSIVITY / 行動1"
      title="販売契約"
      subtitle="人気シリーズの次回作を自社ハードに縛る。資金援助、ロイヤルティ優遇、資本提携から方法を選ぶ。"
      onClose={onClose}
      wide
      footer={
        <div className="mg-footer">
          <span className="mg-footer__note">
            契約は来月実行。対象IPの次の発売（{installments}本）から独占契約が働き、ロイヤルティ優遇は契約期間中の売上に適用される。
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
              この条件で契約（行動1）
            </button>
          </div>
        </div>
      }
    >
      {ownConsoles.length === 0 ? (
        <p className="empty-copy">自社ハードが発売されると、人気ソフトの独占契約を提案できる。</p>
      ) : franchises.length === 0 ? (
        <p className="empty-copy">契約できる人気シリーズがない。</p>
      ) : (
        <div className="mg-form">
          <div className="mg-form__grid">
            <div className="mg-form__main">
              <div className="mg-field">
                <div className="mg-field__head">
                  <label className="mg-label" htmlFor="platform-deal-ip">
                    囲い込むシリーズ
                  </label>
                  <span className="mg-field__hint">累計販売の大きい順</span>
                </div>
                <select
                  id="platform-deal-ip"
                  className="mg-input"
                  value={franchise?.ipId ?? ''}
                  onChange={(event) => setIpId(event.target.value)}
                >
                  {franchises.map((item) => (
                    <option key={item.ipId} value={item.ipId}>
                      {item.ipTitle} / {item.ownerName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="mg-field">
                <div className="mg-field__head">
                  <span className="mg-label">契約する自社ハード</span>
                  <span className="mg-field__hint">発売中の自社ハード</span>
                </div>
                <div className="mg-options mg-options--two" role="group" aria-label="契約する自社ハード">
                  {ownConsoles.map((console) => (
                    <button
                      key={console.id}
                      type="button"
                      className={`mg-choice mg-choice--card ${platformId === console.id ? 'is-selected' : ''}`}
                      aria-pressed={platformId === console.id}
                      onClick={() => setPlatformId(console.id)}
                    >
                      <strong>{console.name}</strong>
                      <span>累計 {formatUnits(installedTotal(console), '台')}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="mg-field">
                <div className="mg-field__head">
                  <span className="mg-label">独占する本数</span>
                  <span className="mg-field__hint">このIPの次の発売本数</span>
                </div>
                <div className="mg-options mg-options--three" role="group" aria-label="独占する本数">
                  {[1, 2, 3].map((count) => (
                    <button
                      key={count}
                      type="button"
                      className={`mg-choice ${installments === count ? 'is-selected' : ''}`}
                      aria-pressed={installments === count}
                      onClick={() => setInstallments(count)}
                    >
                      <strong>次{count}作</strong>
                    </button>
                  ))}
                </div>
              </div>

              <div className="mg-field">
                <div className="mg-field__head">
                  <span className="mg-label">囲い込みの方法</span>
                  <span className="mg-field__hint">資金・ロイヤルティ・株式のどれか</span>
                </div>
                <div className="mg-options mg-options--three" role="group" aria-label="囲い込みの方法">
                  {(['royalty', 'funding', 'equity'] as PlatformContractMethod[]).map(
                    (candidate) => (
                      <button
                        key={candidate}
                        type="button"
                        className={`mg-choice mg-choice--card ${selectedMethod === candidate ? 'is-selected' : ''}`}
                        aria-pressed={selectedMethod === candidate}
                        disabled={!availableMethods.includes(candidate)}
                        onClick={() => setMethod(candidate)}
                      >
                        <strong>{METHOD_LABELS[candidate]}</strong>
                        <span>{methodDescription(candidate)}</span>
                      </button>
                    ),
                  )}
                </div>
                <p className="mg-field__hint">
                  提示条件はソフト会社の受諾水準を満たす。資金援助と資本提携は手元資金から、株式取得は資本取引として処理される。
                </p>
              </div>
            </div>

            <aside className="mg-preview" aria-label="販売契約プレビュー">
              <div className="mg-preview__top">
                <span className="mg-preview__badge">独占契約</span>
                <span className="mg-preview__platform">{franchise?.ownerName}</span>
              </div>
              <h3>{franchise?.ipTitle}</h3>
              <p className="mg-preview__sub">
                {dateLabel(franchise?.latestReleaseIndex ?? 0)} / 累計{' '}
                {formatUnits(franchise?.cumulativeUnits ?? 0, '本')} / 最新作{' '}
                {franchise?.latestTitle}
              </p>
              <dl className="mg-preview__stats">
                <div>
                  <dt>最新作レビュー</dt>
                  <dd>{franchise?.latestQuality}点</dd>
                </div>
                <div>
                  <dt>最新作の累計売上</dt>
                  <dd>{formatOku(franchise?.latestRetailRevenue ?? 0, 1)}</dd>
                </div>
                <div>
                  <dt>契約先の普及台数</dt>
                  <dd>{formatUnits(quote?.targetInstalledBase ?? 0, '台')}</dd>
                </div>
                <div>
                  <dt>最大競合の普及台数</dt>
                  <dd>{formatUnits(quote?.bestAlternativeInstalledBase ?? 0, '台')}</dd>
                </div>
                <div>
                  <dt>ソフト会社の受諾条件</dt>
                  <dd>{formatOku(quote?.requiredCompensation ?? 0, 1)}</dd>
                </div>
              </dl>
              {quote && selectedMethod ? (
                <p className="mg-preview__note">
                  {METHOD_LABELS[selectedMethod]}で契約。{methodDescription(selectedMethod)}。
                  {cashCost > 0 ? ` 必要資金 ${formatOku(cashCost, 1)}。` : ' 追加の資金支出はない。'}
                </p>
              ) : (
                <div className="mg-alert mg-alert--inside">
                  <strong>この条件では契約できない</strong>
                  <span>別のハード、本数、方法を選ぶ。</span>
                </div>
              )}
              {alreadyQueued ? (
                <div className="mg-alert mg-alert--inside">
                  <strong>このIPの契約は来月の計画に入っている</strong>
                  <span>取り消してから組み直す。</span>
                </div>
              ) : null}
              {actionsFull ? (
                <div className="mg-alert mg-alert--inside">
                  <strong>行動枠が埋まっている</strong>
                  <span>計画を1つ取り消してから追加する。</span>
                </div>
              ) : null}
            </aside>
          </div>
        </div>
      )}
    </ModalShell>
  );
}
