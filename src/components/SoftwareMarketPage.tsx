import { useEffect, useMemo, useState } from 'react';
import { dateLabel } from '../sim/time';
import type { History } from '../sim/types';
import { formatOku, formatUnits } from '../lib/format';
import { buildSoftwareMarket } from '../lib/softwareMarket';

interface SoftwareMarketPageProps {
  history: History;
  index: number;
}

type SoftwareSort = 'totalUnits' | 'currentUnits' | 'lifetimeRevenue' | 'currentRevenue';

const PAGE_SIZE = 100;

const SORT_OPTIONS: Array<{ value: SoftwareSort; label: string }> = [
  { value: 'totalUnits', label: '累計販売本数順' },
  { value: 'currentUnits', label: '今月販売本数順' },
  { value: 'lifetimeRevenue', label: '累計売上順' },
  { value: 'currentRevenue', label: '今月売上順' },
];

export function SoftwareMarketPage({ history, index }: SoftwareMarketPageProps) {
  const data = useMemo(() => buildSoftwareMarket(history, index), [history, index]);
  const { rows, summary } = data;
  const [platformFilter, setPlatformFilter] = useState('all');
  const [sort, setSort] = useState<SoftwareSort>('totalUnits');
  const [page, setPage] = useState(0);

  const platforms = useMemo(() => {
    const unique = new Map<string, string>();
    for (const row of rows) {
      unique.set(row.platformId, row.platformName);
    }
    return [...unique.entries()].sort((a, b) => a[1].localeCompare(b[1], 'ja'));
  }, [rows]);

  useEffect(() => {
    setPage(0);
  }, [index, platformFilter, sort]);

  useEffect(() => {
    if (
      platformFilter !== 'all' &&
      !platforms.some(([platformId]) => platformId === platformFilter)
    ) {
      setPlatformFilter('all');
    }
  }, [platformFilter, platforms]);

  const filteredRows = useMemo(() => {
    const selected = rows.filter(
      (row) => platformFilter === 'all' || row.platformId === platformFilter,
    );
    return selected.sort((a, b) => {
      const primary =
        sort === 'totalUnits'
          ? b.totalUnits - a.totalUnits
          : sort === 'currentUnits'
            ? b.currentUnits - a.currentUnits
            : sort === 'lifetimeRevenue'
              ? b.lifetimeRevenue - a.lifetimeRevenue
              : b.currentRevenue - a.currentRevenue;
      if (primary !== 0) return primary;
      return (
        b.totalUnits - a.totalUnits ||
        b.lifetimeRevenue - a.lifetimeRevenue ||
        a.title.localeCompare(b.title, 'ja')
      );
    });
  }, [rows, platformFilter, sort]);

  const activeSortLabel =
    SORT_OPTIONS.find((option) => option.value === sort)?.label ?? '累計販売本数順';
  const activeFilterLabel =
    platformFilter === 'all'
      ? 'すべてのハード'
      : (platforms.find(([id]) => id === platformFilter)?.[1] ?? platformFilter);
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const visibleRows = filteredRows.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);
  const firstPosition = filteredRows.length === 0 ? 0 : safePage * PAGE_SIZE + 1;
  const lastPosition = Math.min(filteredRows.length, (safePage + 1) * PAGE_SIZE);

  return (
    <section className="hardware-market-page software-market-page" aria-labelledby="software-market-title">
      <header className="hardware-market-hero">
        <div>
          <div className="eyebrow">SOFTWARE LEDGER / WORLDWIDE</div>
          <h2 id="software-market-title">ソフト市場</h2>
          <p>
            ソフトの累計販売本数、累計売上、選択月の販売をタイトル別に見る。
            {dateLabel(index)}時点。
          </p>
        </div>
        <div className="hardware-market-hero__meta">
          <span>SELECTED MONTH</span>
          <strong>{dateLabel(index)}</strong>
          <small>
            {summary.activeTitles}本が販売中 / 全{summary.totalTitles}本
          </small>
        </div>
      </header>

      <div className="hardware-market-kpis" aria-label="ソフト市場の合計">
        <article className="hardware-market-kpi">
          <span>累計販売本数</span>
          <strong>{formatUnits(summary.totalUnits, '本')}</strong>
          <small>開始時点の旧作を含む累計</small>
        </article>
        <article className="hardware-market-kpi">
          <span>累計売上</span>
          <strong>{formatOku(summary.lifetimeRevenue, 1)}</strong>
          <small>1986年1月以降の小売ベース</small>
        </article>
        <article className="hardware-market-kpi">
          <span>今月の販売本数</span>
          <strong>{formatUnits(summary.currentUnits, '本')}</strong>
          <small>選択月の実績</small>
        </article>
        <article className="hardware-market-kpi">
          <span>今月の売上</span>
          <strong>{formatOku(summary.currentRevenue, 1)}</strong>
          <small>選択月の小売ベース</small>
        </article>
      </div>

      <section className="hardware-market-panel" aria-labelledby="software-market-ledger-title">
        <div className="hardware-market-panel__head">
          <div>
            <div className="eyebrow">SOFTWARE BREAKDOWN</div>
            <h3 id="software-market-ledger-title">ソフト別の販売・売上</h3>
          </div>
          <span>{activeFilterLabel} / {activeSortLabel}</span>
        </div>

        {rows.length === 0 ? (
          <p className="hardware-market-empty">まだ発売されたソフトがない。</p>
        ) : (
          <>
            <div className="software-market-controls">
              <label className="software-market-control">
                <span>ハード</span>
                <select
                  value={platformFilter}
                  onChange={(event) => setPlatformFilter(event.target.value)}
                >
                  <option value="all">すべてのハード</option>
                  {platforms.map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="software-market-control">
                <span>並び順</span>
                <select
                  value={sort}
                  onChange={(event) => setSort(event.target.value as SoftwareSort)}
                >
                  {SORT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <span className="software-market-results">
                全{filteredRows.length}本中 {firstPosition}〜{lastPosition}本
              </span>
            </div>
            <p className="hardware-market-scroll-hint">横にスクロールして全項目を表示</p>
            <div
              className="hardware-market-table-wrap"
              tabIndex={0}
              role="region"
              aria-label="ソフト別の販売・売上"
            >
              <table className="hardware-market-table software-market-table">
                <thead>
                  <tr>
                    <th scope="col">ソフト / 販売元</th>
                    <th scope="col">ハード / ジャンル</th>
                    <th scope="col">発売</th>
                    <th scope="col" className="hardware-market-table__num">
                      累計販売本数
                    </th>
                    <th scope="col" className="hardware-market-table__num">
                      累計売上
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((row) => (
                    <tr key={row.id}>
                      <th scope="row">
                        <div className="hardware-market-model">
                          <span
                            className="hardware-market-model__color"
                            style={{ background: row.ownerColor }}
                            aria-hidden="true"
                          />
                          <div>
                            <strong>{row.title}</strong>
                            <small>
                              {row.ownerName}
                              {row.isLegacy ? ' / 旧作' : ''}
                              {row.isPort ? ' / 移植' : ''}
                              <span
                                className={`hardware-market-status ${row.active ? 'is-active' : 'is-retired'}`}
                              >
                                {row.active ? '販売中' : '販売終了'}
                              </span>
                            </small>
                          </div>
                        </div>
                      </th>
                      <td>
                        <strong>{row.platformName}</strong>
                        <small>{row.genreName}</small>
                      </td>
                      <td className="hardware-market-table__date">{dateLabel(row.releaseIndex)}</td>
                      <td className="hardware-market-table__num">
                        <strong>{formatUnits(row.totalUnits, '本')}</strong>
                        <small>今月 +{formatUnits(row.currentUnits, '本')}</small>
                      </td>
                      <td className="hardware-market-table__num">
                        <strong>{formatOku(row.lifetimeRevenue, 1)}</strong>
                        <small>今月 {formatOku(row.currentRevenue, 1)}</small>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {totalPages > 1 ? (
              <div className="software-market-pager" aria-label="ソフト市場のページ移動">
                <button
                  type="button"
                  className="button button--ghost-dark"
                  disabled={safePage === 0}
                  onClick={() => setPage(Math.max(0, safePage - 1))}
                >
                  前の{PAGE_SIZE}本
                </button>
                <span>
                  {safePage + 1} / {totalPages} ページ
                </span>
                <button
                  type="button"
                  className="button button--ghost-dark"
                  disabled={safePage >= totalPages - 1}
                  onClick={() => setPage(Math.min(totalPages - 1, safePage + 1))}
                >
                  次の{PAGE_SIZE}本
                </button>
              </div>
            ) : null}
          </>
        )}

        <p className="hardware-market-note">
          累計販売本数は開始時点の旧作を含む。累計売上は1986年1月以降の観測期間の小売ベース。
          ハード別の販売台数・稼働台数・ソフト売上は「ハード市場」に、企業ごとの内訳は「企業情報」にまとめている。
        </p>
      </section>
    </section>
  );
}
