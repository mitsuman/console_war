import { useState } from 'react';
import { GENRES, MARKETS } from '../sim/data';
import { ACTIONS_PER_MONTH } from '../sim/engine';
import {
  FX_HEDGE_COST,
  FX_HEDGE_MONTHS,
  TRADE_MODE_OPTIONS,
  TRADE_MODE_SPECS,
  getForeignMarkets,
  getFxCostIndex,
  getFxRateLabels,
  getTradeDemandFactor,
  getTradeFeeRate,
  getTradeMonthlyFixed,
  getTradeSetupCost,
} from '../sim/trade';
import type {
  ManagementCommand,
  MarketId,
  MonthSnapshot,
  TradeMode,
} from '../sim/types';
import { formatOku, formatUnits } from '../lib/format';
import { findPlayer, platformName } from '../lib/management';
import { getMarketConditions } from '../lib/market';
import {
  getEnterableWorldMarkets,
  getWorldRouteRequirement,
} from '../sim/world';
import { MarketConditionsPanel } from './MarketConditionsPanel';
import { ModalShell } from './ModalShell';

interface ManagementStrategyModalProps {
  snapshot: MonthSnapshot;
  playerId: string;
  queued: ManagementCommand[];
  onClose: () => void;
  onQueue: (command: ManagementCommand) => void;
}

function pct(value: number): string {
  return `${(value * 100).toFixed(1).replace(/\.0$/, '')}%`;
}

function feeRange(a: number, b: number): string {
  return a === b ? pct(a) : `${pct(a)}〜${pct(b)}`;
}

function demandPair(mode: TradeMode, market: MarketId): { locked: number; free: number } {
  void market;
  return { locked: getTradeDemandFactor(mode, true), free: getTradeDemandFactor(mode, false) };
}

export function TradeModal({
  snapshot,
  playerId,
  queued,
  onClose,
  onQueue,
}: ManagementStrategyModalProps) {
  const player = findPlayer(snapshot, playerId);
  const foreignMarkets = getForeignMarkets(player?.home ?? 'jp');
  const [selected, setSelected] = useState<Partial<Record<MarketId, TradeMode>>>(() => {
    const initial: Partial<Record<MarketId, TradeMode>> = {};
    for (const market of foreignMarkets) {
      initial[market] = player?.tradeModes[market] ?? 'export';
    }
    return initial;
  });
  const [hedge, setHedge] = useState(false);
  if (!player) return null;

  const changedMarkets = foreignMarkets.filter(
    (market) => selected[market] !== player.tradeModes[market],
  );
  const setupTotal = changedMarkets.reduce(
    (sum, market) => sum + getTradeSetupCost(market, selected[market] ?? 'export'),
    0,
  );
  const hedgeAvailable = player.fxHedgeMonths === 0;
  const hedgeActive = hedge && hedgeAvailable;
  const actionsFull = queued.length >= ACTIONS_PER_MONTH;
  const canQueue = (changedMarkets.length > 0 || hedgeActive) && !actionsFull;
  const enterableMarkets = new Set(getEnterableWorldMarkets(player));
  const activeMarkets = new Set(
    foreignMarkets.filter((market) => player.distribution[market] > 0),
  );
  const openForeignMarkets = foreignMarkets.filter(
    (market) => activeMarkets.has(market) || enterableMarkets.has(market),
  );
  const lockedForeignMarkets = foreignMarkets.filter(
    (market) => !activeMarkets.has(market) && !enterableMarkets.has(market),
  );
  const fxIndex = getFxCostIndex(snapshot.index + 1);
  const fxRates = getFxRateLabels(snapshot.index + 1);
  const homeMarket = MARKETS[player.home];

  const handleSubmit = () => {
    if (!canQueue) return;
    const modes: Partial<Record<MarketId, TradeMode>> = {};
    for (const market of changedMarkets) {
      const mode = selected[market];
      if (mode) modes[market] = mode;
    }
    const command: ManagementCommand = {
      type: 'set-trade-policy',
      modes,
      hedgeFx: hedgeActive,
    };
    onQueue(command);
  };

  return (
    <ModalShell
      eyebrow="OVERSEAS TRADE & FX / 行動1"
      title="海外販路と為替"
      subtitle="海外市場ごとに販売体制を選び、必要なら為替ヘッジも契約する。"
      onClose={onClose}
      wide
      footer={
        <div className="mg-footer">
          <span className="mg-footer__note">
            切替費用は翌月の決算に計上。販路とヘッジは翌月から有効。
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
              この戦略を計画に追加（行動1）
            </button>
          </div>
        </div>
      }
    >
      <div className="mg-trade">
        <p className="mg-trade-hint">
          本拠地（{homeMarket.name}）は国内販売のまま。海外市場はネットワークの隣接経路に沿ってしか開拓できない。
          下の一覧は、すでに販路があるか、次の一手で進出できる市場。未接続の市場は、先に手前の市場を開拓する必要がある。
          ハードの現地化は現地代理店・現地子会社の開設費に含まれ、ソフトは新作企画時に市場ごとに選択する。
          需要倍率と費用率は、ハード/ソフトと本体の地域ロックによって変わる。
        </p>

        {openForeignMarkets.map((market) => {
          const marketDef = MARKETS[market];
          const chosen = selected[market] ?? 'export';
          const chosenSpec = TRADE_MODE_SPECS[chosen];
          const conditions = getMarketConditions(snapshot, market);
          return (
            <section className="mg-market" key={market}>
              <div className="mg-market__head">
                <div>
                  <span className="mg-market__en">{marketDef.nameEn}</span>
                  <h3>{marketDef.name}</h3>
                </div>
                <div className="mg-market__actuals">
                  <span>先月売上 {formatOku(player.month.marketRevenue[market], 1)}</span>
                  <span>販路費用 {formatOku(player.month.marketTradeCost[market], 1)}</span>
                  <span>
                    関税 H {pct(marketDef.tariffHardware)} / S {pct(marketDef.tariffSoftware)}
                  </span>
                </div>
              </div>
              <MarketConditionsPanel conditions={conditions} tone="dark" />
              <p className="mg-trade-hint mg-trade-hint--small">
                ソフトの現地化費は新作企画時に市場ごとに選択（企画時に支払い）。目安：中堅{' '}
                {formatOku(conditions.localizationCosts.medium, 1)} / 大作{' '}
                {formatOku(conditions.localizationCosts.large, 1)}。
              </p>

              <div className="mg-trade-grid" role="group" aria-label={`${marketDef.name}の販路`}>
                {TRADE_MODE_OPTIONS.map((mode) => {
                  const spec = TRADE_MODE_SPECS[mode];
                  const demand = demandPair(mode, market);
                  const setup = getTradeSetupCost(market, mode);
                  const fixed = getTradeMonthlyFixed(mode);
                  const hLocked = getTradeFeeRate(mode, market, 'hardware', true);
                  const hFree = getTradeFeeRate(mode, market, 'hardware', false);
                  const sLocked = getTradeFeeRate(mode, market, 'software', true);
                  const sFree = getTradeFeeRate(mode, market, 'software', false);
                  const isSelected = chosen === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      className={`mg-trade-option ${isSelected ? 'is-selected' : ''}`}
                      aria-pressed={isSelected}
                      onClick={() =>
                        setSelected((current) => ({ ...current, [market]: mode }))
                      }
                      title={spec.description}
                    >
                      <strong>{spec.label}</strong>
                      <span>需要 ×{demand.locked.toFixed(2)}〜×{demand.free.toFixed(2)}</span>
                      <small>
                        開設 {formatOku(setup, 1)} / 月 {formatOku(fixed, 1)}
                      </small>
                      <small>
                        費用率 H {feeRange(hLocked, hFree)} / S {feeRange(sLocked, sFree)}
                      </small>
                    </button>
                  );
                })}
              </div>
              <p className="mg-market__chosen">
                <strong>選択中：{chosenSpec.label}</strong>
                <span>{chosenSpec.description}</span>
              </p>
            </section>
          );
        })}

        {lockedForeignMarkets.length > 0 ? (
          <section className="mg-trade-locked" aria-label="未接続の海外市場">
            <div className="mg-trade-locked__head">
              <div>
                <span className="mg-market__en">ROUTE NETWORK</span>
                <h3>未接続の市場</h3>
              </div>
              <span>先に隣接する市場の販路が必要</span>
            </div>
            <div className="mg-trade-locked__list">
              {lockedForeignMarkets.map((market) => {
                const requirement = getWorldRouteRequirement(player, market);
                const route = requirement.route
                  .map((routeMarket) => MARKETS[routeMarket].name)
                  .join(' → ');
                return (
                  <div className="mg-trade-locked__item" key={market}>
                    <strong>{MARKETS[market].name}</strong>
                    <span>{route}</span>
                    <small>
                      {requirement.requiredMarket
                        ? `先に ${MARKETS[requirement.requiredMarket].name} の販路を開く`
                        : '接続する市場の販路を開く'}
                    </small>
                  </div>
                );
              })}
            </div>
          </section>
        ) : null}

        <section className="mg-trade-fx">
          <div className="mg-trade-fx__head">
            <div>
              <span className="mg-market__en">FOREIGN EXCHANGE</span>
              <h3>為替</h3>
            </div>
            <div className="mg-trade-fx__rates">
              <span>翌月の調達コスト指数 <strong>{fxIndex.toFixed(2)}</strong></span>
              <span>
                USD/JPY <strong>{fxRates.usdJpy}</strong> / {fxRates.eurLabel} <strong>{fxRates.eurJpy}</strong>
              </span>
            </div>
          </div>
          {player.fxHedgeMonths > 0 ? (
            <div className="mg-trade-hedge is-active">
              <strong>為替ヘッジ契約中</strong>
              <span>
                残り {player.fxHedgeMonths}か月。海外委託生産のコスト変動を75%抑制している。
              </span>
              <small>満了後に再契約できる。</small>
            </div>
          ) : (
            <button
              type="button"
              className={`mg-trade-hedge ${hedge ? 'is-selected' : ''}`}
              aria-pressed={hedge}
              onClick={() => setHedge((value) => !value)}
            >
              <strong>為替ヘッジを1年契約する</strong>
              <span>
                契約費用 {FX_HEDGE_COST.toFixed(1)}億円 / 12か月。海外委託生産の原価変動を75%抑制。
              </span>
              <small>翌月の調達コスト指数が1.00から離れるほど効果が大きい。</small>
            </button>
          )}
          <p className="mg-trade-hint mg-trade-hint--small">
            海外委託生産を選んだ本体だけが、この指数の影響を毎月の原価に受ける。
            国内委託・自社一貫生産は為替の影響を受けない。
          </p>
        </section>

        <div className="mg-trade-summary">
          <strong>来月の変更</strong>
          {changedMarkets.length === 0 && !hedgeActive ? (
            <span>販路も為替も変更しない。</span>
          ) : (
            <span>
              {changedMarkets
                .map((market) => `${MARKETS[market].name}→${TRADE_MODE_SPECS[(selected[market] as TradeMode) ?? 'export'].label}`)
                .join(' / ')}
              {changedMarkets.length > 0 && hedgeActive ? ' / ' : ''}
              {hedgeActive ? '為替ヘッジ契約' : ''}
              {setupTotal + (hedgeActive ? FX_HEDGE_COST : 0) > 0
                ? `（切替・契約費用 合計 ${formatOku(setupTotal + (hedgeActive ? FX_HEDGE_COST : 0), 1)}）`
                : ''}
            </span>
          )}
        </div>
        {actionsFull ? (
          <div className="mg-alert mg-alert--inside">
            <strong>行動枠が埋まっている</strong>
            <span>計画を1つ取り消してから追加する。</span>
          </div>
        ) : null}
      </div>
    </ModalShell>
  );
}

/* ------------------------------------------------------------------ */
/* 生産・在庫計画                                                       */
/* ------------------------------------------------------------------ */

interface ProductionRow {
  key: string;
  target: 'game' | 'console';
  id: string;
  title: string;
  subtitle: string;
  lastSales: number;
  lastProduction: number;
  lastUsed: number;
  inventory: number;
  inventoryCost: number;
  originalPlan: number | null;
  auto: boolean;
  amount: string;
  unitWord: '本' | '台';
  isLegacy: boolean;
}

function formatWanInput(units: number): string {
  return String(Number((units / 10_000).toFixed(2)));
}

function formatWanUnits(units: number, unitWord: '本' | '台'): string {
  if (Math.abs(units) >= 10_000) {
    return `${(units / 10_000).toFixed(1).replace(/\.0$/, '')}万${unitWord}`;
  }
  return formatUnits(units, unitWord);
}

function parseRowUnits(row: ProductionRow): number | null | undefined {
  if (row.auto) return null;
  if (row.amount.trim() === '') return undefined;
  const amount = Number(row.amount);
  if (!Number.isFinite(amount) || amount < 0 || amount > 10_000) return undefined;
  return Math.round(amount * 10_000);
}

export function ProductionModal({
  snapshot,
  playerId,
  queued,
  onClose,
  onQueue,
}: ManagementStrategyModalProps) {
  const player = findPlayer(snapshot, playerId);
  const [rows, setRows] = useState<ProductionRow[]>(() => {
    if (!player) return [];
    const initial: ProductionRow[] = [];
    const games = snapshot.games
      .filter((game) => game.ownerId === playerId && game.active)
      .sort((a, b) => b.month.units - a.month.units || b.lifetimeUnits - a.lifetimeUnits);
    for (const game of games) {
      initial.push({
        key: `game:${game.id}`,
        target: 'game',
        id: game.id,
        title: game.title,
        subtitle: `${platformName(snapshot, game.platformId)} / ${GENRES[game.genre].name}`,
        lastSales: game.month.units,
        lastProduction: game.month.production,
        lastUsed: game.month.usedUnits,
        inventory: game.inventory,
        inventoryCost: game.month.inventoryCost,
        originalPlan: game.productionPlan,
        auto: game.productionPlan === null,
        amount: game.productionPlan === null ? '' : formatWanInput(game.productionPlan),
        unitWord: '本',
        isLegacy: game.isLegacy,
      });
    }
    return initial;
  });
  if (!player) return null;

  const updateRow = (key: string, patch: Partial<ProductionRow>) => {
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
  };

  let invalidCount = 0;
  let changedCount = 0;
  for (const row of rows) {
    const units = parseRowUnits(row);
    if (units === undefined) {
      invalidCount += 1;
    } else if (units !== row.originalPlan) {
      changedCount += 1;
    }
  }
  const actionsFull = queued.length >= ACTIONS_PER_MONTH;
  const canQueue = invalidCount === 0 && changedCount > 0 && !actionsFull;

  const handleSubmit = () => {
    if (!canQueue) return;
    const plans: Array<{ target: 'game' | 'console'; id: string; units: number | null }> = [];
    for (const row of rows) {
      const units = parseRowUnits(row);
      if (units === undefined) return;
      if (units !== row.originalPlan) {
        plans.push({ target: row.target, id: row.id, units });
      }
    }
    if (plans.length === 0) return;
    onQueue({ type: 'set-production-plans', plans });
  };

  return (
    <ModalShell
      eyebrow="PRODUCTION & INVENTORY / 行動1"
      title="ソフト生産・在庫計画"
      subtitle="ソフトの翌月生産数を決める。自動は需要に合わせて生産し、数量指定は毎月その数を作る。ハードの生産は「ハード生産ライン」で管理する。"
      onClose={onClose}
      wide
      footer={
        <div className="mg-footer">
          <span className="mg-footer__note">
            ソフトの生産数量は翌月の計画に反映。売れ残りは在庫となり、古い在庫ほど保管・値崩れコストが重くなる。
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
              この生産計画を追加（行動1）
            </button>
          </div>
        </div>
      }
    >
      <div className="mg-production">
        <p className="mg-trade-hint">
          自動：需要に合わせて生産し、手持ちの在庫を先に売る。
          数量指定：毎月その数量を生産し、余った分は在庫に残る。
          中古市場は発売からの経過月数で拡大し、新作の需要を一部置き換える。
          数量は1万単位で入力（0〜10,000万）。
        </p>
        {rows.length === 0 ? (
          <p className="empty-copy">生産計画を立てられる発売中の製品がない。</p>
        ) : (
          <div className="mg-production-list">
            {rows.map((row) => {
              const parsed = parseRowUnits(row);
              const invalid = !row.auto && parsed === undefined;
              return (
                <section
                  key={row.key}
                  className={`mg-production-row ${row.auto ? 'is-auto' : 'is-manual'}`}
                >
                  <div className="mg-production-row__main">
                    <span className="mg-production-row__kicker">
                      {row.subtitle}
                      {row.isLegacy ? ' / 旧作' : ''}
                    </span>
                    <strong>{row.title}</strong>
                    <div className="mg-production-row__stats">
                      <span>先月販売 {formatWanUnits(row.lastSales, row.unitWord)}</span>
                      <span>在庫 {formatWanUnits(row.inventory, row.unitWord)}</span>
                      <span>先月生産 {formatWanUnits(row.lastProduction, row.unitWord)}</span>
                      {row.lastUsed > 0 ? (
                        <span>中古 {formatWanUnits(row.lastUsed, row.unitWord)}</span>
                      ) : null}
                      {row.inventoryCost > 0 ? (
                        <span>在庫コスト {formatOku(row.inventoryCost, 1)}</span>
                      ) : null}
                    </div>
                  </div>
                  <div className="mg-production-row__controls">
                    <div className="mg-prod-toggle-group" role="group" aria-label={`${row.title}の生産方式`}>
                      <button
                        type="button"
                        className={`mg-prod-toggle ${row.auto ? 'is-selected' : ''}`}
                        aria-pressed={row.auto}
                        onClick={() => updateRow(row.key, { auto: true })}
                      >
                        自動
                      </button>
                      <button
                        type="button"
                        className={`mg-prod-toggle ${!row.auto ? 'is-selected' : ''}`}
                        aria-pressed={!row.auto}
                        onClick={() => {
                          if (!row.auto) return;
                          const fallback = row.lastProduction > 0 ? row.lastProduction : row.lastSales;
                          updateRow(row.key, {
                            auto: false,
                            amount: row.amount || formatWanInput(Math.max(0, Math.round(fallback))),
                          });
                        }}
                      >
                        数量指定
                      </button>
                    </div>
                    {!row.auto ? (
                      <div className={`mg-prod-input-wrap ${invalid ? 'is-invalid' : ''}`}>
                        <input
                          className="mg-input mg-input--small"
                          type="number"
                          min={0}
                          max={10_000}
                          step={0.5}
                          inputMode="decimal"
                          value={row.amount}
                          onChange={(event) => updateRow(row.key, { amount: event.target.value })}
                          aria-label={`${row.title}の月間生産数量（万${row.unitWord}）`}
                          placeholder="数量"
                        />
                        <span>万{row.unitWord} / 月</span>
                      </div>
                    ) : (
                      <span className="mg-production-row__auto-note">需要に合わせて生産</span>
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        )}
        {invalidCount > 0 ? (
          <div className="mg-alert mg-alert--inside">
            <strong>数量が空か、範囲外の製品がある</strong>
            <span>数量指定は0〜10,000万の範囲で入力する。または「自動」に戻す。</span>
          </div>
        ) : null}
        {actionsFull ? (
          <div className="mg-alert mg-alert--inside">
            <strong>行動枠が埋まっている</strong>
            <span>計画を1つ取り消してから追加する。</span>
          </div>
        ) : null}
        {rows.length > 0 && changedCount === 0 ? (
          <p className="mg-trade-hint mg-trade-hint--small">
            まだ変更がない。生産方式か数量を変えると、計画に追加できる。
          </p>
        ) : null}
      </div>
    </ModalShell>
  );
}
