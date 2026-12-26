import { useMemo, useState } from 'react';
import { GENRES, MARKETS, MARKET_IDS } from '../sim/data';
import { ACTIONS_PER_MONTH, getPlatformPerformance, getPlatformSoftwareDemandFactor, getPlayerPortPreview } from '../sim/engine';
import type {
  ConsoleState,
  ManagementCommand,
  MarketId,
  MarketLaunchMode,
  MarketingLevel,
  MonthSnapshot,
  PortPlan,
  Scale,
} from '../sim/types';
import { dateLabel, isYearEndSeason } from '../sim/time';
import { getForeignMarkets } from '../sim/trade';
import { formatOku, formatPercent, formatPrice, formatUnits } from '../lib/format';
import { getMarketConditions } from '../lib/market';
import {
  MANAGEMENT_MARKETING_LABELS,
  MANAGEMENT_SCALE_LABELS,
  findPlayer,
  getDevelopmentLineViews,
  getDefaultGameMarkets,
  getPortCandidates,
} from '../lib/management';
import { MarketConditionsPanel } from './MarketConditionsPanel';
import { ModalShell } from './ModalShell';

interface PortModalProps {
  snapshot: MonthSnapshot;
  playerId: string;
  queued: ManagementCommand[];
  onClose: () => void;
  onQueue: (command: ManagementCommand) => void;
}

const MARKETING_LEVELS: MarketingLevel[] = ['low', 'normal', 'high'];
const MARKETING_SUMMARY: Record<MarketingLevel, string> = {
  low: '広告は控えめ。費用を抑える。',
  normal: '標準的な露出。',
  high: '強い露出。発売時の費用も膨らむ。',
};
const INITIAL_PRINT_SUGGESTION: Record<Scale, number> = {
  small: 5,
  medium: 12,
  large: 25,
};

function totalInstalled(console: ConsoleState): number {
  return MARKET_IDS.reduce((sum, market) => sum + console.installedBase[market], 0);
}

function ownerShortName(snapshot: MonthSnapshot, console: ConsoleState): string {
  return snapshot.companies.find((company) => company.id === console.ownerId)?.shortName ?? '';
}

export function PortGameModal({
  snapshot,
  playerId,
  queued,
  onClose,
  onQueue,
}: PortModalProps) {
  const company = findPlayer(snapshot, playerId);
  const nextStart = snapshot.index + 1;
  const candidates = useMemo(
    () => getPortCandidates(snapshot, playerId, queued),
    [snapshot, playerId, queued],
  );
  const foreignMarkets = useMemo(
    () => getForeignMarkets(company?.home ?? 'na'),
    [company?.home],
  );
  const lineViews = useMemo(
    () => getDevelopmentLineViews(snapshot, playerId, queued),
    [snapshot, playerId, queued],
  );
  const initialCandidate = candidates[0];
  const initialLineId = lineViews.find((view) => !view.busy)?.line.id;

  const [sourceId, setSourceId] = useState(initialCandidate?.game.id ?? '');
  const [targetId, setTargetId] = useState(initialCandidate?.targets[0]?.id ?? '');
  const [lineId, setLineId] = useState<string | undefined>(initialLineId);
  const [marketingLevel, setMarketingLevel] = useState<MarketingLevel>('normal');
  const [markets, setMarkets] = useState<Partial<Record<MarketId, MarketLaunchMode>>>(() =>
    getDefaultGameMarkets(company, foreignMarkets),
  );
  const [initialPrintMode, setInitialPrintMode] = useState<'manual' | 'auto'>('manual');
  const [initialPrintWan, setInitialPrintWan] = useState(
    INITIAL_PRINT_SUGGESTION[initialCandidate?.game.scale ?? 'medium'],
  );
  const [initialPrintTouched, setInitialPrintTouched] = useState(false);

  const selectedCandidate = candidates.find((candidate) => candidate.game.id === sourceId) ?? candidates[0];
  const sourceGame = selectedCandidate?.game;
  const targetConsoles = selectedCandidate?.targets ?? [];
  const targetConsole = targetConsoles.find((console) => console.id === targetId) ?? targetConsoles[0];
  const selectedTargetId = targetConsole?.id ?? '';
  const plan: PortPlan = {
    sourceGameId: sourceGame?.id ?? '',
    platformId: selectedTargetId,
    lineId,
    markets,
    initialPrint: initialPrintMode === 'auto' ? 'auto' : Math.round(initialPrintWan * 10_000),
    marketingLevel,
  };
  const preview = getPlayerPortPreview(snapshot, playerId, plan, nextStart);
  const targetPerformance = targetConsole && sourceGame
    ? getPlatformPerformance(targetConsole.specs, sourceGame.genre, sourceGame.scale, nextStart)
    : undefined;
  const targetDemandFactor = targetConsole
    ? getPlatformSoftwareDemandFactor(targetConsole.specs, nextStart)
    : 1;
  const actionsFull = queued.length >= ACTIONS_PER_MONTH;
  const canQueue = Boolean(sourceGame && targetConsole && preview.ok && !actionsFull);
  const freeLines = lineViews.filter((view) => !view.busy).length;

  if (!sourceGame || !targetConsole) {
    return (
      <ModalShell
        eyebrow="PORT CATALOG / 行動1"
        title="既存タイトルを移植"
        subtitle="発売済みの自社タイトルを別のハード向けに作り直す。"
        onClose={onClose}
        wide
        footer={
          <div className="mg-footer">
            <span className="mg-footer__note">移植は翌月の計画に追加。実行するまで取り消せる。</span>
            <div className="mg-footer__buttons">
              <button type="button" className="button button--ghost-dark" onClick={onClose}>
                やめる
              </button>
            </div>
          </div>
        }
      >
        <div className="mg-alert mg-alert--inside">
          <strong>いま追加できる移植はない</strong>
          <span>
            発売済みの自社オリジナルが、まだ販売中の別ハードへ移植できる状態になると、ここに候補が並ぶ。
            移植版から別機種への再移植はできない。
          </span>
        </div>
      </ModalShell>
    );
  }

  const handleSourceChange = (nextId: string) => {
    setSourceId(nextId);
    const next = candidates.find((candidate) => candidate.game.id === nextId);
    setTargetId(next?.targets[0]?.id ?? '');
    if (next && !initialPrintTouched) {
      setInitialPrintWan(INITIAL_PRINT_SUGGESTION[next.game.scale]);
    }
  };

  const handlePrintMode = (nextMode: 'manual' | 'auto') => {
    setInitialPrintMode(nextMode);
    if (nextMode === 'manual' && !initialPrintTouched) {
      setInitialPrintWan(INITIAL_PRINT_SUGGESTION[sourceGame.scale]);
    }
  };

  const handleMarketMode = (market: MarketId, mode: MarketLaunchMode) => {
    setMarkets((current) => ({ ...current, [market]: mode }));
  };

  const handleSubmit = () => {
    if (!canQueue) return;
    onQueue({
      type: 'port-game',
      sourceGameId: sourceGame.id,
      platformId: targetConsole.id,
      lineId,
      markets,
      initialPrint: initialPrintMode === 'auto' ? 'auto' : Math.round(initialPrintWan * 10_000),
      marketingLevel,
    });
  };

  const sourcePlatformName = selectedCandidate.sourcePlatformName;
  const paysPlatformRoyalty = targetConsole.ownerId !== playerId;
  const platformRoyaltyRate = targetConsole.royaltyRate;

  return (
    <ModalShell
      eyebrow="PORT CATALOG / 行動1"
      title="既存タイトルを移植"
      subtitle="発売済みの自社タイトルを別のハード向けに作り直す。原作の品質とIPを引き継ぎ、移植期間とライン固定費は規模で決まる。"
      onClose={onClose}
      wide
      footer={
        <div className="mg-footer">
          <span className="mg-footer__note">移植は翌月の計画に追加。実行するまで取り消せる。</span>
          <div className="mg-footer__buttons">
            <button type="button" className="button button--ghost-dark" onClick={onClose}>
              やめる
            </button>
            <button
              type="submit"
              form="port-game-form"
              className="button button--primary"
              disabled={!canQueue}
            >
              この移植を計画に追加（行動1）
            </button>
          </div>
        </div>
      }
    >
      <form
        id="port-game-form"
        className="mg-form"
        onSubmit={(event) => {
          event.preventDefault();
          handleSubmit();
        }}
      >
        <div className="mg-form__grid">
          <div className="mg-form__main">
            <div className="mg-field">
              <div className="mg-field__head">
                <label className="mg-label" htmlFor="port-source">
                  移植するタイトル
                </label>
                <span className="mg-field__hint">発売済みの自社オリジナル。移植版は対象外。</span>
              </div>
              <select
                id="port-source"
                className="mg-input"
                value={sourceGame.id}
                onChange={(event) => handleSourceChange(event.target.value)}
              >
                {candidates.map((candidate) => (
                  <option key={candidate.game.id} value={candidate.game.id}>
                    {candidate.game.title} / {candidate.sourcePlatformName} / 累計{' '}
                    {formatUnits(candidate.game.lifetimeUnits, '本')}
                  </option>
                ))}
              </select>
              <div className="port-source-card">
                <div className="port-source-card__head">
                  <div>
                    <span>原作</span>
                    <strong>「{sourceGame.title}」</strong>
                  </div>
                  <span className="mini-tag">
                    {GENRES[sourceGame.genre].name} / {MANAGEMENT_SCALE_LABELS[sourceGame.scale]}
                  </span>
                </div>
                <div className="port-source-card__meta">
                  <span>{sourcePlatformName}</span>
                  <span>{dateLabel(sourceGame.releaseIndex)}発売</span>
                  <span>累計 {formatUnits(sourceGame.lifetimeUnits, '本')}</span>
                  <span>レビュー {sourceGame.quality}</span>
                  <span>{formatPrice(sourceGame.price)}</span>
                </div>
                <small>ジャンル・規模・価格・IPは原作を引き継ぐ。</small>
              </div>
            </div>

            <div className="mg-field">
              <div className="mg-field__head">
                <span className="mg-label">移植先のハード</span>
                <span className="mg-field__hint">高性能ハードは移植版の体験価値も高める</span>
              </div>
              <div className="mg-options mg-options--two" role="group" aria-label="移植先のハード">
                {targetConsoles.map((console) => {
                  const performance = sourceGame
                    ? getPlatformPerformance(console.specs, sourceGame.genre, sourceGame.scale, nextStart)
                    : undefined;
                  const demandFactor = getPlatformSoftwareDemandFactor(console.specs, nextStart);
                  return (
                    <button
                      key={console.id}
                      type="button"
                      className={`mg-choice mg-choice--card ${targetConsole.id === console.id ? 'is-selected' : ''}`}
                      aria-pressed={targetConsole.id === console.id}
                      onClick={() => setTargetId(console.id)}
                    >
                      <strong>{console.name}</strong>
                      <span>
                        {ownerShortName(snapshot, console)} / 実稼働台数 {formatUnits(totalInstalled(console), '台')}
                      </span>
                      <small>
                        ハード性能 +{performance?.qualityBonus ?? 0}点 / ソフト需要 +
                        {Math.round((demandFactor - 1) * 100)}%
                      </small>
                      <small>
                        ライセンス料{' '}
                        {console.ownerId === playerId
                          ? '自社 0%'
                          : formatPercent(console.royaltyRate, 0)}
                      </small>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mg-field">
              <div className="mg-field__head">
                <span className="mg-label">担当する開発ライン</span>
                <span className="mg-field__hint">得意ジャンルと熟練度が移植レビューに効く</span>
              </div>
              {lineViews.length > 0 ? (
                <div className="mg-options mg-options--two" role="group" aria-label="担当する開発ライン">
                  {lineViews.map((view) => {
                    const selected = lineId === view.line.id;
                    return (
                      <button
                        key={view.line.id}
                        type="button"
                        className={`mg-choice mg-choice--card ${selected ? 'is-selected' : ''}`}
                        aria-pressed={selected}
                        disabled={view.busy}
                        title={view.busy ? view.busyReason : undefined}
                        onClick={() => setLineId(view.line.id)}
                      >
                        <strong>
                          {view.line.name}
                          {view.busy ? '（多忙）' : ''}
                        </strong>
                        <span>
                          {GENRES[view.line.specialty].name}専門 / 熟練度 {view.line.proficiency}
                        </span>
                        <small>{view.busy ? view.busyReason : '空き。移植作業を担当する'}</small>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <span className="mg-field__hint">この会社は開発ラインを持っていない。</span>
              )}
            </div>

            <div className="mg-field">
              <div className="mg-field__head">
                <span className="mg-label">宣伝方針</span>
                <span className="mg-field__hint">発売時の広告費が変わる</span>
              </div>
              <div className="mg-options mg-options--three" role="group" aria-label="宣伝方針">
                {MARKETING_LEVELS.map((level) => (
                  <button
                    key={level}
                    type="button"
                    className={`mg-choice mg-choice--card ${marketingLevel === level ? 'is-selected' : ''}`}
                    aria-pressed={marketingLevel === level}
                    onClick={() => setMarketingLevel(level)}
                  >
                    <strong>{MANAGEMENT_MARKETING_LABELS[level]}</strong>
                    <span>{MARKETING_SUMMARY[level]}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="mg-field">
              <div className="mg-field__head">
                <span className="mg-label">初回プレス（発売時の出荷数）</span>
                <span className="mg-field__hint">基本は数量指定。自動なら需要に合わせる</span>
              </div>
              <div className="mg-options mg-options--two" role="group" aria-label="初回プレスの決め方">
                <button
                  type="button"
                  className={`mg-choice mg-choice--card ${initialPrintMode === 'manual' ? 'is-selected' : ''}`}
                  aria-pressed={initialPrintMode === 'manual'}
                  onClick={() => handlePrintMode('manual')}
                >
                  <strong>数量指定</strong>
                  <span>発売月に用意する本数を先に決める</span>
                </button>
                <button
                  type="button"
                  className={`mg-choice mg-choice--card ${initialPrintMode === 'auto' ? 'is-selected' : ''}`}
                  aria-pressed={initialPrintMode === 'auto'}
                  onClick={() => handlePrintMode('auto')}
                >
                  <strong>自動</strong>
                  <span>需要に合わせて発売月の生産を決める</span>
                </button>
              </div>
              {initialPrintMode === 'manual' ? (
                <div className="mg-preview-inline">
                  <label className="mg-label" htmlFor="port-initial-print">
                    初回プレス数
                  </label>
                  <div className="mg-initial-print-row">
                    <input
                      id="port-initial-print"
                      className="mg-input"
                      type="number"
                      min={0}
                      max={1000}
                      step={1}
                      value={initialPrintWan}
                      aria-label="初回プレス数（万本）"
                      onChange={(event) => {
                        setInitialPrintWan(Number(event.target.value || 0));
                        setInitialPrintTouched(true);
                      }}
                    />
                    <span>万本</span>
                    <small>
                      発売月の原価 {formatOku(preview.initialPrintCost ?? 0, 1)}（自動なら通常生産）
                    </small>
                  </div>
                </div>
              ) : null}
            </div>

            <div className="mg-field">
              <div className="mg-field__head">
                <span className="mg-label">海外展開・ローカライズ</span>
                <span className="mg-field__hint">現地化費を払うか、そのまま販売するか、売らないかを選ぶ</span>
              </div>
              <div className="mg-market-strategies">
                {foreignMarkets.map((market) => {
                  const conditions = getMarketConditions(snapshot, market);
                  const mode = markets[market] ?? 'localized';
                  const closed = company?.tradeModes[market] === 'closed';
                  return (
                    <div className="mg-market-strategy" key={market}>
                      <div className="mg-market-strategy__head">
                        <strong>{MARKETS[market].name}市場</strong>
                        <span>
                          現地化費（{MANAGEMENT_SCALE_LABELS[sourceGame.scale]}）{' '}
                          {formatOku(conditions.localizationCosts[sourceGame.scale], 1)}
                        </span>
                      </div>
                      <div className="mg-market-strategy__platform">
                        <span>{targetConsole?.name ?? '選択中ハード'}の実稼働数</span>
                        <strong>{formatUnits(targetConsole?.installedBase[market] ?? 0, '台')}</strong>
                        {targetConsole && conditions.installedBase > 0 ? (
                          <small>
                            {formatPercent(targetConsole.installedBase[market] / conditions.installedBase, 1)}
                          </small>
                        ) : null}
                      </div>
                      <MarketConditionsPanel conditions={conditions} tone="dark" />
                      {closed ? (
                        <small className="mg-market-strategy__closed">
                          現在の販路は販売停止中。初期選択は「現地化しない」。海外販路・為替で再開できる。
                        </small>
                      ) : null}
                      <div className="mg-options mg-options--three" role="group" aria-label={`${MARKETS[market].name}の販売方法`}>
                        {[
                          { value: 'localized' as const, label: '現地化して販売' },
                          { value: 'export' as const, label: '現地化しない' },
                          { value: 'skip' as const, label: '販売しない' },
                        ].map((option) => (
                          <button
                            key={option.value}
                            type="button"
                            className={`mg-choice mg-choice--compact ${mode === option.value ? 'is-selected' : ''}`}
                            aria-pressed={mode === option.value}
                            onClick={() => handleMarketMode(market, option.value)}
                          >
                            {option.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
              <span className="mg-field__hint">
                現地化は発売月ではなく企画時に費用を計上。現地化しない場合は需要が0.65倍になるが費用はかからない。
              </span>
            </div>
          </div>

          <aside className="mg-preview" aria-label="移植プレビュー">
            <div className="mg-preview__top">
              <span className="mg-preview__badge">PORT</span>
              <span className="mg-preview__platform">{targetConsole.name}</span>
            </div>
            <h3>「{sourceGame.title}」</h3>
            <p className="mg-preview__sub">
              原作 {sourcePlatformName} / {GENRES[sourceGame.genre].name} /{' '}
              {MANAGEMENT_SCALE_LABELS[sourceGame.scale]} / {formatPrice(sourceGame.price)} /{' '}
              {MANAGEMENT_MARKETING_LABELS[marketingLevel]}
            </p>

            {!preview.ok ? (
              <div className="mg-alert mg-alert--inside">
                <strong>この移植はまだ実行できない</strong>
                <span>{preview.reason}</span>
              </div>
            ) : null}
            {actionsFull ? (
              <div className="mg-alert mg-alert--inside">
                <strong>行動枠が埋まっている</strong>
                <span>計画を1つ取り消してから追加する。</span>
              </div>
            ) : null}

            {preview.totalBudget > 0 ? (
              <>
                <dl className="mg-preview__stats">
                  <div>
                    <dt>発売予定</dt>
                    <dd>{dateLabel(preview.releaseIndex)}</dd>
                  </div>
                  <div>
                    <dt>移植レビュー</dt>
                    <dd>{preview.qualityExpectation}点</dd>
                  </div>
                  <div>
                    <dt>ハード性能</dt>
                    <dd>
                      品質 +{targetPerformance?.qualityBonus ?? 0}点 / ソフト需要 +
                      {Math.round((targetDemandFactor - 1) * 100)}%
                    </dd>
                  </div>
                  <div>
                    <dt>発売時広告費</dt>
                    <dd>{formatOku(preview.marketingBudget, 1)}</dd>
                  </div>
                  <div>
                    <dt>空き開発ライン</dt>
                    <dd>
                      {freeLines} / {preview.slotsTotal}
                    </dd>
                  </div>
                  <div>
                    <dt>担当ライン</dt>
                    <dd>{preview.lineName ?? '—'}</dd>
                  </div>
                  <div>
                    <dt>初回プレス</dt>
                    <dd>
                      {preview.initialPrintUnits === null || preview.initialPrintUnits === undefined
                        ? '自動'
                        : `${(preview.initialPrintUnits / 10_000).toFixed(0)}万本`}
                    </dd>
                  </div>
                  <div>
                    <dt>海外現地化費</dt>
                    <dd>{formatOku(preview.localizationCost ?? 0, 1)}</dd>
                  </div>
                  <div>
                    <dt>プラットフォーム・ライセンス料</dt>
                    <dd>
                      {paysPlatformRoyalty
                        ? `${formatPercent(platformRoyaltyRate, 0)}（売上から控除）`
                        : '自社ハードのため 0%'}
                    </dd>
                  </div>
                </dl>
                <p className="mg-preview__note">
                  移植費は担当ラインの固定費（開発中は通常の1.2倍）に含まれる。移植は原作のジャンル・規模・価格・IPを引き継ぐ。レビューは原作の評価と移植先の開発難易度、担当ラインの熟練度で決まる。高性能ハードほど移植版のグラフィック・サウンド・ロード性能が体験価値を高める。
                  {isYearEndSeason(preview.releaseIndex) ? ' 発売予定月は年末商戦。需要が大きく膨らむ。' : ''}
                  {preview.lineName
                    ? ` ${preview.lineName}（${preview.lineSpecialty ? GENRES[preview.lineSpecialty].name : ''}専門・熟練度${preview.lineProficiency ?? 0}）が担当。`
                    : ''}
                </p>
              </>
            ) : (
              <p className="mg-preview__note">
                移植元・移植先・開発ラインを選ぶと、ここに発売予定と開発ライン情報が表示される。
              </p>
            )}
          </aside>
        </div>
      </form>
    </ModalShell>
  );
}
