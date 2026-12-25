import { GENRES, MARKET_IDS, MARKETS } from '../sim/data';
import {
  TRADE_MODE_SPECS,
  getEffectiveFxCostIndex,
  getForeignMarkets,
  getFxCostIndex,
  getFxRateLabels,
  getTradeDemandFactor,
  getTradeFeeRate,
  getTradeMonthlyFixed,
  getTradeSetupCost,
} from '../sim/trade';
import type { MonthSnapshot } from '../sim/types';
import { formatOku, formatUnits } from '../lib/format';
import { findPlayer, platformName } from '../lib/management';
import { getMarketConditions } from '../lib/market';
import { getEnterableWorldMarkets, getWorldRouteRequirement } from '../sim/world';
import { MarketConditionsPanel } from './MarketConditionsPanel';

interface ManagementTradeProps {
  snapshot: MonthSnapshot;
  playerId: string;
}

function formatWan(units: number, suffix: string): string {
  if (Math.abs(units) >= 10_000) {
    return `${(units / 10_000).toFixed(1).replace(/\.0$/, '')}万${suffix}`;
  }
  return `${units.toLocaleString('ja-JP')}${suffix}`;
}

function pct(value: number): string {
  return `${(value * 100).toFixed(1).replace(/\.0$/, '')}%`;
}

export function ManagementTrade({ snapshot, playerId }: ManagementTradeProps) {
  const player = findPlayer(snapshot, playerId);
  if (!player) return <p className="empty-copy">自社のデータが見つからない。</p>;

  const foreignMarkets = getForeignMarkets(player.home);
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
  const totalMarketRevenue = MARKET_IDS.reduce(
    (sum, market) => sum + player.month.marketRevenue[market],
    0,
  );
  const foreignRevenue = foreignMarkets.reduce(
    (sum, market) => sum + player.month.marketRevenue[market],
    0,
  );
  const foreignTradeCost = foreignMarkets.reduce(
    (sum, market) => sum + player.month.marketTradeCost[market],
    0,
  );
  const foreignRatio = totalMarketRevenue > 0 ? foreignRevenue / totalMarketRevenue : 0;
  const costRatio = foreignRevenue > 0 ? foreignTradeCost / foreignRevenue : 0;
  const fxIndex = getFxCostIndex(snapshot.index + 1);
  const effectiveFx = getEffectiveFxCostIndex(snapshot.index + 1, player.fxHedgeMonths);
  const fxRates = getFxRateLabels(snapshot.index + 1);

  const activeConsoles = snapshot.consoles
    .filter((console) => console.ownerId === playerId && console.active)
    .sort((a, b) => b.inventory - a.inventory || b.month.hardwareUnits - a.month.hardwareUnits);
  const activeGames = snapshot.games
    .filter((game) => game.ownerId === playerId && game.active)
    .sort((a, b) => b.inventory - a.inventory || b.month.units - a.month.units);
  const inventoryProducts =
    activeConsoles.filter((console) => console.inventory > 0).length +
    activeGames.filter((game) => game.inventory > 0).length;
  const inventoryCost = player.month.costs.inventory;

  return (
    <div className="trade-screen">
      <section className="trade-summary-grid" aria-label="海外・生産の概要">
        <div className="paper-card trade-stat">
          <span>海外売上（先月）</span>
          <strong>{formatOku(foreignRevenue, 1)}</strong>
          <small>全売上の {pct(foreignRatio)}</small>
        </div>
        <div className="paper-card trade-stat">
          <span>販路費用（先月・一時込み）</span>
          <strong>{formatOku(foreignTradeCost, 1)}</strong>
          <small>海外売上の {pct(costRatio)}</small>
        </div>
        <div className="paper-card trade-stat">
          <span>在庫</span>
          <strong>{inventoryProducts}品目</strong>
          <small>在庫コスト先月 {formatOku(inventoryCost, 1)}</small>
        </div>
        <div className="paper-card trade-stat">
          <span>為替コスト指数（翌月）</span>
          <strong>{fxIndex.toFixed(2)}</strong>
          <small>
            {player.fxHedgeMonths > 0
              ? `ヘッジ適用後 ${effectiveFx.toFixed(2)} / 残${player.fxHedgeMonths}か月`
              : '為替ヘッジなし'}
          </small>
        </div>
      </section>

      <div className="trade-layout">
        <div className="trade-layout__main">
          <section className="paper-card trade-panel" aria-labelledby="trade-route-title">
            <div className="paper-card__head">
              <div>
                <div className="eyebrow">OVERSEAS OPERATIONS</div>
                <h2 id="trade-route-title">海外販路</h2>
              </div>
              <span className="paper-card__note">
                変更は経営会議の「海外販路・為替」から
              </span>
            </div>
            <div className="trade-market-list">
              {openForeignMarkets.map((market) => {
                const mode = player.tradeModes[market];
                const spec = TRADE_MODE_SPECS[mode];
                const demandLocked = getTradeDemandFactor(mode, true);
                const demandFree = getTradeDemandFactor(mode, false);
                const hFee = getTradeFeeRate(mode, market, 'hardware', false);
                const sFee = getTradeFeeRate(mode, market, 'software', false);
                const revenue = player.month.marketRevenue[market];
                const cost = player.month.marketTradeCost[market];
                const marketDef = MARKETS[market];
                const conditions = getMarketConditions(snapshot, market);
                return (
                  <article className="trade-market" key={market}>
                    <div className="trade-market__head">
                      <div>
                        <span className="trade-market__en">{marketDef.nameEn}</span>
                        <h3>{marketDef.name}</h3>
                      </div>
                      <span className="trade-market__mode">{spec.label}</span>
                    </div>
                    <div className="trade-market__figures">
                      <div>
                        <span>先月売上</span>
                        <strong>{formatOku(revenue, 1)}</strong>
                      </div>
                      <div>
                        <span>販路費用（一時込み）</span>
                        <strong>{formatOku(cost, 1)}</strong>
                      </div>
                      <div>
                        <span>費用率（一時込み）</span>
                        <strong>{revenue > 0 ? pct(cost / revenue) : '—'}</strong>
                      </div>
                      <div>
                        <span>関税 H / S</span>
                        <strong>
                          {pct(marketDef.tariffHardware)} / {pct(marketDef.tariffSoftware)}
                        </strong>
                      </div>
                    </div>
                    <MarketConditionsPanel conditions={conditions} variant="full" />
                    <div className="trade-market__details">
                      <span>{spec.description}</span>
                      <small>
                        需要 ×{demandLocked.toFixed(2)}（ロック有）〜×{demandFree.toFixed(2)}（ロック無）
                        / 開設 {formatOku(getTradeSetupCost(market, mode), 1)} / 月次固定{' '}
                        {formatOku(getTradeMonthlyFixed(mode), 1)}
                      </small>
                      <small>
                        現在の費用率（ロック無）：ハード {pct(hFee)} / ソフト {pct(sFee)}
                      </small>
                      <small>
                        ソフト現地化費（企画時）：小規模{' '}
                        {formatOku(conditions.localizationCosts.small, 1)} / 中堅{' '}
                        {formatOku(conditions.localizationCosts.medium, 1)} / 大作{' '}
                        {formatOku(conditions.localizationCosts.large, 1)}
                      </small>
                    </div>
                  </article>
                );
              })}
            </div>
            {lockedForeignMarkets.length > 0 ? (
              <div className="trade-locked">
                <div className="trade-locked__head">
                  <span>ROUTE NETWORK</span>
                  <strong>未接続の市場</strong>
                </div>
                <div className="trade-locked__list">
                  {lockedForeignMarkets.map((market) => {
                    const requirement = getWorldRouteRequirement(player, market);
                    return (
                      <div className="trade-locked__item" key={market}>
                        <strong>{MARKETS[market].name}</strong>
                        <span>
                          {requirement.route
                            .map((routeMarket) => MARKETS[routeMarket].name)
                            .join(' → ')}
                        </span>
                        <small>
                          {requirement.requiredMarket
                            ? `先に ${MARKETS[requirement.requiredMarket].name} の販路を開く`
                            : '接続する市場の販路を開く'}
                        </small>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}
            <p className="trade-panel__footnote">
              販路の切替費用と為替ヘッジ料は、契約した月の販路費用に一括計上する。そのため切替月は
              費用率が大きく振れる。月次の固定費は上の開設・月次固定の欄を参照。
              海外市場はネットワークの隣接経路に沿って開拓する。未接続の市場は、手前の市場を先に開拓する必要がある。
            </p>
          </section>

          <section className="paper-card trade-panel" aria-labelledby="trade-stock-title">
            <div className="paper-card__head">
              <div>
                <div className="eyebrow">PRODUCTION &amp; INVENTORY</div>
                <h2 id="trade-stock-title">生産・在庫</h2>
              </div>
              <span className="paper-card__note">
                変更は経営会議の「生産・在庫計画」から
              </span>
            </div>
            {activeConsoles.length + activeGames.length > 0 ? (
              <div className="trade-stock-list">
                <div className="trade-stock-head">
                  <span>製品</span>
                  <span>在庫</span>
                  <span>生産計画</span>
                  <span>先月販売</span>
                </div>
                {activeConsoles.map((console) => (
                  <div className="trade-stock-row" key={console.id}>
                    <div className="trade-stock-row__title">
                      <strong>{console.name}</strong>
                      <span>本体 / {console.sourcing === 'domestic' ? '国内委託' : console.sourcing === 'overseas' ? '海外委託' : '自社一貫'}</span>
                    </div>
                    <strong>{formatWan(console.inventory, '台')}</strong>
                    <span>
                      {console.productionPlan === null
                        ? '自動'
                        : `数量指定 ${formatWan(console.productionPlan, '台')} / 月`}
                    </span>
                    <span>{formatWan(console.month.hardwareUnits, '台')}</span>
                  </div>
                ))}
                {activeGames.map((game) => (
                  <div className="trade-stock-row" key={game.id}>
                    <div className="trade-stock-row__title">
                      <strong>{game.title}</strong>
                      <span>
                        {platformName(snapshot, game.platformId)} / {GENRES[game.genre].name}
                        {game.isLegacy ? ' / 旧作' : ''}
                      </span>
                    </div>
                    <strong>{formatWan(game.inventory, '本')}</strong>
                    <span>
                      {game.productionPlan === null
                        ? '自動'
                        : `数量指定 ${formatWan(game.productionPlan, '本')} / 月`}
                    </span>
                    <span>{formatWan(game.month.units, '本')}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="empty-copy">発売中の自社製品がない。</p>
            )}
            <p className="trade-panel__footnote">
              数量指定の製品は毎月その数を生産し、余剰在庫は翌月へ持ち越す。在庫は保管・値崩れコストがかかる。
            </p>
          </section>
        </div>

        <aside className="trade-layout__side">
          <section className="paper-card trade-panel" aria-labelledby="trade-fx-title">
            <div className="paper-card__head">
              <div>
                <div className="eyebrow">FX</div>
                <h2 id="trade-fx-title">為替</h2>
              </div>
              <span className="paper-card__note">翌月の想定</span>
            </div>
            <div className="trade-fx-figures">
              <div>
                <span>調達コスト指数</span>
                <strong>{fxIndex.toFixed(2)}</strong>
              </div>
              <div>
                <span>ヘッジ適用後</span>
                <strong>{player.fxHedgeMonths > 0 ? effectiveFx.toFixed(2) : '—'}</strong>
              </div>
              <div>
                <span>USD/JPY</span>
                <strong>{fxRates.usdJpy}</strong>
              </div>
              <div>
                <span>{fxRates.eurLabel}</span>
                <strong>{fxRates.eurJpy}</strong>
              </div>
            </div>
            <p className="trade-panel__footnote">
              海外委託生産の原価は、この指数に応じて毎月変動する。為替ヘッジは12か月、変動の75%を抑制する。
              {player.fxHedgeMonths > 0
                ? ` 現在、契約中（残り${player.fxHedgeMonths}か月）。`
                : ' 現在、ヘッジなし。'}
            </p>
          </section>

          <section className="paper-card trade-panel" aria-labelledby="trade-used-title">
            <div className="paper-card__head">
              <div>
                <div className="eyebrow">SECONDARY MARKET</div>
                <h2 id="trade-used-title">中古流通</h2>
              </div>
              <span className="paper-card__note">先月・自社製品</span>
            </div>
            <div className="trade-used-figures">
              <div>
                <span>中古ハード</span>
                <strong>{formatUnits(snapshot.market.usedHardwareUnits, '台')}</strong>
              </div>
              <div>
                <span>中古ソフト</span>
                <strong>{formatUnits(snapshot.market.usedSoftwareUnits, '本')}</strong>
              </div>
            </div>
            <p className="trade-panel__footnote">
              中古市場は発売からの経過月数に応じて拡大し、新作・新ハードの需要を一部置き換える。
              日本は西欧州より中古流通が大きい。地域ロックなしの本体は海外で並行輸入の影響も受ける。
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
