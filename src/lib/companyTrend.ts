import type { History } from '../sim/types';
import { monthOf, yearOf } from '../sim/time';

export type CompanyTrendMode = 'annual' | 'monthly';

export interface CompanyTrendPoint {
  key: string;
  /** グラフ下の軸ラベル用。年次は「1986」、月次は「1986/01」。 */
  label: string;
  revenue: number;
  profit: number;
}

export interface CompanyTrendSeries {
  points: CompanyTrendPoint[];
  /** 選択月までに倒産し、その月で系列が終わっているか。 */
  bankrupt: boolean;
}

interface RawMonth {
  index: number;
  revenue: number;
  profit: number;
}

function monthKey(index: number): string {
  return `${yearOf(index)}/${String(monthOf(index)).padStart(2, '0')}`;
}

/**
 * 選択した会社の売上・純損益を、創業月から選択月（または倒産月）まで集計する。
 * 年次表示は同じ年の月次値を合算し、月次表示は1か月ごとの値を使う。
 */
export function buildCompanyTrendSeries(
  history: History,
  companyId: string,
  upToIndex: number,
  mode: CompanyTrendMode,
): CompanyTrendSeries {
  const limit = Math.max(0, Math.min(upToIndex, history.snapshots.length - 1));
  const months: RawMonth[] = [];
  let bankrupt = false;

  for (const snapshot of history.snapshots) {
    if (snapshot.index > limit) break;
    const company = snapshot.companies.find((candidate) => candidate.id === companyId);
    if (!company) continue;
    months.push({
      index: snapshot.index,
      revenue: company.month.revenue.total,
      profit: company.month.netProfit,
    });
    if (company.status === 'bankrupt') {
      bankrupt = true;
      break;
    }
  }

  if (months.length === 0) return { points: [], bankrupt: false };

  if (mode === 'monthly') {
    return {
      bankrupt,
      points: months.map((month) => ({
        key: String(month.index),
        label: monthKey(month.index),
        revenue: month.revenue,
        profit: month.profit,
      })),
    };
  }

  const byYear = new Map<number, { revenue: number; profit: number }>();
  for (const month of months) {
    const year = yearOf(month.index);
    const bucket = byYear.get(year) ?? { revenue: 0, profit: 0 };
    bucket.revenue += month.revenue;
    bucket.profit += month.profit;
    byYear.set(year, bucket);
  }

  return {
    bankrupt,
    points: [...byYear.entries()]
      .sort(([a], [b]) => a - b)
      .map(([year, values]) => ({
        key: String(year),
        label: String(year),
        revenue: values.revenue,
        profit: values.profit,
      })),
  };
}
