import { getDevelopmentLineCosts } from '../sim/engine';
import type { CompanyState, MonthSnapshot } from '../sim/types';
import { formatOku, formatPercent } from '../lib/format';

type PlKind = 'section' | 'total' | 'profit' | 'memo' | 'sub';

interface PlItem {
  label: string;
  amount: number;
  ratio?: number;
  kind?: PlKind;
  note?: string;
}

function ratioOf(value: number, revenue: number): number | undefined {
  return revenue > 0 ? value / revenue : undefined;
}

interface CompanyIncomeStatementProps {
  company: CompanyState;
  snapshot: MonthSnapshot;
  showRatios?: boolean;
}

/** 月次の損益計算書。観戦・経営のどちらでも同じ科目構成で表示する。 */
export function CompanyIncomeStatement({
  company,
  snapshot,
  showRatios = true,
}: CompanyIncomeStatementProps) {
  const revenue = company.month.revenue;
  const costs = company.month.costs;
  const totalRevenue = revenue.total;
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
  const lineMaintenanceCost =
    getDevelopmentLineCosts(company, snapshot).total * (company.sgaModifier ?? 1);

  const rows: PlItem[] = [
    { label: '売上高', amount: totalRevenue, ratio: 1, kind: 'section' },
    { label: 'ソフト売上', amount: revenue.software, kind: 'sub' },
    { label: 'ハード売上', amount: revenue.hardware, kind: 'sub' },
    { label: 'ロイヤルティ収入', amount: revenue.royalty, kind: 'sub' },
    { label: 'プラットフォーム支援金収入', amount: revenue.platformSupport, kind: 'sub' },
    { label: '売上原価', amount: costs.cogs, note: '製造原価（プレス・本体製造）', kind: 'section' },
    { label: '売上総利益', amount: grossProfit, ratio: ratioOf(grossProfit, totalRevenue), kind: 'total' },
    { label: '広告宣伝費', amount: costs.marketing, kind: 'sub' },
    { label: '販売管理費', amount: costs.sga, kind: 'sub' },
    { label: '開発ライン維持費（販管費内）', amount: lineMaintenanceCost, kind: 'memo' },
    { label: 'ハード研究開発費', amount: costs.consoleRnd, kind: 'sub' },
    { label: '生産ライン費用', amount: costs.productionLine, kind: 'sub' },
    { label: 'プラットフォーム契約費', amount: costs.platformDeal, kind: 'sub' },
    { label: '海外販路費用', amount: costs.trade, kind: 'sub' },
    { label: '在庫評価・保管費', amount: costs.inventory, kind: 'sub' },
    { label: 'ロイヤルティ支払', amount: costs.royalty, kind: 'sub' },
    { label: '海外現地化費', amount: costs.localization, kind: 'sub' },
    { label: '組織投資・ライン増減', amount: costs.organization, kind: 'sub' },
    { label: '営業費用合計', amount: operatingExpenses, ratio: ratioOf(operatingExpenses, totalRevenue), kind: 'total' },
    { label: '営業利益', amount: operatingProfit, ratio: ratioOf(operatingProfit, totalRevenue), kind: 'profit' },
    { label: '支払利息', amount: costs.interest, kind: 'sub' },
    {
      label: '当期純利益',
      amount: netProfit,
      ratio: ratioOf(netProfit, totalRevenue),
      kind: 'profit',
    },
  ];

  return (
    <table className={`pl-table${showRatios ? '' : ' pl-table--no-ratio'}`}>
      <thead>
        <tr>
          <th scope="col">科目</th>
          <th scope="col" className="pl-table__num">
            今月
          </th>
          {showRatios ? (
            <th scope="col" className="pl-table__num">
              売上比
            </th>
          ) : null}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <tr key={`${row.label}-${index}`} className={`pl-row ${row.kind ? `pl-row--${row.kind}` : ''}`}>
            <th scope="row">
              {row.label}
              {row.note ? <small>{row.note}</small> : null}
            </th>
            <td className="pl-table__num">{formatOku(row.amount, 1)}</td>
            {showRatios ? (
              <td className="pl-table__num">
                {row.ratio !== undefined
                  ? formatPercent(row.ratio, 1)
                  : row.kind === 'memo'
                    ? '内数'
                    : '—'}
              </td>
            ) : null}
          </tr>
        ))}
        {totalRevenue <= 0 ? (
          <tr className="pl-row pl-row--muted">
            <th scope="row" colSpan={showRatios ? 3 : 2}>
              今月の売上がないため、売上比は表示しない。
            </th>
          </tr>
        ) : null}
      </tbody>
    </table>
  );
}
