import { useMemo, useState } from 'react';
import type { ConsoleState, History, MarketId, MonthSnapshot } from '../sim/types';
import { getMarketStats } from '../lib/narrator';
import { START_MONTH, START_YEAR, yearOf } from '../sim/time';
import { GAMING_HOUSEHOLD_CONSOLE_LIMIT, MARKETS, MARKET_IDS } from '../sim/data';
import { formatOku, formatPercent, formatUnits } from '../lib/format';

type ShareMode = 'monthly' | 'installed';

interface MarketBoardProps {
  history: History;
  index: number;
  snapshot: MonthSnapshot;
  market: MarketId;
}

interface ShareSeries {
  consoleId: string;
  name: string;
  ownerName: string;
  color: string;
  shares: number[];
  currentShare: number;
  currentValue: number;
  hasAnyValue: boolean;
}

const CHART_WIDTH = 760;
const CHART_HEIGHT = 270;
const CHART_LEFT = 42;
const CHART_RIGHT = 10;
const CHART_TOP = 14;
const CHART_BOTTOM = 30;
const PLOT_WIDTH = CHART_WIDTH - CHART_LEFT - CHART_RIGHT;
const PLOT_HEIGHT = CHART_HEIGHT - CHART_TOP - CHART_BOTTOM;

function installedBaseValue(console: ConsoleState, market: MarketId): number {
  return console.installedBase[market];
}

function monthlySalesValue(console: ConsoleState, market: MarketId): number {
  return console.monthSales[market];
}

function buildShareSeries(
  history: History,
  index: number,
  mode: ShareMode,
  market: MarketId,
): ShareSeries[] {
  const current = history.snapshots[index];
  const consoles = current.consoles;
  const length = index + 1;
  const monthlyTotals = new Array<number>(length).fill(0);
  const valuesByConsole = new Map<string, number[]>();

  for (const console of consoles) {
    valuesByConsole.set(console.id, new Array<number>(length).fill(0));
  }

  for (let month = 0; month < length; month += 1) {
    const snapshot = history.snapshots[month];
    for (const console of snapshot.consoles) {
      if (!valuesByConsole.has(console.id)) continue;
      const value = mode === 'monthly' ? monthlySalesValue(console, market) : installedBaseValue(console, market);
      valuesByConsole.get(console.id)![month] = value;
      monthlyTotals[month] += value;
    }
  }

  return consoles
    .map((console) => {
      const values = valuesByConsole.get(console.id) ?? [];
      const shares = values.map((value, month) => {
        const total = monthlyTotals[month];
        return total > 0 ? value / total : 0;
      });
      const currentValue = values[index] ?? 0;
      const currentTotal = monthlyTotals[index] ?? 0;
      return {
        consoleId: console.id,
        name: console.name,
        ownerName: current.companies.find((company) => company.id === console.ownerId)?.shortName ?? '',
        color: console.color,
        shares,
        currentShare: currentTotal > 0 ? currentValue / currentTotal : 0,
        currentValue,
        hasAnyValue: values.some((value) => value > 0),
      };
    })
    .filter((series) => series.hasAnyValue)
    .sort((a, b) => b.currentShare - a.currentShare);
}

function chartPath(shares: number[], xMax: number): string {
  const points = shares.map((share, month) => {
    const x = CHART_LEFT + (month / Math.max(1, xMax)) * PLOT_WIDTH;
    const y = CHART_TOP + (1 - Math.max(0, Math.min(1, share))) * PLOT_HEIGHT;
    return `${month === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`;
  });
  return points.join(' ');
}

export function MarketBoard({ history, index, snapshot, market }: MarketBoardProps) {
  const [mode, setMode] = useState<ShareMode>('monthly');
  const stats = useMemo(() => getMarketStats(snapshot, market), [snapshot, market]);
  const series = useMemo(
    () => buildShareSeries(history, index, mode, market),
    [history, index, mode, market],
  );
  const marketHouseholds = snapshot.gamingHouseholds?.[market] ?? 0;
  const marketActiveConsoles = snapshot.consoles.reduce(
    (sum, console) => sum + console.installedBase[market],
    0,
  );
  const regions = useMemo(
    () =>
      MARKET_IDS.map((market) => {
        const hardwareUnits = snapshot.consoles.reduce(
          (sum, console) => sum + console.monthSales[market],
          0,
        );
        const softwareUnits = snapshot.games.reduce(
          (sum, game) => sum + game.month.salesByMarket[market],
          0,
        );
        const topConsole = [...snapshot.consoles]
          .filter((console) => console.monthSales[market] > 0)
          .sort((a, b) => b.monthSales[market] - a.monthSales[market])[0];
        return {
          id: market,
          name: MARKETS[market].shortName,
          hardwareUnits,
          softwareUnits,
          topConsole,
        };
      }),
    [snapshot],
  );
  const showChart = index >= 2;
  const xMax = Math.max(3, index);

  const yearTicks = useMemo(() => {
    const firstYear = history.startYear;
    const lastYear = yearOf(xMax);
    const ticks: number[] = [];
    for (let year = firstYear; year <= lastYear; year += 1) {
      ticks.push(year);
    }
    return ticks;
  }, [history.startYear, xMax]);

  const currentMonth = mode === 'monthly' ? '月間販売' : '累計普及';
  const bestSeries = series[0];
  const currentLabel = mode === 'monthly'
    ? `${MARKETS[market].shortName}の今月のハード販売`
    : `${MARKETS[market].shortName}の累計普及台数`;

  return (
    <section className="market-board" aria-label="市場ボード">
      <div className="market-board__head">
        <div>
          <div className="eyebrow">MARKET BOARD / {MARKETS[market].nameEn}</div>
          <h2>ハード勢力図 <small>{MARKETS[market].name}市場</small></h2>
        </div>
        <div className="segmented segmented--dark" role="group" aria-label="表示指標">
          <button
            type="button"
            className={mode === 'monthly' ? 'is-active' : ''}
            aria-pressed={mode === 'monthly'}
            onClick={() => setMode('monthly')}
          >
            月間
          </button>
          <button
            type="button"
            className={mode === 'installed' ? 'is-active' : ''}
            aria-pressed={mode === 'installed'}
            onClick={() => setMode('installed')}
          >
            累計
          </button>
        </div>
      </div>

      <div className="market-board__current">
        <div className="market-board__current-label">
          {currentLabel}
          <span>{bestSeries ? `${bestSeries.name}が${formatPercent(bestSeries.currentShare)}` : 'データなし'}</span>
        </div>
        <div className="share-bar" role="img" aria-label={`${currentLabel}のシェア`}>
          {series.map((item) => (
            <span
              key={item.consoleId}
              className="share-bar__segment"
              style={{ width: `${item.currentShare * 100}%`, background: item.color }}
              title={`${item.name}: ${formatPercent(item.currentShare)}`}
            >
              {item.currentShare >= 0.07 ? formatPercent(item.currentShare) : ''}
            </span>
          ))}
        </div>
        <div className="share-legend">
          {series.map((item) => (
            <div className="share-legend__item" key={item.consoleId}>
              <span className="swatch" style={{ background: item.color }} />
              <span className="share-legend__name">{item.name}</span>
              <span className="share-legend__value">{formatPercent(item.currentShare)}</span>
            </div>
          ))}
        </div>
      </div>

      {showChart ? (
        <div className="market-chart">
          <div className="market-chart__caption">
            <span>{currentMonth}シェアの推移</span>
            <span>{bestSeries ? `首位 ${bestSeries.name}` : '観測中'}</span>
          </div>
          <svg
            viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
            role="img"
            aria-label={`${currentMonth}シェアの推移。${series
              .slice(0, 3)
              .map((item) => `${item.name} ${formatPercent(item.currentShare)}`)
              .join('、')}`}
            className="market-chart__svg"
          >
            {[0, 25, 50, 75, 100].map((tick) => {
              const y = CHART_TOP + (1 - tick / 100) * PLOT_HEIGHT;
              return (
                <g key={tick}>
                  <line
                    x1={CHART_LEFT}
                    x2={CHART_WIDTH - CHART_RIGHT}
                    y1={y}
                    y2={y}
                    stroke="rgba(218, 232, 214, 0.11)"
                    strokeDasharray={tick === 0 ? undefined : '2 5'}
                  />
                  <text
                    x={CHART_LEFT - 9}
                    y={y + 4}
                    textAnchor="end"
                    className="chart-axis-label"
                  >
                    {tick}%
                  </text>
                </g>
              );
            })}

            {yearTicks.map((year) => {
              const monthIndex = (year - history.startYear) * 12;
              const x = CHART_LEFT + (monthIndex / Math.max(1, xMax)) * PLOT_WIDTH;
              if (monthIndex > xMax + 0.01) return null;
              return (
                <g key={year}>
                  <line
                    x1={x}
                    x2={x}
                    y1={CHART_TOP}
                    y2={CHART_TOP + PLOT_HEIGHT}
                    stroke="rgba(218, 232, 214, 0.06)"
                  />
                  <text x={x} y={CHART_HEIGHT - 8} textAnchor="middle" className="chart-axis-label">
                    {year}
                  </text>
                </g>
              );
            })}

            {series.map((item) => (
              <g key={item.consoleId}>
                <path
                  d={chartPath(item.shares, xMax)}
                  fill="none"
                  stroke={item.color}
                  strokeWidth={2.1}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  opacity={0.94}
                />
                {item.currentShare > 0 ? (
                  <circle
                    cx={CHART_LEFT + (index / Math.max(1, xMax)) * PLOT_WIDTH}
                    cy={CHART_TOP + (1 - item.currentShare) * PLOT_HEIGHT}
                    r={3}
                    fill={item.color}
                    stroke="#19201c"
                    strokeWidth={1.4}
                  />
                ) : null}
              </g>
            ))}

            <line
              x1={CHART_LEFT}
              x2={CHART_WIDTH - CHART_RIGHT}
              y1={CHART_TOP + PLOT_HEIGHT}
              y2={CHART_TOP + PLOT_HEIGHT}
              stroke="rgba(218, 232, 214, 0.22)"
            />
          </svg>
        </div>
      ) : (
        <div className="market-chart market-chart--empty">
          <div className="market-chart__empty-kicker">OBSERVATION START</div>
          <strong>{START_YEAR}年{START_MONTH}月、観測開始。</strong>
          <p>数か月分のデータがたまると、ここにハードシェアの推移が描かれる。</p>
        </div>
      )}

      <div className="region-board">
        <div className="region-board__head">
          <span>REGIONAL WATCH</span>
          <span>{MARKET_IDS.length} MARKETS</span>
        </div>
        <div className="region-grid">
          {regions.map((region) => (
            <div
              className="region-item"
              key={region.id}
              title={`${region.name}：ハード${formatUnits(region.hardwareUnits, '台')}、ソフト${formatUnits(region.softwareUnits, '本')}、首位${region.topConsole?.name ?? 'なし'}`}
            >
              <span className="region-item__name">{region.name}</span>
              <strong>{formatUnits(region.hardwareUnits, '台')}</strong>
              <span className="region-item__top">
                {region.topConsole ? (
                  <>
                    <i style={{ background: region.topConsole.color }} aria-hidden="true" />
                    {region.topConsole.name}
                  </>
                ) : (
                  '──'
                )}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="market-stats">
        <div className="market-stat">
          <span>ハード販売</span>
          <strong>{formatUnits(stats.hardwareUnits, '台')}</strong>
        </div>
        <div className="market-stat">
          <span>ソフト販売</span>
          <strong>{formatUnits(stats.softwareUnits, '本')}</strong>
        </div>
        <div className="market-stat">
          <span>ディスク機比率</span>
          <strong>
            {formatPercent(stats.cdHardwareShare + stats.dvdHardwareShare)}
          </strong>
        </div>
        <div className="market-stat">
          <span>ソフト小売規模</span>
          <strong>{formatOku(stats.softwareRevenue, 0)}</strong>
        </div>
      </div>

      <div className="market-board__foot">
        <span>PACKAGE MARKET</span>
        <span>
          CD {formatPercent(stats.cdHardwareShare)} / DVD{' '}
          {formatPercent(stats.dvdHardwareShare)}
        </span>
        <span>
          世帯 {formatUnits(marketHouseholds, '世帯')} / 2台上限{' '}
          {formatUnits(marketHouseholds * GAMING_HOUSEHOLD_CONSOLE_LIMIT, '台')} / 実稼働{' '}
          {formatUnits(marketActiveConsoles, '台')}
        </span>
        <span className="market-board__live">
          <i aria-hidden="true" />
          COM観測中
        </span>
      </div>
    </section>
  );
}
