import { useMemo, useState } from 'react';
import {
  CPU_PARTS,
  GENRES,
  GENRE_IDS,
  MARKETS,
  MARKET_IDS,
  MEDIA_AVAILABLE_FROM,
  MEDIA_PARTS,
  RAM_PARTS,
  VIDEO_PARTS,
  isMediaAvailable,
} from '../sim/data';
import {
  ACTIONS_PER_MONTH,
  CONSOLE_MARKETING_MONTHS,
  MANAGEMENT_CONSOLE_MARKETING_MAX,
  MANAGEMENT_CONSOLE_PRICE_MAX,
  MANAGEMENT_CONSOLE_PRICE_MIN,
  MANAGEMENT_GAME_ADVERTISING_MAX,
  MANAGEMENT_GAME_PRICE_MAX,
  MANAGEMENT_GAME_PRICE_MIN,
  getPlatformPerformance,
  getPlatformSoftwareDemandFactor,
  getPlayerConsolePriceFloor,
  getPlayerConsolePreview,
  getSequelChoices,
  suggestNewGameTitle,
} from '../sim/engine';
import type {
  ConsoleDesign,
  ConsoleState,
  GamePlan,
  GameState,
  GenreId,
  ManagementCommand,
  MarketingLevel,
  MarketId,
  MarketLaunchMode,
  MonthSnapshot,
  Scale,
  SourcingMode,
} from '../sim/types';
import { dateLabel, isYearEndSeason, yearOf } from '../sim/time';
import { getForeignMarkets } from '../sim/trade';
import { SOURCING_SPECS, getEffectiveFxCostIndex, getFxCostIndex } from '../sim/trade';
import { formatOku, formatPercent, formatPrice, formatUnits } from '../lib/format';
import { getMarketConditions } from '../lib/market';
import { MarketConditionsPanel } from './MarketConditionsPanel';
import {
  MANAGEMENT_MARKETING_LABELS,
  MANAGEMENT_ROYALTY_OPTIONS,
  MANAGEMENT_SCALE_LABELS,
  availableGameSlots,
  defaultConsolePlan,
  getDevelopmentLineViews,
  findPlayer,
  getDefaultGameMarkets,
  platformName,
  previewGameForQueue,
} from '../lib/management';
import { ModalShell } from './ModalShell';

interface ManagementModalProps {
  snapshot: MonthSnapshot;
  playerId: string;
  queued: ManagementCommand[];
  onClose: () => void;
  onQueue: (command: ManagementCommand) => void;
}

const SCALE_SUMMARY: Record<Scale, string> = {
  small: '7か月 / 約1.9億円',
  medium: '14か月 / 約4.8億円',
  large: '20か月 / 約10.5億円',
};

const MARKETING_SUMMARY: Record<MarketingLevel, string> = {
  low: '広告は控えめ。費用を抑える。',
  normal: '標準的な露出。',
  high: '強い露出。発売時の費用も膨らむ。',
};

const MARKETING_LEVELS: MarketingLevel[] = ['low', 'normal', 'high'];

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

function formatSignedPrice(value: number): string {
  if (value === 0) return formatPrice(0);
  return `${value > 0 ? '+' : '−'}${formatPrice(Math.abs(value))}`;
}

function closeFooter(onClose: () => void, note: string) {
  return (
    <div className="mg-footer">
      <span className="mg-footer__note">{note}</span>
      <div className="mg-footer__buttons">
        <button type="button" className="button button--ghost-dark" onClick={onClose}>
          閉じる
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 新作ソフトを企画                                                     */
/* ------------------------------------------------------------------ */

export function NewGameModal({
  snapshot,
  playerId,
  queued,
  onClose,
  onQueue,
}: ManagementModalProps) {
  const company = findPlayer(snapshot, playerId);
  const nextStart = snapshot.index + 1;
  const activeConsoles = useMemo(
    () =>
      snapshot.consoles
        .filter((console) => console.active)
        .sort((a, b) => totalInstalled(b) - totalInstalled(a)),
    [snapshot],
  );
  const rankedGenres = useMemo<GenreId[]>(() => {
    if (!company) return [...GENRE_IDS];
    return [...GENRE_IDS].sort((a, b) => company.genreAffinity[b] - company.genreAffinity[a]);
  }, [company]);
  const initialGenre = rankedGenres[0] ?? 'action';
  const initialPlatform = activeConsoles[0]?.id ?? '';
  const foreignMarkets = useMemo(
    () => getForeignMarkets(company?.home ?? 'na'),
    [company?.home],
  );
  const lineViews = useMemo(
    () => getDevelopmentLineViews(snapshot, playerId, queued),
    [snapshot, playerId, queued],
  );
  const initialLineId = lineViews.find((view) => !view.busy)?.line.id;

  const [genre, setGenre] = useState<GenreId>(initialGenre);
  const [scale, setScale] = useState<Scale>('medium');
  const [platformId, setPlatformId] = useState(initialPlatform);
  const [titleMode, setTitleMode] = useState<'new' | 'sequel'>('new');
  const [title, setTitle] = useState(() => suggestNewGameTitle(snapshot, initialGenre, 1));
  const [sequelIpId, setSequelIpId] = useState<string | undefined>(undefined);
  const [marketingLevel, setMarketingLevel] = useState<MarketingLevel>('normal');
  const [price, setPrice] = useState(5_800);
  const [salt, setSalt] = useState(1);
  const [lineId, setLineId] = useState<string | undefined>(initialLineId);
  const [markets, setMarkets] = useState<Partial<Record<MarketId, MarketLaunchMode>>>(() =>
    getDefaultGameMarkets(company, foreignMarkets),
  );
  const [initialPrintMode, setInitialPrintMode] = useState<'manual' | 'auto'>('manual');
  const [initialPrintWan, setInitialPrintWan] = useState(INITIAL_PRINT_SUGGESTION.medium);
  const [initialPrintTouched, setInitialPrintTouched] = useState(false);

  const sequelChoices = useMemo(
    () => getSequelChoices(snapshot, playerId, genre, nextStart),
    [snapshot, playerId, genre, nextStart],
  );
  const plan: GamePlan = {
    genre,
    scale,
    platformId,
    title: titleMode === 'new' ? title : '',
    sequelIpId: titleMode === 'sequel' ? sequelIpId : undefined,
    lineId,
    markets,
    initialPrint: initialPrintMode === 'auto' ? 'auto' : Math.round(initialPrintWan * 10_000),
    marketingLevel,
    price,
  };
  const preview = previewGameForQueue(snapshot, playerId, plan, queued);
  const platformState = activeConsoles.find((console) => console.id === platformId);
  const platformPerformance = platformState
    ? getPlatformPerformance(platformState.specs, genre, scale, nextStart)
    : undefined;
  const platformDemandFactor = platformState
    ? getPlatformSoftwareDemandFactor(platformState.specs, nextStart)
    : 1;
  const paysPlatformRoyalty = Boolean(platformState && platformState.ownerId !== playerId);
  const platformRoyaltyRate = platformState?.royaltyRate ?? 0;
  const actionsFull = queued.length >= ACTIONS_PER_MONTH;
  const canQueue = preview.ok && !actionsFull;
  const chosenSequel = sequelChoices.find((choice) => choice.ipId === sequelIpId);
  const displayTitle =
    titleMode === 'sequel'
      ? chosenSequel?.nextTitle ?? '続編（未選択）'
      : title.trim() || '無題';
  const slots = availableGameSlots(snapshot, playerId, queued);

  const handleGenre = (nextGenre: GenreId) => {
    setGenre(nextGenre);
    const nextSalt = salt + 1;
    setSalt(nextSalt);
    if (titleMode === 'sequel') {
      const choices = getSequelChoices(snapshot, playerId, nextGenre, nextStart);
      if (choices.length > 0) {
        setSequelIpId(choices[0].ipId);
      } else {
        setTitleMode('new');
        setSequelIpId(undefined);
        setTitle(suggestNewGameTitle(snapshot, nextGenre, nextSalt));
      }
    } else {
      setTitle(suggestNewGameTitle(snapshot, nextGenre, nextSalt));
    }
  };

  const handleTitleMode = (nextMode: 'new' | 'sequel') => {
    if (nextMode === 'sequel') {
      if (sequelChoices.length === 0) return;
      setTitleMode('sequel');
      setSequelIpId(sequelChoices[0].ipId);
    } else {
      setTitleMode('new');
      setSequelIpId(undefined);
      if (!title.trim()) setTitle(suggestNewGameTitle(snapshot, genre, salt + 1));
    }
  };

  const handleReroll = () => {
    const nextSalt = salt + 1;
    setSalt(nextSalt);
    setTitle(suggestNewGameTitle(snapshot, genre, nextSalt));
  };

  const handleScale = (nextScale: Scale) => {
    setScale(nextScale);
    if (initialPrintMode === 'manual' && !initialPrintTouched) {
      setInitialPrintWan(INITIAL_PRINT_SUGGESTION[nextScale]);
    }
  };

  const handlePrintMode = (nextMode: 'manual' | 'auto') => {
    setInitialPrintMode(nextMode);
    if (nextMode === 'manual' && !initialPrintTouched) {
      setInitialPrintWan(INITIAL_PRINT_SUGGESTION[scale]);
    }
  };

  const handleMarketMode = (market: MarketId, mode: MarketLaunchMode) => {
    setMarkets((current) => ({ ...current, [market]: mode }));
  };

  const handleSubmit = () => {
    if (!canQueue) return;
    const command: ManagementCommand = {
      type: 'start-game',
      genre,
      scale,
      platformId,
      title: titleMode === 'new' ? title.trim() : '',
      sequelIpId: titleMode === 'sequel' ? sequelIpId : undefined,
      lineId,
      markets,
      initialPrint: initialPrintMode === 'auto' ? 'auto' : Math.round(initialPrintWan * 10_000),
      marketingLevel,
      price,
    };
    onQueue(command);
  };

  const typeBadge =
    titleMode === 'sequel' ? '続編IP' : preview.isSequel ? '続編IP' : '新規IP';

  return (
    <ModalShell
      eyebrow="NEW SOFTWARE PROJECT / 行動1"
      title="新作ソフトを企画"
      subtitle="ジャンル、規模、販売ハード、価格、初回プレス、海外展開を決める。品質は発売まで確定しない。"
      onClose={onClose}
      wide
      footer={
        <div className="mg-footer">
          <span className="mg-footer__note">翌月の計画に追加。実行するまで取り消せる。</span>
          <div className="mg-footer__buttons">
            <button type="button" className="button button--ghost-dark" onClick={onClose}>
              やめる
            </button>
            <button
              type="submit"
              form="new-game-form"
              className="button button--primary"
              disabled={!canQueue}
            >
              この企画を計画に追加（行動1）
            </button>
          </div>
        </div>
      }
    >
      <form
        id="new-game-form"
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
                <span className="mg-label">ジャンル</span>
                <span className="mg-field__hint">並びは得意ジャンル順。得意ジャンルは品質予想が上がる</span>
              </div>
              <div className="mg-options mg-options--genres" role="group" aria-label="ジャンル">
                {rankedGenres.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={`mg-choice mg-choice--compact ${genre === item ? 'is-selected' : ''}`}
                    aria-pressed={genre === item}
                    onClick={() => handleGenre(item)}
                  >
                    {GENRES[item].name}
                  </button>
                ))}
              </div>
            </div>

            <div className="mg-field">
              <div className="mg-field__head">
                <span className="mg-label">規模</span>
                <span className="mg-field__hint">大作ほど高品質だが、時間と金がかかる</span>
              </div>
              <div className="mg-options mg-options--three" role="group" aria-label="規模">
                {(['small', 'medium', 'large'] as Scale[]).map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={`mg-choice mg-choice--card ${scale === item ? 'is-selected' : ''}`}
                    aria-pressed={scale === item}
                    onClick={() => handleScale(item)}
                  >
                    <strong>{MANAGEMENT_SCALE_LABELS[item]}</strong>
                    <span>{SCALE_SUMMARY[item]}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="mg-field">
              <div className="mg-field__head">
                <span className="mg-label">販売ハード</span>
                <span className="mg-field__hint">高性能ハードはソフトの品質と需要を押し上げる</span>
              </div>
              {activeConsoles.length > 0 ? (
                <div className="mg-options mg-options--two" role="group" aria-label="販売ハード">
                  {activeConsoles.map((console) => {
                    const performance = getPlatformPerformance(console.specs, genre, scale, nextStart);
                    const demandFactor = getPlatformSoftwareDemandFactor(console.specs, nextStart);
                    return (
                      <button
                        key={console.id}
                        type="button"
                        className={`mg-choice mg-choice--card ${platformId === console.id ? 'is-selected' : ''}`}
                        aria-pressed={platformId === console.id}
                        onClick={() => setPlatformId(console.id)}
                      >
                        <strong>{console.name}</strong>
                        <span>
                          {ownerShortName(snapshot, console)} / 実稼働台数 {formatUnits(totalInstalled(console), '台')}
                        </span>
                        <small>
                          ハード性能 +{performance.qualityBonus}点 / ソフト需要 +{Math.round((demandFactor - 1) * 100)}%
                        </small>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="mg-alert">
                  <strong>販売できるハードがない</strong>
                  <span>発売中のハードが現れるまで待つ必要がある。</span>
                </div>
              )}
            </div>

            <div className="mg-field">
              <div className="mg-field__head">
                <span className="mg-label">担当する開発ライン</span>
                <span className="mg-field__hint">得意ジャンルと熟練度が品質を左右する</span>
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
                        <small>{view.busy ? view.busyReason : '空き。得意ジャンルなら品質補正が大きい'}</small>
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
                <span className="mg-label">新規IP / 続編</span>
                <span className="mg-field__hint">ヒットIPの続編は、発売時の注目を集める</span>
              </div>
              <div className="mg-options mg-options--two">
                <button
                  type="button"
                  className={`mg-choice mg-choice--card ${titleMode === 'new' ? 'is-selected' : ''}`}
                  aria-pressed={titleMode === 'new'}
                  onClick={() => handleTitleMode('new')}
                >
                  <strong>新規IP</strong>
                  <span>新しいタイトルを作る</span>
                </button>
                <button
                  type="button"
                  className={`mg-choice mg-choice--card ${titleMode === 'sequel' ? 'is-selected' : ''}`}
                  aria-pressed={titleMode === 'sequel'}
                  disabled={sequelChoices.length === 0}
                  onClick={() => handleTitleMode('sequel')}
                  title={sequelChoices.length === 0 ? 'このジャンルに続編を作れるヒットIPはない' : undefined}
                >
                  <strong>続編IP</strong>
                  <span>
                    {sequelChoices.length > 0
                      ? `${sequelChoices.length}本の候補`
                      : 'このジャンルに候補なし'}
                  </span>
                </button>
              </div>
            </div>

            {titleMode === 'new' ? (
              <div className="mg-field">
                <label className="mg-label" htmlFor="mg-game-title">
                  タイトル
                </label>
                <div className="mg-title-row">
                  <input
                    id="mg-game-title"
                    className="mg-input"
                    type="text"
                    maxLength={24}
                    value={title}
                    placeholder="新作のタイトル"
                    onChange={(event) => setTitle(event.target.value)}
                  />
                  <button type="button" className="button button--ghost-dark" onClick={handleReroll}>
                    候補を変える
                  </button>
                </div>
                <span className="mg-field__hint">最大24文字。ほかの作品と同じタイトルは使えない。</span>
              </div>
            ) : sequelChoices.length > 0 ? (
              <div className="mg-field">
                <span className="mg-label">続編にするIP</span>
                <div className="mg-options mg-options--two" role="group" aria-label="続編IP">
                  {sequelChoices.map((choice) => (
                    <button
                      key={choice.ipId}
                      type="button"
                      className={`mg-choice mg-choice--card ${sequelIpId === choice.ipId ? 'is-selected' : ''}`}
                      aria-pressed={sequelIpId === choice.ipId}
                      onClick={() => setSequelIpId(choice.ipId)}
                    >
                      <strong>{choice.nextTitle}</strong>
                      <span>
                        前作「{choice.latestTitle}」 / 累計 {formatUnits(choice.latestLifetimeUnits, '本')}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mg-alert">
                <strong>続編を作れるヒットIPがない</strong>
                <span>このジャンルで累計50万本を超え、発売から8か月経った自社IPが必要。</span>
              </div>
            )}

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
                <label className="mg-label" htmlFor="mg-game-price">
                  ソフト価格
                </label>
                <strong className="mg-field__value">{formatPrice(price)}</strong>
              </div>
              <input
                id="mg-game-price"
                className="mg-range"
                type="range"
                min={MANAGEMENT_GAME_PRICE_MIN}
                max={MANAGEMENT_GAME_PRICE_MAX}
                step={100}
                value={price}
                aria-label="ソフト価格"
                onChange={(event) => setPrice(Number(event.target.value))}
              />
              <div className="mg-range__scale">
                <span>{formatPrice(MANAGEMENT_GAME_PRICE_MIN)}</span>
                <span>高価格</span>
                <span>{formatPrice(MANAGEMENT_GAME_PRICE_MAX)}</span>
              </div>
              <span className="mg-field__hint">
                高くすると1本あたりの売上は増えるが、需要は減る。発売後も「価格を調整」で変更できる。
              </span>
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
                  <label className="mg-label" htmlFor="mg-initial-print">
                    初回プレス数
                  </label>
                  <div className="mg-initial-print-row">
                    <input
                      id="mg-initial-print"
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
                          現地化費（{MANAGEMENT_SCALE_LABELS[scale]}）{' '}
                          {formatOku(conditions.localizationCosts[scale], 1)}
                        </span>
                      </div>
                      {platformState ? (
                        <div className="mg-market-strategy__platform">
                          <span>{platformState.name}の実稼働数</span>
                          <strong>{formatUnits(platformState.installedBase[market], '台')}</strong>
                          {conditions.installedBase > 0 ? (
                            <small>
                              {formatPercent(platformState.installedBase[market] / conditions.installedBase, 1)}
                            </small>
                          ) : null}
                        </div>
                      ) : null}
                      <MarketConditionsPanel conditions={conditions} tone="dark" />
                      {closed ? (
                        <small className="mg-market-strategy__closed">
                          現在の販路は販売停止中。初期選択は「現地化しない」。海外販路・為替で再開できる。
                        </small>
                      ) : null}
                      <div className="mg-options mg-options--three" role="group" aria-label={`${MARKETS[market].name}の販売方法`}>
                        {(
                          [
                            { value: 'localized' as const, label: '現地化して販売' },
                            { value: 'export' as const, label: '現地化しない' },
                            { value: 'skip' as const, label: '販売しない' },
                          ]
                        ).map((option) => (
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

          <aside className="mg-preview" aria-label="企画プレビュー">
            <div className="mg-preview__top">
              <span className="mg-preview__badge">{typeBadge}</span>
              <span className="mg-preview__platform">{platformName(snapshot, platformId) || 'ハード未選択'}</span>
            </div>
            <h3>{displayTitle}</h3>
            <p className="mg-preview__sub">
              {GENRES[genre].name} / {MANAGEMENT_SCALE_LABELS[scale]} /{' '}
              {MANAGEMENT_MARKETING_LABELS[marketingLevel]} / {formatPrice(price)}
              {preview.isSequel ? ` / IP補正 +${Math.round((preview.ipBonus - 1) * 100)}%` : ''}
            </p>

            {!preview.ok ? (
              <div className="mg-alert mg-alert--inside">
                <strong>この企画はまだ実行できない</strong>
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
                    <dt>予想レビュー</dt>
                    <dd>{preview.qualityExpectation}点前後</dd>
                  </div>
                  <div>
                    <dt>ハード性能</dt>
                    <dd>
                      品質 +{platformPerformance?.qualityBonus ?? 0}点 / ソフト需要 +
                      {Math.round((platformDemandFactor - 1) * 100)}%
                    </dd>
                  </div>
                  <div>
                    <dt>発売時広告費</dt>
                    <dd>{formatOku(preview.marketingBudget, 1)}</dd>
                  </div>
                  <div>
                    <dt>空き開発ライン</dt>
                    <dd>{slots} / {preview.slotsTotal}</dd>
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
                      {platformState
                        ? paysPlatformRoyalty
                          ? `${formatPercent(platformRoyaltyRate, 0)}（売上から控除）`
                          : '自社ハードのため 0%'
                        : '—'}
                    </dd>
                  </div>
                </dl>
                <p className="mg-preview__note">
                  開発費は担当ラインの固定費（開発中は通常の1.2倍）に含まれる。開発は自動で進み、発売予定月に市場へ出る。レビューは発売まで確定しない。
                  {isYearEndSeason(preview.releaseIndex) ? ' 発売予定月は年末商戦。需要が大きく膨らむ。' : ''}
                  {preview.lineName
                    ? ` ${preview.lineName}（${preview.lineSpecialty ? GENRES[preview.lineSpecialty].name : ''}専門・熟練度${preview.lineProficiency ?? 0}）が担当。`
                    : ''}
                  高性能ハードほどグラフィック・サウンド・ロード性能がソフトのボリュームと体験価値を高め、品質と需要に反映される。
                </p>
              </>
            ) : (
              <p className="mg-preview__note">
                入力内容を直すと、ここに発売予定と開発ライン情報が表示される。
              </p>
            )}
          </aside>
        </div>
      </form>
    </ModalShell>
  );
}

/* ------------------------------------------------------------------ */
/* ハードを設計する                                                     */
/* ------------------------------------------------------------------ */

export function ConsoleModal({
  snapshot,
  playerId,
  queued,
  onClose,
  onQueue,
}: ManagementModalProps) {
  const nextStart = snapshot.index + 1;
  const company = findPlayer(snapshot, playerId);
  const basePlan = useMemo(() => defaultConsolePlan(snapshot, playerId), [snapshot, playerId]);
  const [name, setName] = useState(basePlan.name);
  const [design, setDesign] = useState<ConsoleDesign>(basePlan.design);
  const [sourcing, setSourcing] = useState<SourcingMode>(basePlan.sourcing ?? 'domestic');
  const [price, setPrice] = useState(basePlan.price);
  const [launchMarketing, setLaunchMarketing] = useState(basePlan.launchMarketing);
  const [royaltyRate, setRoyaltyRate] = useState(basePlan.royaltyRate);
  const hardwareLine = company?.hardwareDevelopmentLines?.[0];

  const plan = {
    name,
    design,
    sourcing,
    price,
    launchMarketing,
    royaltyRate,
    hardwareLineId: hardwareLine?.id,
  };
  const preview = getPlayerConsolePreview(snapshot, playerId, plan, nextStart);
  const queuedConsole = queued.some((command) => command.type === 'start-console');
  const actionsFull = queued.length >= ACTIONS_PER_MONTH;
  const nameMissing = name.trim().length === 0;
  const canQueue = preview.ok && !queuedConsole && !actionsFull && !nameMissing;
  const isSoftware = company?.kind === 'software';
  const title = isSoftware ? 'ハード参入：本体を設計する' : '次世代機を設計する';

  const updateDesign = (partial: Partial<ConsoleDesign>) => {
    setDesign((previous) => ({ ...previous, ...partial }));
  };

  const handleSubmit = () => {
    if (!canQueue) return;
    const command: ManagementCommand = {
      type: 'start-console',
      name: name.trim(),
      design,
      sourcing,
      price,
      launchMarketing,
      royaltyRate,
      hardwareLineId: hardwareLine?.id,
    };
    onQueue(command);
  };

  const fxIndex = getFxCostIndex(nextStart);
  const effectiveFxIndex = getEffectiveFxCostIndex(nextStart, company?.fxHedgeMonths ?? 0);
  const sourcingSpec = SOURCING_SPECS[sourcing];
  const specs: Array<{ label: string; value: number; caution?: boolean }> = [
    { label: '2D', value: preview.specs.twoD },
    { label: '3D', value: preview.specs.threeD },
    { label: '音', value: preview.specs.audio },
    { label: 'ロード', value: preview.specs.load },
    { label: '信頼性', value: preview.specs.reliability },
    { label: '開発難易度', value: preview.specs.devDifficulty, caution: true },
  ];

  return (
    <ModalShell
      eyebrow="HARDWARE R&D / 行動1"
      title={title}
      subtitle="ハード開発ラインが本体を設計する。部品を選び、本体価格と広告費を決める。看板ソフト1本が同時に開発に入る。"
      onClose={onClose}
      wide
      footer={
        <div className="mg-footer">
          <span className="mg-footer__note">開発は自動で進み、発売予定月に市場へ出る。</span>
          <div className="mg-footer__buttons">
            <button type="button" className="button button--ghost-dark" onClick={onClose}>
              やめる
            </button>
            <button
              type="submit"
              form="console-form"
              className="button button--primary"
              disabled={!canQueue}
            >
              {isSoftware ? 'この設計でハードに参入（行動1）' : 'この設計で開発を開始（行動1）'}
            </button>
          </div>
        </div>
      }
    >
      <form
        id="console-form"
        className="mg-form"
        onSubmit={(event) => {
          event.preventDefault();
          handleSubmit();
        }}
      >
        <div className="mg-form__grid">
          <div className="mg-form__main">
            <div className="mg-field">
              <label className="mg-label" htmlFor="mg-console-name">
                本体名
              </label>
              <input
                id="mg-console-name"
                className="mg-input"
                type="text"
                maxLength={20}
                value={name}
                placeholder="新しいハードの名前"
                onChange={(event) => setName(event.target.value)}
              />
            </div>

            <div className="mg-field">
              <div className="mg-field__head">
                <span className="mg-label">CPU</span>
                <span className="mg-field__hint">自社設計は高性能だが、開発期間と費用が増える</span>
              </div>
              <div className="mg-options mg-options--three" role="group" aria-label="CPU">
                {(['legacy16', 'licensed32', 'custom32'] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={`mg-choice mg-choice--card ${design.cpu === item ? 'is-selected' : ''}`}
                    aria-pressed={design.cpu === item}
                    onClick={() => updateDesign({ cpu: item })}
                  >
                    <strong>{CPU_PARTS[item].label}</strong>
                    <span>{CPU_PARTS[item].description}</span>
                    <small>部品原価 {formatPrice(CPU_PARTS[item].cost)} / 台</small>
                  </button>
                ))}
              </div>
            </div>

            <div className="mg-field">
              <div className="mg-field__head">
                <span className="mg-label">映像チップ</span>
                <span className="mg-field__hint">2Dと3Dのどちらを伸ばすか</span>
              </div>
              <div className="mg-options mg-options--three" role="group" aria-label="映像チップ">
                {(['sprite', 'hybrid', 'polygon'] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={`mg-choice mg-choice--card ${design.video === item ? 'is-selected' : ''}`}
                    aria-pressed={design.video === item}
                    onClick={() => updateDesign({ video: item })}
                  >
                    <strong>{VIDEO_PARTS[item].label}</strong>
                    <span>{VIDEO_PARTS[item].description}</span>
                    <small>部品原価 {formatPrice(VIDEO_PARTS[item].cost)} / 台</small>
                  </button>
                ))}
              </div>
            </div>

            <div className="mg-field">
              <div className="mg-field__head">
                <span className="mg-label">記録メディア</span>
                <span className="mg-field__hint">ROMからCD、DVDへ。解禁年がある</span>
              </div>
              <div className="mg-options mg-options--two" role="group" aria-label="記録メディア">
                {(['cartridge', 'cd1x', 'cd2x', 'cd4x', 'dvd'] as const).map((item) => {
                  const available = isMediaAvailable(item, yearOf(nextStart));
                  return (
                    <button
                      key={item}
                      type="button"
                      className={`mg-choice mg-choice--card ${design.media === item ? 'is-selected' : ''}`}
                      aria-pressed={design.media === item}
                      disabled={!available}
                      title={available ? undefined : `${MEDIA_AVAILABLE_FROM[item]}年解禁`}
                      onClick={() => updateDesign({ media: item })}
                    >
                      <strong>{MEDIA_PARTS[item].label}</strong>
                      <span>{MEDIA_PARTS[item].description}</span>
                      <small>
                        部品原価 {formatPrice(MEDIA_PARTS[item].cost)} / 台
                        {available ? '' : ` / ${MEDIA_AVAILABLE_FROM[item]}年解禁`}
                      </small>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mg-field">
              <div className="mg-field__head">
                <span className="mg-label">RAM</span>
                <span className="mg-field__hint">容量は処理性能とロード時間に効く</span>
              </div>
              <div className="mg-options mg-options--three" role="group" aria-label="RAM">
                {(['low', 'mid', 'high'] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={`mg-choice mg-choice--card ${design.ram === item ? 'is-selected' : ''}`}
                    aria-pressed={design.ram === item}
                    onClick={() => updateDesign({ ram: item })}
                  >
                    <strong>{RAM_PARTS[item].label}</strong>
                    <span>2D +{RAM_PARTS[item].twoD} / 3D +{RAM_PARTS[item].threeD}</span>
                    <small>部品原価 {formatPrice(RAM_PARTS[item].cost)} / 台</small>
                  </button>
                ))}
              </div>
            </div>

            <div className="mg-field">
              <div className="mg-field__head">
                <span className="mg-label">生産・調達</span>
                <span className="mg-field__hint">原価・信頼性・開発期間・為替リスクが変わる</span>
              </div>
              <div className="mg-options mg-options--three" role="group" aria-label="生産・調達">
                {(['inhouse', 'domestic', 'overseas'] as SourcingMode[]).map((mode) => {
                  const spec = SOURCING_SPECS[mode];
                  const bomPct = Math.round(spec.bomMultiplier * 100);
                  const rndSign = spec.rndBudgetDelta >= 0 ? '+' : '';
                  const monthSign = spec.devMonthsDelta >= 0 ? '+' : '';
                  return (
                    <button
                      key={mode}
                      type="button"
                      className={`mg-choice mg-choice--card ${sourcing === mode ? 'is-selected' : ''}`}
                      aria-pressed={sourcing === mode}
                      onClick={() => setSourcing(mode)}
                    >
                      <strong>{spec.label}</strong>
                      <span>{spec.description}</span>
                      <small>
                        原価 {bomPct}% / 信頼性 {spec.reliabilityDelta >= 0 ? '+' : ''}
                        {spec.reliabilityDelta} / 期間 {monthSign}
                        {spec.devMonthsDelta}か月 / 予算 {rndSign}
                        {spec.rndBudgetDelta}億
                      </small>
                    </button>
                  );
                })}
              </div>
              {sourcing === 'overseas' ? (
                <span className="mg-field__hint">
                  為替コスト指数 翌月 {fxIndex.toFixed(2)} / ヘッジ適用後{' '}
                  {effectiveFxIndex.toFixed(2)}（既存のヘッジ契約を反映）。
                </span>
              ) : null}
            </div>

            <div className="mg-field">
              <div className="mg-field__head">
                <span className="mg-label">仕様の選択</span>
                <span className="mg-field__hint">互換性と地域ロックは、原価・需要・並行輸入に影響する</span>
              </div>
              <div className="mg-toggle-grid">
                <div className="mg-toggle-block">
                  <span className="mg-field__hint">前世代互換</span>
                  <div className="mg-options mg-options--two" role="group" aria-label="前世代互換">
                    <button
                      type="button"
                      className={`mg-choice mg-choice--compact ${!design.backwardCompatible ? 'is-selected' : ''}`}
                      aria-pressed={!design.backwardCompatible}
                      onClick={() => updateDesign({ backwardCompatible: false })}
                    >
                      なし
                    </button>
                    <button
                      type="button"
                      className={`mg-choice mg-choice--compact ${design.backwardCompatible ? 'is-selected' : ''}`}
                      aria-pressed={design.backwardCompatible}
                      onClick={() => updateDesign({ backwardCompatible: true })}
                    >
                      あり
                    </button>
                  </div>
                </div>
                <div className="mg-toggle-block">
                  <span className="mg-field__hint">地域ロック</span>
                  <div className="mg-options mg-options--two" role="group" aria-label="地域ロック">
                    <button
                      type="button"
                      className={`mg-choice mg-choice--compact ${design.regionLock ? 'is-selected' : ''}`}
                      aria-pressed={design.regionLock}
                      onClick={() => updateDesign({ regionLock: true })}
                    >
                      あり
                    </button>
                    <button
                      type="button"
                      className={`mg-choice mg-choice--compact ${!design.regionLock ? 'is-selected' : ''}`}
                      aria-pressed={!design.regionLock}
                      onClick={() => updateDesign({ regionLock: false })}
                    >
                      なし
                    </button>
                  </div>
                </div>
              </div>
              <span className="mg-field__hint">
                前世代互換：原価・開発期間が増えるが、信頼性と互換性が上がる。
                地域ロックなし：海外需要 +3%、並行輸入流出 +4%。あり：海外需要 −1%、流出なし。
              </span>
            </div>

            <div className="mg-field">
              <div className="mg-field__head">
                <label className="mg-label" htmlFor="mg-console-price">
                  本体価格
                </label>
                <strong className="mg-field__value">{formatPrice(price)}</strong>
              </div>
              <input
                id="mg-console-price"
                className="mg-range"
                type="range"
                min={MANAGEMENT_CONSOLE_PRICE_MIN}
                max={MANAGEMENT_CONSOLE_PRICE_MAX}
                step={1_000}
                value={price}
                onChange={(event) => setPrice(Number(event.target.value))}
              />
              <div className="mg-range__scale">
                <span>{formatPrice(MANAGEMENT_CONSOLE_PRICE_MIN)}</span>
                <span>高価格</span>
                <span>{formatPrice(MANAGEMENT_CONSOLE_PRICE_MAX)}</span>
              </div>
            </div>

            <div className="mg-field">
              <div className="mg-field__head">
                <span className="mg-label">発売時広告費</span>
                <span className="mg-field__hint">テレビCM・雑誌・店頭展開の予算</span>
              </div>
              <div className="mg-options mg-options--three" role="group" aria-label="発売時広告費">
                {([6, 14, 24] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={`mg-choice mg-choice--compact ${launchMarketing === value ? 'is-selected' : ''}`}
                    aria-pressed={launchMarketing === value}
                    onClick={() => setLaunchMarketing(value)}
                  >
                    {value}億円
                  </button>
                ))}
              </div>
            </div>

            <div className="mg-field">
              <div className="mg-field__head">
                <span className="mg-label">サードパーティ・ライセンス料</span>
                <span className="mg-field__hint">低くすると参入しやすいが、1本あたりの収入は減る</span>
              </div>
              <div className="mg-options mg-options--four" role="group" aria-label="ライセンス料">
                {MANAGEMENT_ROYALTY_OPTIONS.map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={`mg-choice mg-choice--compact ${royaltyRate === value ? 'is-selected' : ''}`}
                    aria-pressed={royaltyRate === value}
                    onClick={() => setRoyaltyRate(value)}
                  >
                    {formatPercent(value)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <aside className="mg-preview" aria-label="ハード設計プレビュー">
            <div className="mg-preview__top">
              <span className="mg-preview__badge">
                {isSoftware ? '初参入' : '次世代機'}
              </span>
              <span className="mg-preview__platform">{name.trim() || '無題のハード'}</span>
            </div>
            <h3>{name.trim() || '無題のハード'}</h3>
            <p className="mg-preview__sub">
              {preview.devMonths}か月開発 / {dateLabel(preview.targetLaunchIndex)}発売予定 /{' '}
              {formatPrice(price)}
            </p>

            {nameMissing ? (
              <div className="mg-alert mg-alert--inside">
                <strong>本体名が空だ</strong>
                <span>新しいハードの名前を入力する。</span>
              </div>
            ) : null}
            {!preview.ok ? (
              <div className="mg-alert mg-alert--inside">
                <strong>この設計ではまだ開発を始められない</strong>
                <span>{preview.reason}</span>
              </div>
            ) : null}
            {queuedConsole ? (
              <div className="mg-alert mg-alert--inside">
                <strong>来月の計画にハード開発が入っている</strong>
                <span>取り消してから、もう一度設計する。</span>
              </div>
            ) : null}
            {actionsFull ? (
              <div className="mg-alert mg-alert--inside">
                <strong>行動枠が埋まっている</strong>
                <span>計画を1つ取り消してから追加する。</span>
              </div>
            ) : null}

            <div className="mg-spec-list">
              {specs.map((item) => (
                <div className="mg-spec" key={item.label}>
                  <span>{item.label}</span>
                  <div className={`mg-spec__bar ${item.caution ? 'is-caution' : ''}`}>
                    <i style={{ width: `${Math.max(0, Math.min(100, item.value))}%` }} />
                  </div>
                  <strong>{item.value}</strong>
                </div>
              ))}
            </div>

            {preview.totalBudget > 0 ? (
              <>
                <dl className="mg-preview__stats">
                  <div>
                    <dt>本体原価</dt>
                    <dd>{formatPrice(preview.bom)}</dd>
                  </div>
                  <div>
                    <dt>1台あたり粗利</dt>
                    <dd className={preview.unitMargin < 0 ? 'is-negative' : 'is-positive'}>
                      {formatSignedPrice(preview.unitMargin)}
                    </dd>
                  </div>
                  <div>
                    <dt>研究開発費（総額）</dt>
                    <dd>{formatOku(preview.totalBudget, 0)}</dd>
                  </div>
                  <div>
                    <dt>月次研究開発費</dt>
                    <dd>{formatOku(preview.monthlyRnd, 1)}</dd>
                  </div>
                  <div>
                    <dt>本体値下げの余地</dt>
                    <dd>原価と相談</dd>
                  </div>
                </dl>
                <p className="mg-preview__note">
                  {preview.isEntrant
                    ? 'ハード開発ラインがあるため、本体開発を開始できる。看板ソフト1本に加え、協力会社2社のタイトルを開発支援する。'
                    : '看板ソフト1本を同時に開発する。'}
                  {preview.launchMarketing > 0
                    ? ` 発売時広告費 ${formatOku(preview.launchMarketing, 0)} は発売月に計上。`
                    : ''}
                  ソフト開発費は各ラインの固定費に含まれる。ハード研究開発費はプロジェクト期間中に毎月計上され、ハード開発ラインの固定費は開発中2倍。
                </p>
                <p className="mg-preview__note">
                  生産：{sourcingSpec.label}。原価・信頼性・期間はこの条件で試算。
                  {preview.fxExposed
                    ? ` 海外委託生産は為替コスト指数（翌月 ${fxIndex.toFixed(2)}、ヘッジ適用後 ${effectiveFxIndex.toFixed(2)}）が毎月の原価に乗る。`
                    : ' 為替の影響は受けない。'}
                </p>
                {(company?.hardwareProductionLines ?? []).length === 0 ? (
                  <p className="mg-preview__note mg-preview__note--warning">
                    生産ラインが未開設。発売後の供給には「ハード生産ライン」で月産1・3・10万台のラインを開設し、この機種か開発プロジェクトへ割り当てる必要がある。
                  </p>
                ) : null}
                <p className="mg-preview__note">
                  地域ロック{design.regionLock ? 'あり（海外需要 −1%、並行輸入流出なし）' : 'なし（海外需要 +3%、並行輸入流出 +4%）'}。
                  前世代互換{design.backwardCompatible ? 'あり' : 'なし'}。
                </p>
              </>
            ) : null}
          </aside>
        </div>
      </form>
    </ModalShell>
  );
}

/* ------------------------------------------------------------------ */
/* 価格を調整                                                           */
/* ------------------------------------------------------------------ */

function ProductPriceGameRow({
  snapshot,
  game,
  queued,
  actionsFull,
  onQueue,
}: {
  snapshot: MonthSnapshot;
  game: GameState;
  queued: ManagementCommand[];
  actionsFull: boolean;
  onQueue: (command: ManagementCommand) => void;
}) {
  const [price, setPrice] = useState(game.price);
  const age = Math.max(0, snapshot.index - game.releaseIndex);
  const alreadyQueued = queued.some(
    (command) => command.type === 'set-game-price' && command.gameId === game.id,
  );
  const rounded = Math.round(price / 100) * 100;
  const valid =
    Number.isFinite(price) &&
    rounded >= MANAGEMENT_GAME_PRICE_MIN &&
    rounded <= MANAGEMENT_GAME_PRICE_MAX &&
    rounded !== game.price;

  return (
    <article className="pricecut-console">
      <div className="pricecut-console__head">
        <div>
          <span className="mg-label">
            {platformName(snapshot, game.platformId)} / 発売から{age}か月 / レビュー{game.quality}
          </span>
          <h3>{game.title}</h3>
        </div>
        <div className="pricecut-console__price">
          <span>現在価格</span>
          <strong>{formatPrice(game.price)}</strong>
          <small>
            {MANAGEMENT_GAME_PRICE_MIN.toLocaleString('ja-JP')}〜
            {MANAGEMENT_GAME_PRICE_MAX.toLocaleString('ja-JP')}円
          </small>
        </div>
      </div>
      <div className="pricecut-console__stats">
        <span>今月 {formatUnits(game.month.units, '本')}</span>
        <span>累計 {formatUnits(game.lifetimeUnits, '本')}</span>
      </div>
      {alreadyQueued ? (
        <p className="mg-alert mg-alert--inside">
          <strong>来月の計画に価格変更が入っている</strong>
        </p>
      ) : (
        <div className="adjust-controls">
          <label className="adjust-controls__field" htmlFor={`game-price-${game.id}`}>
            <span>新しい価格</span>
            <span className="adjust-controls__input">
              <input
                id={`game-price-${game.id}`}
                className="mg-input mg-input--small"
                type="number"
                min={MANAGEMENT_GAME_PRICE_MIN}
                max={MANAGEMENT_GAME_PRICE_MAX}
                step={100}
                value={price}
                onChange={(event) => setPrice(Number(event.target.value))}
              />
              <span>円</span>
            </span>
          </label>
          <button
            type="button"
            className="button button--primary"
            disabled={!valid || actionsFull}
            onClick={() => onQueue({ type: 'set-game-price', gameId: game.id, newPrice: rounded })}
          >
            この価格に設定
          </button>
        </div>
      )}
    </article>
  );
}

function ProductPriceConsoleRow({
  snapshot,
  console,
  queued,
  actionsFull,
  onQueue,
}: {
  snapshot: MonthSnapshot;
  console: ConsoleState;
  queued: ManagementCommand[];
  actionsFull: boolean;
  onQueue: (command: ManagementCommand) => void;
}) {
  const [price, setPrice] = useState(console.price);
  const floor = getPlayerConsolePriceFloor(console);
  const age = Math.max(0, snapshot.index - console.launchIndex);
  const alreadyQueued = queued.some(
    (command) =>
      (command.type === 'set-console-price' || command.type === 'cut-console-price') &&
      command.consoleId === console.id,
  );
  const rounded = Math.round(price / 100) * 100;
  const valid =
    Number.isFinite(price) &&
    rounded >= floor &&
    rounded <= MANAGEMENT_CONSOLE_PRICE_MAX &&
    rounded !== console.price;

  return (
    <article className="pricecut-console">
      <div className="pricecut-console__head">
        <div>
          <span className="mg-label">自社ハード / 発売から{age}か月</span>
          <h3>{console.name}</h3>
        </div>
        <div className="pricecut-console__price">
          <span>現在価格</span>
          <strong>{formatPrice(console.price)}</strong>
          <small>下限 {formatPrice(floor)} / 上限 {formatPrice(MANAGEMENT_CONSOLE_PRICE_MAX)}</small>
        </div>
      </div>
      <div className="pricecut-console__stats">
        <span>累計 {formatUnits(console.lifetimeUnits, '台')}</span>
        <span>実稼働 {formatUnits(Object.values(console.installedBase).reduce((sum, value) => sum + value, 0), '台')}</span>
        <span>価格変更 {console.priceCutCount}回</span>
      </div>
      {alreadyQueued ? (
        <p className="mg-alert mg-alert--inside">
          <strong>来月の計画に価格変更が入っている</strong>
        </p>
      ) : (
        <div className="adjust-controls">
          <label className="adjust-controls__field" htmlFor={`console-price-${console.id}`}>
            <span>新しい価格</span>
            <span className="adjust-controls__input">
              <input
                id={`console-price-${console.id}`}
                className="mg-input mg-input--small"
                type="number"
                min={floor}
                max={MANAGEMENT_CONSOLE_PRICE_MAX}
                step={100}
                value={price}
                onChange={(event) => setPrice(Number(event.target.value))}
              />
              <span>円</span>
            </span>
          </label>
          <button
            type="button"
            className="button button--primary"
            disabled={!valid || actionsFull}
            onClick={() =>
              onQueue({ type: 'set-console-price', consoleId: console.id, newPrice: rounded })
            }
          >
            この価格に設定
          </button>
        </div>
      )}
    </article>
  );
}

export function PriceAdjustModal({
  snapshot,
  playerId,
  queued,
  onClose,
  onQueue,
}: ManagementModalProps) {
  const games = snapshot.games
    .filter((game) => game.ownerId === playerId && game.active && !game.isLegacy)
    .sort((a, b) => b.month.units - a.month.units || b.lifetimeUnits - a.lifetimeUnits);
  const consoles = snapshot.consoles
    .filter((console) => console.ownerId === playerId && console.active)
    .sort((a, b) => b.launchIndex - a.launchIndex);
  const actionsFull = queued.length >= ACTIONS_PER_MONTH;

  return (
    <ModalShell
      eyebrow="PRICE REVIEW / 行動1"
      title="価格を調整"
      subtitle="発売済みのソフトと自社ハードの価格を見直す。変更は翌月の販売から反映される。"
      onClose={onClose}
      footer={closeFooter(onClose, '価格変更は1商品につき1か月に1回。実行するまで取り消せる。')}
      wide
    >
      <div className="adjust-sections">
        <section className="adjust-section">
          <div className="adjust-section__title">
            <strong>ソフト</strong>
            <span>価格を上げると単価は上がるが、販売本数は減りやすい</span>
          </div>
          {games.length === 0 ? (
            <p className="empty-copy">価格を変更できる自社ソフトがない。</p>
          ) : (
            <div className="pricecut-list">
              {games.map((game) => (
                <ProductPriceGameRow
                  key={game.id}
                  snapshot={snapshot}
                  game={game}
                  queued={queued}
                  actionsFull={actionsFull}
                  onQueue={onQueue}
                />
              ))}
            </div>
          )}
        </section>
        <section className="adjust-section">
          <div className="adjust-section__title">
            <strong>ハード</strong>
            <span>下限は本体原価から計算。値上げ・値下げの両方を設定できる</span>
          </div>
          {consoles.length === 0 ? (
            <p className="empty-copy">価格を変更できる自社ハードがない。</p>
          ) : (
            <div className="pricecut-list">
              {consoles.map((console) => (
                <ProductPriceConsoleRow
                  key={console.id}
                  snapshot={snapshot}
                  console={console}
                  queued={queued}
                  actionsFull={actionsFull}
                  onQueue={onQueue}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </ModalShell>
  );
}

/* ------------------------------------------------------------------ */
/* 広告費を調整                                                         */
/* ------------------------------------------------------------------ */

function ProductAdvertisingGameRow({
  snapshot,
  game,
  queued,
  actionsFull,
  onQueue,
}: {
  snapshot: MonthSnapshot;
  game: GameState;
  queued: ManagementCommand[];
  actionsFull: boolean;
  onQueue: (command: ManagementCommand) => void;
}) {
  const [amount, setAmount] = useState(1);
  const age = Math.max(0, snapshot.index - game.releaseIndex);
  const alreadyQueued = queued.some(
    (command) => command.type === 'set-game-marketing' && command.gameId === game.id,
  );
  const valid =
    Number.isFinite(amount) && amount > 0 && amount <= MANAGEMENT_GAME_ADVERTISING_MAX;

  return (
    <article className="promotion-game">
      <div className="promotion-game__head">
        <div>
          <span className="mg-label">
            {platformName(snapshot, game.platformId)} / 発売から{age}か月 / 広告費 累計{formatOku(game.marketingBudget, 1)}
          </span>
          <h3>{game.title}</h3>
        </div>
        <div className="promotion-game__sales">
          <span>今月</span>
          <strong>{formatUnits(game.month.units, '本')}</strong>
          <small>累計 {formatUnits(game.lifetimeUnits, '本')}</small>
        </div>
      </div>
      {alreadyQueued ? (
        <p className="mg-alert mg-alert--inside">
          <strong>来月の計画に広告費の追加が入っている</strong>
        </p>
      ) : (
        <div className="adjust-controls">
          <label className="adjust-controls__field" htmlFor={`game-ad-${game.id}`}>
            <span>追加広告費</span>
            <span className="adjust-controls__input">
              <input
                id={`game-ad-${game.id}`}
                className="mg-input mg-input--small"
                type="number"
                min={0.1}
                max={MANAGEMENT_GAME_ADVERTISING_MAX}
                step={0.1}
                value={amount}
                onChange={(event) => setAmount(Number(event.target.value))}
              />
              <span>億円</span>
            </span>
          </label>
          <button
            type="button"
            className="button button--primary"
            disabled={!valid || actionsFull}
            onClick={() =>
              onQueue({ type: 'set-game-marketing', gameId: game.id, amount })
            }
          >
            広告費を追加
          </button>
        </div>
      )}
      <p className="adjust-controls__hint">
        発売月に一度計上する追加広告費。発売から時間が経つほど販売への効果は薄れる。
      </p>
    </article>
  );
}

function ProductAdvertisingConsoleRow({
  snapshot,
  console,
  queued,
  actionsFull,
  onQueue,
}: {
  snapshot: MonthSnapshot;
  console: ConsoleState;
  queued: ManagementCommand[];
  actionsFull: boolean;
  onQueue: (command: ManagementCommand) => void;
}) {
  const [monthlyBudget, setMonthlyBudget] = useState(Math.min(console.marketingMonthly, MANAGEMENT_CONSOLE_MARKETING_MAX));
  const age = Math.max(0, snapshot.index - console.launchIndex);
  const alreadyQueued = queued.some(
    (command) => command.type === 'set-console-marketing' && command.consoleId === console.id,
  );
  const valid =
    Number.isFinite(monthlyBudget) &&
    monthlyBudget >= 0 &&
    monthlyBudget <= MANAGEMENT_CONSOLE_MARKETING_MAX;

  return (
    <article className="pricecut-console">
      <div className="pricecut-console__head">
        <div>
          <span className="mg-label">自社ハード / 発売から{age}か月</span>
          <h3>{console.name}</h3>
        </div>
        <div className="pricecut-console__price">
          <span>現在の月額広告費</span>
          <strong>{formatOku(console.marketingMonthly, 1)}</strong>
          <small>残り {console.marketingMonthsLeft}か月</small>
        </div>
      </div>
      <div className="pricecut-console__stats">
        <span>今月販売 {formatUnits(console.month.hardwareUnits, '台')}</span>
        <span>累計 {formatUnits(console.lifetimeUnits, '台')}</span>
        <span>実稼働 {formatUnits(Object.values(console.installedBase).reduce((sum, value) => sum + value, 0), '台')}</span>
      </div>
      {alreadyQueued ? (
        <p className="mg-alert mg-alert--inside">
          <strong>来月の計画に広告費の変更が入っている</strong>
        </p>
      ) : (
        <div className="adjust-controls">
          <label className="adjust-controls__field" htmlFor={`console-ad-${console.id}`}>
            <span>月額広告費</span>
            <span className="adjust-controls__input">
              <input
                id={`console-ad-${console.id}`}
                className="mg-input mg-input--small"
                type="number"
                min={0}
                max={MANAGEMENT_CONSOLE_MARKETING_MAX}
                step={0.5}
                value={monthlyBudget}
                onChange={(event) => setMonthlyBudget(Number(event.target.value))}
              />
              <span>億円 / 月</span>
            </span>
          </label>
          <button
            type="button"
            className="button button--primary"
            disabled={!valid || actionsFull}
            onClick={() =>
              onQueue({
                type: 'set-console-marketing',
                consoleId: console.id,
                monthlyBudget,
              })
            }
          >
            この月額に設定
          </button>
        </div>
      )}
      <p className="adjust-controls__hint">
        {CONSOLE_MARKETING_MONTHS}か月分のキャンペーンとして設定。広告費は毎月の損益に計上される。0で停止できる。
      </p>
    </article>
  );
}

export function AdvertisingModal({
  snapshot,
  playerId,
  queued,
  onClose,
  onQueue,
}: ManagementModalProps) {
  const games = snapshot.games
    .filter((game) => game.ownerId === playerId && game.active && !game.isLegacy)
    .sort((a, b) => b.month.units - a.month.units || b.lifetimeUnits - a.lifetimeUnits);
  const consoles = snapshot.consoles
    .filter((console) => console.ownerId === playerId && console.active)
    .sort((a, b) => b.launchIndex - a.launchIndex);
  const actionsFull = queued.length >= ACTIONS_PER_MONTH;

  return (
    <ModalShell
      eyebrow="ADVERTISING REVIEW / 行動1"
      title="広告費を調整"
      subtitle="発売済みのソフトと自社ハードの広告費を見直す。ソフトは追加キャンペーン、ハードは月額予算を設定する。"
      onClose={onClose}
      footer={closeFooter(onClose, '広告費の変更は1商品につき1か月に1回。実行するまで取り消せる。')}
      wide
    >
      <div className="adjust-sections">
        <section className="adjust-section">
          <div className="adjust-section__title">
            <strong>ソフト</strong>
            <span>発売月に一度計上する追加広告費</span>
          </div>
          {games.length === 0 ? (
            <p className="empty-copy">広告費を追加できる自社ソフトがない。</p>
          ) : (
            <div className="promotion-list">
              {games.map((game) => (
                <ProductAdvertisingGameRow
                  key={game.id}
                  snapshot={snapshot}
                  game={game}
                  queued={queued}
                  actionsFull={actionsFull}
                  onQueue={onQueue}
                />
              ))}
            </div>
          )}
        </section>
        <section className="adjust-section">
          <div className="adjust-section__title">
            <strong>ハード</strong>
            <span>月額予算を設定して、{CONSOLE_MARKETING_MONTHS}か月分のキャンペーンを張る</span>
          </div>
          {consoles.length === 0 ? (
            <p className="empty-copy">広告費を変更できる自社ハードがない。</p>
          ) : (
            <div className="pricecut-list">
              {consoles.map((console) => (
                <ProductAdvertisingConsoleRow
                  key={console.id}
                  snapshot={snapshot}
                  console={console}
                  queued={queued}
                  actionsFull={actionsFull}
                  onQueue={onQueue}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </ModalShell>
  );
}
