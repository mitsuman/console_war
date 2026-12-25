import { useMemo, useState } from 'react';
import type { History } from '../sim/types';
import { buildCompanyTrendSeries, type CompanyTrendMode } from '../lib/companyTrend';

interface CompanyTrendChartProps {
  companyId: string;
  companyName: string;
  history: History;
  upToIndex: number;
}

const CHART_WIDTH = 360;
const CHART_HEIGHT = 170;
const PAD = { top: 14, right: 8, bottom: 22, left: 38 };
const PLOT_WIDTH = CHART_WIDTH - PAD.left - PAD.right;
const PLOT_HEIGHT = CHART_HEIGHT - PAD.top - PAD.bottom;

function niceStep(range: number, targetTicks: number): number {
  if (!(range > 0)) return 0.1;
  const rough = range / Math.max(1, targetTicks);
  const power = 10 ** Math.floor(Math.log10(rough));
  const normalized = rough / power;
  const step = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  return step * power;
}

function axisLabel(value: number): string {
  const absolute = Math.abs(value);
  const rounded = absolute >= 100 ? Math.round(value) : Number(value.toFixed(2));
  return rounded.toLocaleString('ja-JP');
}

function buildPath(points: Array<{ x: number; y: number }>): string {
  return points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');
}

export function CompanyTrendChart({
  companyId,
  companyName,
  history,
  upToIndex,
}: CompanyTrendChartProps) {
  const [mode, setMode] = useState<CompanyTrendMode>('monthly');
  const series = useMemo(
    () => buildCompanyTrendSeries(history, companyId, upToIndex, mode),
    [history, companyId, upToIndex, mode],
  );
  const points = series.points;

  if (points.length === 0) {
    return (
      <div className="focus-trend">
        <div className="focus-section-title">
          <span>売上・純損益の推移</span>
          <span>PERFORMANCE</span>
        </div>
        <p className="focus-trend__empty">まだ業績データがない。</p>
      </div>
    );
  }

  const low = Math.min(0, ...points.map((point) => Math.min(point.revenue, point.profit)));
  const high = Math.max(0, ...points.map((point) => Math.max(point.revenue, point.profit)));
  let yMin: number;
  let yMax: number;
  let ticks: number[];
  if (low === 0 && high === 0) {
    yMin = -0.1;
    yMax = 0.1;
    ticks = [-0.1, 0, 0.1];
  } else {
    const step = niceStep(high - low, 3);
    yMin = Math.floor(low / step) * step;
    yMax = Math.ceil(high / step) * step;
    if (yMin === yMax) yMax = yMin + step;
    const count = Math.min(6, Math.max(1, Math.round((yMax - yMin) / step)));
    ticks = Array.from({ length: count + 1 }, (_, index) => yMin + (yMax - yMin) * (index / count));
  }

  const xFor = (index: number) =>
    points.length === 1
      ? PAD.left + PLOT_WIDTH / 2
      : PAD.left + (index / (points.length - 1)) * PLOT_WIDTH;
  const yFor = (value: number) =>
    PAD.top + ((yMax - value) / Math.max(0.000001, yMax - yMin)) * PLOT_HEIGHT;

  const revenuePath = buildPath(points.map((point, index) => ({ x: xFor(index), y: yFor(point.revenue) })));
  const profitPath = buildPath(points.map((point, index) => ({ x: xFor(index), y: yFor(point.profit) })));
  const zeroY = yFor(0);
  const areaPath =
    points.length > 1
      ? `${buildPath(points.map((point, index) => ({ x: xFor(index), y: yFor(point.revenue) })))} L ${xFor(points.length - 1)} ${zeroY} L ${xFor(0)} ${zeroY} Z`
      : '';
  const labelIndices =
    points.length === 1
      ? [0]
      : [...new Set([0, Math.floor((points.length - 1) / 2), points.length - 1])];
  const lastPointIndex = points.length - 1;
  const markerIndices =
    points.length <= 30 ? points.map((_, index) => index) : [lastPointIndex];
  const label = `${points[0].label}〜${points[lastPointIndex].label}`;

  return (
    <div className="focus-trend">
      <div className="focus-section-title">
        <span>売上・純損益の推移</span>
        <span>PERFORMANCE</span>
      </div>
      <div className="focus-trend__toolbar">
        <div className="focus-trend__toggle" role="group" aria-label="集計単位">
          <button
            type="button"
            aria-pressed={mode === 'annual'}
            onClick={() => setMode('annual')}
          >
            年次
          </button>
          <button
            type="button"
            aria-pressed={mode === 'monthly'}
            onClick={() => setMode('monthly')}
          >
            月次
          </button>
        </div>
        <span className="focus-trend__unit">億円</span>
      </div>
      <figure className="focus-trend__chart">
        <svg
          viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
          role="img"
          aria-label={`${companyName}の売上と純損益の推移（${mode === 'annual' ? '年次' : '月次'}、${label}）`}
        >
          <title>{companyName}の売上と純損益の推移</title>
          {ticks.map((tick) => {
            const y = yFor(tick);
            return (
              <g key={tick}>
                <line
                  className={Math.abs(tick) < 0.000001 ? 'focus-trend__grid focus-trend__grid--zero' : 'focus-trend__grid'}
                  x1={PAD.left}
                  x2={CHART_WIDTH - PAD.right}
                  y1={y}
                  y2={y}
                />
                <text
                  className="focus-trend__axis-label"
                  x={PAD.left - 6}
                  y={y + 2.5}
                  textAnchor="end"
                >
                  {axisLabel(tick)}
                </text>
              </g>
            );
          })}
          {areaPath ? <path className="focus-trend__revenue-area" d={areaPath} /> : null}
          {points.length > 1 ? (
            <>
              <path className="focus-trend__revenue-line" d={revenuePath} />
              <path className="focus-trend__profit-line" d={profitPath} />
            </>
          ) : null}
          {markerIndices.map((index) => {
            const point = points[index];
            return (
              <g key={point.key}>
                <circle
                  className="focus-trend__point focus-trend__point--revenue"
                  cx={xFor(index)}
                  cy={yFor(point.revenue)}
                  r={points.length === 1 || index === lastPointIndex ? 2.2 : 1.5}
                />
                <circle
                  className="focus-trend__point focus-trend__point--profit"
                  cx={xFor(index)}
                  cy={yFor(point.profit)}
                  r={points.length === 1 || index === lastPointIndex ? 2.2 : 1.5}
                />
              </g>
            );
          })}
          {labelIndices.map((index) => (
            <text
              key={labelIndices.indexOf(index)}
              className="focus-trend__axis-label"
              x={xFor(index)}
              y={CHART_HEIGHT - 4}
              textAnchor={index === 0 ? 'start' : index === lastPointIndex ? 'end' : 'middle'}
            >
              {points[index].label}
            </text>
          ))}
        </svg>
        <figcaption className="focus-trend__caption">
          {mode === 'annual' ? '年次合計' : '月ごとの実績'}
          （{series.bankrupt ? '破綻した月まで表示' : '選択中の月まで表示'}）
        </figcaption>
      </figure>
      <div className="focus-trend__foot">
        <div className="focus-trend__legend">
          <span><i className="focus-trend__swatch focus-trend__swatch--revenue" />売上</span>
          <span><i className="focus-trend__swatch focus-trend__swatch--profit" />純損益</span>
        </div>
        <span className="focus-trend__range">{label}</span>
      </div>
    </div>
  );
}
