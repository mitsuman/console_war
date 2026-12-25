import { useMemo, useState } from 'react';
import { MARKETS } from '../sim/data';
import { dateLabel } from '../sim/time';
import { formatOku, formatPercent, formatUnits } from '../lib/format';
import { buildWorldMapData, type WorldMarketSummary } from '../lib/worldMap';
import { getWorldDominationStatus } from '../lib/worldDomination';
import {
  MARKET_CONNECTIONS,
  WORLD_LAND_PATHS,
  WORLD_MARKET_EDGES,
  WORLD_MARKET_POSITIONS,
  WORLD_MAP_HEIGHT,
  WORLD_MAP_WIDTH,
} from '../sim/world';
import type { History, MarketId } from '../sim/types';

interface WorldMapPageProps {
  history: History;
  index: number;
}

function nodeRadius(summary: WorldMarketSummary): number {
  return Math.min(19, Math.max(8.5, 8 + Math.sqrt(Math.max(0, summary.households)) / 800));
}

function routeNames(market: MarketId): string {
  return MARKET_CONNECTIONS[market].map((neighbor) => MARKETS[neighbor].name).join('・');
}

function worldRoutePath(a: MarketId, b: MarketId): string {
  const from = WORLD_MARKET_POSITIONS[a];
  const to = WORLD_MARKET_POSITIONS[b];
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const distance = Math.hypot(dx, dy);
  const bend = Math.min(78, distance * 0.16);
  const midX = (from.x + to.x) / 2;
  const midY = (from.y + to.y) / 2;
  const horizontal = Math.abs(dx) >= Math.abs(dy);
  const controlX = horizontal ? midX : midX - bend;
  const controlY = horizontal ? midY - bend : midY;
  return `M${from.x} ${from.y} Q${controlX.toFixed(1)} ${controlY.toFixed(1)} ${to.x} ${to.y}`;
}

function WorldGraph({
  summaries,
  selected,
  onSelect,
  showLand,
}: {
  summaries: WorldMarketSummary[];
  selected: MarketId;
  onSelect: (market: MarketId) => void;
  showLand: boolean;
}) {
  const summaryByMarket = useMemo(
    () => new Map(summaries.map((summary) => [summary.market, summary])),
    [summaries],
  );
  const isRouteSelected = (a: MarketId, b: MarketId) => a === selected || b === selected;
  return (
    <svg
      className={`world-graph ${showLand ? 'world-graph--map' : 'world-graph--network'}`}
      viewBox={`0 0 ${WORLD_MAP_WIDTH} ${WORLD_MAP_HEIGHT}`}
      role="img"
      aria-label={showLand ? '世界地図と市場ルート' : '市場ネットワーク図'}
    >
      <defs>
        <radialGradient id={`${showLand ? 'map' : 'network'}-glow`} cx="50%" cy="50%" r="65%">
          <stop offset="0%" stopColor={showLand ? '#20392c' : '#19271f'} />
          <stop offset="100%" stopColor={showLand ? '#0d1511' : '#0b110e'} />
        </radialGradient>
        <linearGradient id={`${showLand ? 'map' : 'network'}-land`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#30473a" />
          <stop offset="100%" stopColor="#21352a" />
        </linearGradient>
      </defs>
      <rect width={WORLD_MAP_WIDTH} height={WORLD_MAP_HEIGHT} fill={`url(#${showLand ? 'map' : 'network'}-glow)`} />
      {showLand ? (
        <>
          {[1, 2, 3, 4, 5, 6, 7].map((index) => (
            <line
              key={`v-${index}`}
              x1={(WORLD_MAP_WIDTH / 8) * index}
              x2={(WORLD_MAP_WIDTH / 8) * index}
              y1="0"
              y2={WORLD_MAP_HEIGHT}
              className="world-graticule"
            />
          ))}
          {[1, 2, 3, 4, 5].map((index) => (
            <line
              key={`h-${index}`}
              x1="0"
              x2={WORLD_MAP_WIDTH}
              y1={(WORLD_MAP_HEIGHT / 6) * index}
              y2={(WORLD_MAP_HEIGHT / 6) * index}
              className="world-graticule"
            />
          ))}
          <g className="world-land">
            {WORLD_LAND_PATHS.map((path, index) => (
              <path key={index} d={path} />
            ))}
          </g>
        </>
      ) : null}

      <g className="world-routes">
        {WORLD_MARKET_EDGES.map(([a, b]) => (
          <path
            key={`${a}-${b}`}
            d={worldRoutePath(a, b)}
            className={`world-route ${isRouteSelected(a, b) ? 'is-selected' : ''}`}
          />
        ))}
      </g>

      <g className="world-nodes">
        {summaries.map((summary) => {
          const position = WORLD_MARKET_POSITIONS[summary.market];
          const radius = showLand ? nodeRadius(summary) : nodeRadius(summary) + 1.5;
          const fill = summary.topPlatform?.color ?? '#3e5e4d';
          const isSelected = selected === summary.market;
          return (
            <g
              key={summary.market}
              className={`world-node ${isSelected ? 'is-selected' : ''}`}
              role="button"
              tabIndex={0}
              aria-label={`${summary.name}市場を選択`}
              onClick={() => onSelect(summary.market)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onSelect(summary.market);
                }
              }}
            >
              <title>{`${summary.name}：世帯 ${formatUnits(summary.households, '世帯')} / 実稼働 ${formatUnits(summary.activeConsoles, '台')} / 首位 ${summary.topPlatform?.name ?? 'なし'}`}</title>
              <circle className="world-node__hit" cx={position.x} cy={position.y} r={radius + 12} />
              <circle
                className="world-node__dot"
                cx={position.x}
                cy={position.y}
                r={radius}
                fill={fill}
              />
              {isSelected ? (
                <circle
                  className="world-node__ring"
                  cx={position.x}
                  cy={position.y}
                  r={radius + 5}
                />
              ) : null}
              <text
                className="world-node__label"
                x={position.x}
                y={position.y + (showLand ? radius + 13 : radius + 16)}
                textAnchor="middle"
              >
                {MARKETS[summary.market].shortName}
              </text>
              {!showLand ? (
                <text
                  className="world-node__sub"
                  x={position.x}
                  y={position.y - radius - 5}
                  textAnchor="middle"
                >
                  {summary.companyCount}社
                </text>
              ) : null}
            </g>
          );
        })}
      </g>
    </svg>
  );
}

export function WorldMapPage({ history, index }: WorldMapPageProps) {
  const currentIndex = Math.max(0, Math.min(index, history.snapshots.length - 1));
  const snapshot = history.snapshots[currentIndex];
  const data = useMemo(() => buildWorldMapData(snapshot), [snapshot]);
  const [selected, setSelected] = useState<MarketId>('jp');
  const selectedSummary =
    data.summaries.find((summary) => summary.market === selected) ?? data.summaries[0];
  const selectedCount = data.summaries.length;
  const leaders = [...snapshot.companies]
    .filter((company) => company.status === 'active')
    .sort((a, b) => b.firmValue - a.firmValue || a.id.localeCompare(b.id))
    .slice(0, 5)
    .map((company) => ({
      company,
      status: getWorldDominationStatus(snapshot, company.id),
    }))
    .filter((entry) => entry.status);

  return (
    <section className="world-page" aria-labelledby="world-map-title">
      <header className="hardware-market-hero">
        <div>
          <div className="eyebrow">WORLD MARKET ATLAS / CONNECTED REGIONS</div>
          <h2 id="world-map-title">ワールドマップ</h2>
          <p>
            世界11市場の世帯・実稼働・首位ハード・首位ソフトを、地図とルート網で俯瞰する。
            市場は隣接する地域からしか開拓できない。
          </p>
        </div>
        <div className="hardware-market-hero__meta">
          <span>SELECTED MONTH</span>
          <strong>{dateLabel(currentIndex)}</strong>
          <small>{selectedCount} markets / {data.totalCompanies} companies</small>
        </div>
      </header>

      <div className="hardware-market-kpis world-kpis" aria-label="世界市場の合計">
        <article className="hardware-market-kpi">
          <span>ゲーム世帯</span>
          <strong>{formatUnits(data.totalHouseholds, '世帯')}</strong>
          <small>世界の全地域合計 / 年々増加</small>
        </article>
        <article className="hardware-market-kpi">
          <span>実稼働台数</span>
          <strong>{formatUnits(data.totalActiveConsoles, '台')}</strong>
          <small>2台上限 {formatUnits(data.totalCapacity, '台')}</small>
        </article>
        <article className="hardware-market-kpi">
          <span>企業数</span>
          <strong>{data.totalCompanies}社</strong>
          <small>
            ハード {data.totalHardwareCompanies} / ソフト {data.totalSoftwareCompanies}
          </small>
        </article>
        <article className="hardware-market-kpi">
          <span>今月のソフト売上</span>
          <strong>{formatOku(data.totalSoftwareRevenue, 1)}</strong>
          <small>{formatUnits(data.totalSoftwareUnits, '本')} / 月次小売ベース</small>
        </article>
      </div>

      <section className="world-panel world-panel--map" aria-labelledby="world-map-graphic-title">
        <div className="world-panel__head">
          <div>
            <div className="eyebrow">WORLD MAP / ROUTE NETWORK</div>
            <h3 id="world-map-graphic-title">世界地図と市場ルート</h3>
          </div>
          <span>円の大きさ = ゲーム世帯 / 色 = 首位ハード</span>
        </div>
        <WorldGraph
          summaries={data.summaries}
          selected={selected}
          onSelect={setSelected}
          showLand
        />
        <div className="world-map-foot">
          <span>北米・西欧州・日本が初期の三大市場</span>
          <span>日本から西欧州へは北米経由</span>
          <span>東欧州・ロシアは西欧州側の支線</span>
        </div>
      </section>

      <div className="world-layout">
        <section className="world-panel world-panel--network" aria-labelledby="world-network-title">
          <div className="world-panel__head">
            <div>
              <div className="eyebrow">ROUTE GRAPH</div>
              <h3 id="world-network-title">ネットワーク図</h3>
            </div>
            <span>隣接する市場だけに販路を伸ばせる</span>
          </div>
          <WorldGraph
            summaries={data.summaries}
            selected={selected}
            onSelect={setSelected}
            showLand={false}
          />
        </section>

        {selectedSummary ? (
          <section className="world-selected" aria-label={`${selectedSummary.name}のマーケットサマリ`}>
            <div className="world-selected__head">
              <div>
                <span className="eyebrow">SELECTED MARKET</span>
                <h3>{selectedSummary.name}</h3>
                <small>{selectedSummary.nameEn}</small>
              </div>
              <span className="world-selected__connections">
                接続: {routeNames(selectedSummary.market)}
              </span>
            </div>
            <dl className="world-selected__stats">
              <div>
                <dt>ゲーム世帯</dt>
                <dd>{formatUnits(selectedSummary.households, '世帯')}</dd>
              </div>
              <div>
                <dt>2台上限</dt>
                <dd>{formatUnits(selectedSummary.capacity, '台')}</dd>
              </div>
              <div>
                <dt>実稼働</dt>
                <dd>{formatUnits(selectedSummary.activeConsoles, '台')}</dd>
              </div>
              <div>
                <dt>世帯平均</dt>
                <dd>{selectedSummary.householdAverage.toFixed(2)}台</dd>
              </div>
              <div>
                <dt>首位ハード</dt>
                <dd>
                  {selectedSummary.topPlatform
                    ? `${selectedSummary.topPlatform.name}（${(selectedSummary.topPlatform.share * 100).toFixed(1)}%）`
                    : 'なし'}
                </dd>
              </div>
              <div>
                <dt>首位ソフト</dt>
                <dd>{selectedSummary.topGame?.title ?? '今月の販売なし'}</dd>
              </div>
              <div>
                <dt>企業</dt>
                <dd>
                  {selectedSummary.companyCount}社（H {selectedSummary.hardwareCompanyCount} / S{' '}
                  {selectedSummary.softwareCompanyCount}）
                </dd>
              </div>
              <div>
                <dt>今月のソフト</dt>
                <dd>{formatOku(selectedSummary.softwareRevenue, 1)}</dd>
              </div>
            </dl>
          </section>
        ) : null}
      </div>

      <section className="world-region-panel" aria-labelledby="world-regions-title">
        <div className="world-panel__head">
          <div>
            <div className="eyebrow">REGIONAL SUMMARIES</div>
            <h3 id="world-regions-title">各地域のマーケットサマリ</h3>
          </div>
          <span>地域を選ぶと地図とネットワーク図が連動</span>
        </div>
        <div className="world-region-grid">
          {data.summaries.map((summary) => (
            <button
              type="button"
              key={summary.market}
              className={`world-region-card ${selected === summary.market ? 'is-selected' : ''}`}
              onClick={() => setSelected(summary.market)}
              aria-pressed={selected === summary.market}
            >
              <div className="world-region-card__head">
                <span>{summary.nameEn}</span>
                <strong>{summary.name}</strong>
              </div>
              <div className="world-region-card__figures">
                <div>
                  <span>ゲーム世帯</span>
                  <strong>{formatUnits(summary.households, '世帯')}</strong>
                </div>
                <div>
                  <span>実稼働</span>
                  <strong>{formatUnits(summary.activeConsoles, '台')}</strong>
                </div>
                <div>
                  <span>首位ハード</span>
                  <strong>{summary.topPlatform?.name ?? 'なし'}</strong>
                </div>
                <div>
                  <span>首位ソフト</span>
                  <strong>{summary.topGame?.title ?? 'なし'}</strong>
                </div>
              </div>
              <div className="world-region-card__meta">
                <span>企業 {summary.companyCount}社</span>
                <span>ソフト {formatOku(summary.softwareRevenue, 1)}</span>
              </div>
              <small className="world-region-card__route">接続: {routeNames(summary.market)}</small>
            </button>
          ))}
        </div>
      </section>

      <section className="world-leaders" aria-labelledby="world-leaders-title">
        <div className="world-panel__head">
          <div>
            <div className="eyebrow">WORLD DOMINATION STANDINGS</div>
            <h3 id="world-leaders-title">世界制覇ランキング</h3>
          </div>
          <span>11市場への進出と企業価値1位で世界制覇</span>
        </div>
        <div className="world-leader-list">
          {leaders.map((entry, index) => {
            const status = entry.status!;
            return (
              <div
                className={`world-leader-row ${status.conquered ? 'is-conquered' : ''}`}
                key={entry.company.id}
              >
                <span className="world-leader-row__rank">{index + 1}</span>
                <div className="world-leader-row__name">
                  <strong>{entry.company.name}</strong>
                  <small>{MARKETS[entry.company.home].name}拠点</small>
                </div>
                <span>市場 {status.enteredCount}/{status.marketCount}</span>
                <span>世界売上 {formatPercent(status.globalRevenueShare, 1)}</span>
                <span className="world-leader-row__status">
                  {status.conquered ? '世界制覇' : '未到'}
                </span>
              </div>
            );
          })}
        </div>
      </section>
    </section>
  );
}
