import { useMemo } from 'react';
import { dateLabel } from '../sim/time';
import type { History } from '../sim/types';
import { formatOku, formatUnits } from '../lib/format';
import { buildHardwareMarket } from '../lib/hardwareMarket';
import { MARKETS, MARKET_IDS } from '../sim/data';

interface HardwareMarketPageProps {
  history: History;
  index: number;
}

export function HardwareMarketPage({ history, index }: HardwareMarketPageProps) {
  const data = useMemo(() => buildHardwareMarket(history, index), [history, index]);
  const { rows, summary, households } = data;
  const activeCount = rows.filter((row) => row.active).length;

  return (
    <section className="hardware-market-page" aria-labelledby="hardware-market-title">
      <header className="hardware-market-hero">
        <div>
          <div className="eyebrow">PLATFORM LEDGER / WORLDWIDE</div>
          <h2 id="hardware-market-title">ハード市場</h2>
          <p>
            ハードの総販売台数、実稼働台数、ハード別のソフト売上を、
            {dateLabel(index)}時点までの累計で見る。
          </p>
        </div>
        <div className="hardware-market-hero__meta">
          <span>SELECTED MONTH</span>
          <strong>{dateLabel(index)}</strong>
          <small>
            {activeCount}機種が販売中 / 全{rows.length}機種
          </small>
        </div>
      </header>

      <div className="hardware-market-kpis" aria-label="ハード市場の合計">
        <article className="hardware-market-kpi">
          <span>ハード総販売台数</span>
          <strong>{formatUnits(summary.totalSold, '台')}</strong>
          <small>
            今月 +{formatUnits(summary.currentHardwareUnits, '台')} / 発売からの累計
          </small>
        </article>
        <article className="hardware-market-kpi">
          <span>実稼働台数</span>
          <strong>{formatUnits(summary.installedBase, '台')}</strong>
          <small>経年劣化と後継機への買い替えを反映</small>
        </article>
        <article className="hardware-market-kpi">
          <span>ソフト累計売上</span>
          <strong>{formatOku(summary.lifetimeSoftwareRevenue, 1)}</strong>
          <small>
            {formatUnits(summary.lifetimeSoftwareUnits, '本')} / 1986年1月からの小売ベース
          </small>
        </article>
        <article className="hardware-market-kpi">
          <span>今月のソフト売上</span>
          <strong>{formatOku(summary.currentSoftwareRevenue, 1)}</strong>
          <small>{formatUnits(summary.currentSoftwareUnits, '本')} / 選択月の小売ベース</small>
        </article>
      </div>

      <section className="hardware-household-panel" aria-labelledby="hardware-households-title">
        <div className="hardware-household-panel__head">
          <div>
            <div className="eyebrow">HOUSEHOLD INSTALL BASE</div>
            <h3 id="hardware-households-title">ゲーム世帯と2台上限</h3>
          </div>
          <span>世帯数は年々増加 / 3台目は既存機を入替</span>
        </div>
        <div className="hardware-household-grid">
          {MARKET_IDS.map((market) => {
            const householdsCount = households.householdsByMarket[market];
            const capacity = households.capacityByMarket[market];
            const active = households.activeByMarket[market];
            const discard = households.discardByMarket[market];
            const average = householdsCount > 0 ? active / householdsCount : 0;
            return (
              <article className="hardware-household-card" key={market}>
                <div className="hardware-household-card__market">
                  <span>{MARKETS[market].name}</span>
                  <strong>{formatUnits(householdsCount, '世帯')}</strong>
                </div>
                <dl>
                  <div>
                    <dt>2台上限</dt>
                    <dd>{formatUnits(capacity, '台')}</dd>
                  </div>
                  <div>
                    <dt>実稼働</dt>
                    <dd>{formatUnits(active, '台')}</dd>
                  </div>
                  <div>
                    <dt>世帯平均</dt>
                    <dd>{average.toFixed(2)}台</dd>
                  </div>
                  <div>
                    <dt>今月の入替廃棄</dt>
                    <dd>{formatUnits(discard, '台')}</dd>
                  </div>
                </dl>
              </article>
            );
          })}
        </div>
        <p className="hardware-household-cumulative">
          観測期間中の累計入替廃棄：
          {MARKET_IDS.map((market, index) => (
            <span key={market}>
              {index > 0 ? ' / ' : ''}
              {MARKETS[market].name} {formatUnits(households.lifetimeDiscardByMarket[market], '台')}
            </span>
          ))}
        </p>
        <p className="hardware-household-note">
          ゲームをする世帯は市場ごとに毎年増える。各世帯はゲーム機を2台まで保有でき、上限を超える購入は既存の2台のどちらかを手放す。
          実稼働台数は、その入替廃棄と経年劣化・後継機への買い替えを差し引いた現在の稼働台数。
        </p>
      </section>

      <section className="hardware-market-panel" aria-labelledby="hardware-market-ledger-title">
        <div className="hardware-market-panel__head">
          <div>
            <div className="eyebrow">HARDWARE BREAKDOWN</div>
            <h3 id="hardware-market-ledger-title">ハード別の販売・稼働・ソフト売上</h3>
          </div>
          <span>実稼働台数の多い順 / 全市場合計</span>
        </div>

        {rows.length === 0 ? (
          <p className="hardware-market-empty">まだ発売されたハードがない。</p>
        ) : (
          <>
            <p className="hardware-market-scroll-hint">横にスクロールして全項目を表示</p>
          <div className="hardware-market-table-wrap" tabIndex={0} role="region" aria-label="ハード別の販売・稼働・ソフト売上">
            <table className="hardware-market-table">
              <thead>
                <tr>
                  <th scope="col">ハード / 販売元</th>
                  <th scope="col">発売</th>
                  <th scope="col" className="hardware-market-table__num">
                    総販売台数
                  </th>
                  <th scope="col" className="hardware-market-table__num">
                    実稼働台数
                  </th>
                  <th scope="col" className="hardware-market-table__num">
                    ソフト累計販売
                  </th>
                  <th scope="col" className="hardware-market-table__num">
                    ソフト累計売上
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <th scope="row">
                      <div className="hardware-market-model">
                        <span
                          className="hardware-market-model__color"
                          style={{ background: row.color }}
                          aria-hidden="true"
                        />
                        <div>
                          <strong>{row.name}</strong>
                          <small>
                            {row.ownerName} / 第{row.generation}世代
                            <span
                              className={`hardware-market-status ${row.active ? 'is-active' : 'is-retired'}`}
                            >
                              {row.active ? '販売中' : '生産終了'}
                            </span>
                          </small>
                          {row.systemSellerTitle ? (
                            <small>牽引: {row.systemSellerTitle}</small>
                          ) : null}
                        </div>
                      </div>
                    </th>
                    <td className="hardware-market-table__date">{dateLabel(row.launchIndex)}</td>
                    <td className="hardware-market-table__num">
                      <strong>{formatUnits(row.totalSold, '台')}</strong>
                      <small>今月 +{formatUnits(row.currentHardwareUnits, '台')}</small>
                    </td>
                    <td className="hardware-market-table__num">
                      <strong>{formatUnits(row.installedBase, '台')}</strong>
                    </td>
                    <td className="hardware-market-table__num">
                      <strong>{formatUnits(row.lifetimeSoftwareUnits, '本')}</strong>
                      <small>今月 {formatUnits(row.currentSoftwareUnits, '本')}</small>
                    </td>
                    <td className="hardware-market-table__num">
                      <strong>{formatOku(row.lifetimeSoftwareRevenue, 1)}</strong>
                      <small>今月 {formatOku(row.currentSoftwareRevenue, 1)}</small>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" colSpan={2}>
                    合計
                  </th>
                  <td className="hardware-market-table__num">
                    <strong>{formatUnits(summary.totalSold, '台')}</strong>
                    <small>今月 +{formatUnits(summary.currentHardwareUnits, '台')}</small>
                  </td>
                  <td className="hardware-market-table__num">
                    <strong>{formatUnits(summary.installedBase, '台')}</strong>
                  </td>
                  <td className="hardware-market-table__num">
                    <strong>{formatUnits(summary.lifetimeSoftwareUnits, '本')}</strong>
                    <small>今月 {formatUnits(summary.currentSoftwareUnits, '本')}</small>
                  </td>
                  <td className="hardware-market-table__num">
                    <strong>{formatOku(summary.lifetimeSoftwareRevenue, 1)}</strong>
                    <small>今月 {formatOku(summary.currentSoftwareRevenue, 1)}</small>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          </>
        )}

        <p className="hardware-market-note">
          総販売台数は開始時点の既存普及を含む発売からの累計。実稼働台数は、経年劣化、後継機への買い替え、世帯の2台上限による入替廃棄で減少した現在の稼働台数。
          ソフト販売・売上は1986年1月以降の観測期間で、ソフト需要は実稼働台数に比例する。売上は小売ベース。今月の数値は選択中の月の実績。
        </p>
      </section>
    </section>
  );
}
