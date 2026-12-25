import { BANK_INTEREST_RATE_MONTHLY } from '../sim/engine';
import { MARKETS, MARKET_IDS } from '../sim/data';
import type { History, MonthSnapshot } from '../sim/types';
import { dateLabel } from '../sim/time';
import { formatOku, formatPercent } from '../lib/format';
import { findPlayer, getBankStatus, platformName } from '../lib/management';
import { ChevronRightIcon } from './Icons';
import { CompanyIncomeStatement } from './CompanyIncomeStatement';

interface ManagementFinanceProps {
  snapshot: MonthSnapshot;
  history: History;
  playerId: string;
  onOpenBank: () => void;
}

function formatAmount(value: number): string {
  return formatOku(value, 1);
}

function CostBreakdown({
  costs,
  total,
}: {
  costs: Array<{ label: string; value: number }>;
  total: number;
}) {
  const visible = costs.filter((item) => Math.abs(item.value) > 0.0001);
  return (
    <div className="cost-breakdown">
      {visible.length === 0 ? (
        <p className="finance-empty">今月の費用はまだ計上されていない。</p>
      ) : (
        visible
          .sort((a, b) => b.value - a.value)
          .map((item) => {
            const share = total > 0 ? item.value / total : 0;
            return (
              <div className="cost-row" key={item.label}>
                <div className="cost-row__head">
                  <span>{item.label}</span>
                  <strong>
                    {formatAmount(item.value)}
                    <small>{formatPercent(share, 1)}</small>
                  </strong>
                </div>
                <div className="cost-bar" aria-hidden="true">
                  <span style={{ width: `${Math.min(100, share * 100)}%` }} />
                </div>
              </div>
            );
          })
      )}
      <div className="cost-total">
        <span>費用合計</span>
        <strong>{formatAmount(total)}</strong>
      </div>
    </div>
  );
}

export function ManagementFinance({ snapshot, history, playerId, onOpenBank }: ManagementFinanceProps) {
  const company = findPlayer(snapshot, playerId);
  if (!company) return <p className="empty-copy">財務データが見つからない。</p>;

  const bank = getBankStatus(company);
  const revenue = company.month.revenue;
  const costs = company.month.costs;
  const totalRevenue = revenue.total;
  const totalCosts = costs.total;
  const previousSnapshot = history.snapshots[history.snapshots.length - 2];
  const previousCompany = previousSnapshot?.companies.find((candidate) => candidate.id === playerId);
  const operatingExpenses =
    costs.marketing +
    costs.sga +
    costs.consoleRnd +
    costs.productionLine +
    costs.platformDeal +
    costs.trade +
    costs.inventory +
    costs.royalty +
    costs.localization +
    costs.organization;
  const grossProfit = totalRevenue - costs.cogs;
  const operatingProfit = grossProfit - operatingExpenses;
  const netProfit = operatingProfit - costs.interest;

  const royaltyPaid = snapshot.games
    .filter((game) => game.ownerId === playerId && game.active && game.month.royalty > 0)
    .sort((a, b) => b.month.royalty - a.month.royalty)
    .slice(0, 5);
  const royaltyEarned = snapshot.games
    .filter((game) => {
      if (!game.active || game.month.royalty <= 0) return false;
      const platform = snapshot.consoles.find((console) => console.id === game.platformId);
      return platform?.ownerId === playerId;
    })
    .sort((a, b) => b.month.royalty - a.month.royalty)
    .slice(0, 5);
  const costItems = [
    { label: '製造原価', value: costs.cogs },
    { label: '広告宣伝費', value: costs.marketing },
    { label: '販売管理費', value: costs.sga },
    { label: 'ハード研究開発費', value: costs.consoleRnd },
    { label: '生産ライン費用', value: costs.productionLine },
    { label: 'プラットフォーム契約費', value: costs.platformDeal },
    { label: '海外販路費用', value: costs.trade },
    { label: '在庫評価・保管費', value: costs.inventory },
    { label: 'ロイヤルティ支払', value: costs.royalty },
    { label: '海外現地化費', value: costs.localization },
    { label: '組織投資・ライン増減', value: costs.organization },
    { label: '支払利息', value: costs.interest },
  ];
  const kpis = [
    {
      label: '売上高',
      value: totalRevenue,
      previous: previousCompany?.month.revenue.total,
      tone: 'neutral' as const,
    },
    {
      label: '営業利益',
      value: operatingProfit,
      previous: previousCompany
        ? previousCompany.month.revenue.total -
          previousCompany.month.costs.cogs -
          (previousCompany.month.costs.marketing +
            previousCompany.month.costs.sga +
          previousCompany.month.costs.consoleRnd +
          previousCompany.month.costs.productionLine +
          previousCompany.month.costs.platformDeal +
            previousCompany.month.costs.trade +
            previousCompany.month.costs.inventory +
            previousCompany.month.costs.royalty +
            previousCompany.month.costs.localization +
            previousCompany.month.costs.organization)
        : undefined,
      tone: operatingProfit >= 0 ? ('positive' as const) : ('negative' as const),
    },
    {
      label: '当期純利益',
      value: netProfit,
      previous: previousCompany?.month.netProfit,
      tone: netProfit >= 0 ? ('positive' as const) : ('negative' as const),
    },
    {
      label: '現金',
      value: company.cash,
      previous: previousCompany?.cash,
      tone: 'neutral' as const,
    },
    {
      label: '負債',
      value: company.debt,
      previous: previousCompany?.debt,
      tone: company.debt > company.creditLine * 0.7 ? ('negative' as const) : ('neutral' as const),
    },
  ];

  return (
    <div className="finance-screen">
      <section className="finance-kpis" aria-label="財務の要約">
        {kpis.map((kpi) => (
          <div className="paper-card finance-kpi" key={kpi.label}>
            <span>{kpi.label}</span>
            <strong className={`finance-value finance-value--${kpi.tone}`}>{formatAmount(kpi.value)}</strong>
            <small>
              {kpi.previous !== undefined ? `前月 ${formatAmount(kpi.previous)}` : '前月データなし'}
            </small>
          </div>
        ))}
      </section>

      <section className="paper-card finance-bank-strip" aria-label="銀行借入・返済">
        <div className="finance-bank-strip__lead">
          <div className="eyebrow">BANK CREDIT</div>
          <strong>銀行借入・返済</strong>
          <small>
            月利 {formatPercent(BANK_INTEREST_RATE_MONTHLY, 1)} / 実行は翌月
            {!bank.canBorrow ? ' / 企業価値が負のため借入不可' : ''}
          </small>
        </div>
        <div className="finance-bank-strip__metrics">
          <div>
            <span>借入枠</span>
            <strong>{formatOku(company.creditLine, 1)}</strong>
          </div>
          <div>
            <span>借入余力</span>
            <strong>{formatOku(bank.availableCredit, 1)}</strong>
          </div>
          <div>
            <span>返済可能額</span>
            <strong>{formatOku(bank.maxRepayment, 1)}</strong>
          </div>
          <div>
            <span>月次利息</span>
            <strong>{formatOku(bank.monthlyInterest, 1)}</strong>
          </div>
        </div>
        <button type="button" className="text-button" onClick={onOpenBank}>
          銀行取引を開く
          <ChevronRightIcon />
        </button>
      </section>

      <div className="finance-layout">
        <div className="finance-layout__main">
          <section className="paper-card finance-card" aria-labelledby="finance-pl-title">
            <div className="paper-card__head">
              <div>
                <div className="eyebrow">MONTHLY PROFIT &amp; LOSS / {dateLabel(snapshot.index)}</div>
                <h2 id="finance-pl-title">月次損益計算書</h2>
              </div>
              <span className="paper-card__note">単位: 億円</span>
            </div>
            <CompanyIncomeStatement company={company} snapshot={snapshot} />
            <p className="finance-note">
              ソフト売上はプラットフォームへのライセンス料を差し引く前の総額。ロイヤルティ支払は販売費に、受取はロイヤルティ収入に計上する。
              開発費は各開発ラインの固定費として販売管理費に含まれる。ソフト開発中は通常の1.2倍、ハード開発中は2倍になる。
            </p>
          </section>

          <section className="paper-card finance-card" aria-labelledby="finance-cost-title">
            <div className="paper-card__head">
              <div>
                <div className="eyebrow">COST STRUCTURE</div>
                <h2 id="finance-cost-title">費用の内訳</h2>
              </div>
              <span className="paper-card__note">当月発生</span>
            </div>
            <CostBreakdown costs={costItems} total={totalCosts} />
          </section>
        </div>

        <aside className="finance-layout__side">
          <section className="paper-card finance-card" aria-labelledby="finance-royalty-title">
            <div className="paper-card__head">
              <div>
                <div className="eyebrow">ROYALTIES</div>
                <h2 id="finance-royalty-title">ロイヤルティ</h2>
              </div>
            </div>
            <div className="royalty-summary">
              <div>
                <span>支払</span>
                <strong>{formatAmount(costs.royalty)}</strong>
                <small>他社ハード向けソフトの売上から控除</small>
              </div>
              <div>
                <span>受取</span>
                <strong>{formatAmount(revenue.royalty)}</strong>
                <small>自社ハードのサードパーティ売上から</small>
              </div>
            </div>
            <div className="royalty-block">
              <div className="royalty-block__title">支払ロイヤルティ（主なタイトル）</div>
              {royaltyPaid.length === 0 ? (
                <p className="finance-empty">他社ハード向けのロイヤルティ支払は今月ない。</p>
              ) : (
                <ul className="royalty-list">
                  {royaltyPaid.map((game) => {
                    const platform = snapshot.consoles.find((console) => console.id === game.platformId);
                    const rate = platform?.royaltyRate ?? 0;
                    return (
                      <li key={game.id}>
                        <span>
                          「{game.title}」
                          <small>
                            {platformName(snapshot, game.platformId)} / 料率 {formatPercent(rate, 0)}
                          </small>
                        </span>
                        <strong>{formatAmount(game.month.royalty)}</strong>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            <div className="royalty-block">
              <div className="royalty-block__title">受取ロイヤルティ（主なタイトル）</div>
              {royaltyEarned.length === 0 ? (
                <p className="finance-empty">自社ハードのロイヤルティ収入は今月ない。</p>
              ) : (
                <ul className="royalty-list">
                  {royaltyEarned.map((game) => (
                    <li key={game.id}>
                      <span>
                        「{game.title}」
                        <small>
                          {snapshot.companies.find((company) => company.id === game.ownerId)?.shortName ?? '他社'}
                          {' '}/ {platformName(snapshot, game.platformId)}
                        </small>
                      </span>
                      <strong>{formatAmount(game.month.royalty)}</strong>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <section className="paper-card finance-card" aria-labelledby="finance-market-title">
            <div className="paper-card__head">
              <div>
                <div className="eyebrow">SALES BY MARKET</div>
                <h2 id="finance-market-title">市場別売上</h2>
              </div>
              <span className="paper-card__note">HARDWARE / SOFTWARE</span>
            </div>
            <table className="pl-table finance-market-table">
              <thead>
                <tr>
                  <th scope="col">市場</th>
                  <th scope="col" className="pl-table__num">売上</th>
                  <th scope="col" className="pl-table__num">構成比</th>
                </tr>
              </thead>
              <tbody>
                {MARKET_IDS.map((market) => {
                  const marketRevenue = company.month.marketRevenue[market];
                  const marketShare = totalRevenue > 0 ? marketRevenue / totalRevenue : 0;
                  return (
                    <tr key={market} className="pl-row">
                      <th scope="row">{MARKETS[market].name}</th>
                      <td className="pl-table__num">{formatAmount(marketRevenue)}</td>
                      <td className="pl-table__num">{formatPercent(marketShare, 1)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="finance-note">
              売上は販路費用・関税・ロイヤルティ控除前の卸売ベース。海外市場の採算は「海外・生産」タブと合わせて確認する。
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
