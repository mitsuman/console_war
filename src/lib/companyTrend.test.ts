import { describe, expect, it } from 'vitest';
import { runSimulation } from '../sim/engine';
import { monthOf, yearOf } from '../sim/time';
import { buildCompanyTrendSeries } from './companyTrend';

describe('company trend series', () => {
  it('aggregates monthly results by year and keeps the selected month as the last point', () => {
    const history = runSimulation(37);
    const companyId = 'globe';
    const upToIndex = 36;
    const monthly = buildCompanyTrendSeries(history, companyId, upToIndex, 'monthly');
    expect(monthly.points).toHaveLength(upToIndex + 1);
    expect(monthly.bankrupt).toBe(false);

    const lastCompany = history.snapshots[upToIndex].companies.find((company) => company.id === companyId)!;
    expect(monthly.points[monthly.points.length - 1]).toMatchObject({
      revenue: lastCompany.month.revenue.total,
      profit: lastCompany.month.netProfit,
    });

    const annual = buildCompanyTrendSeries(history, companyId, upToIndex, 'annual');
    const expected = new Map<number, { revenue: number; profit: number }>();
    for (const snapshot of history.snapshots.slice(0, upToIndex + 1)) {
      const company = snapshot.companies.find((candidate) => candidate.id === companyId);
      if (!company) continue;
      const year = yearOf(snapshot.index);
      const values = expected.get(year) ?? { revenue: 0, profit: 0 };
      values.revenue += company.month.revenue.total;
      values.profit += company.month.netProfit;
      expected.set(year, values);
    }
    expect(annual.points).toHaveLength(expected.size);
    for (const point of annual.points) {
      const values = expected.get(Number(point.key))!;
      expect(point.revenue).toBeCloseTo(values.revenue, 6);
      expect(point.profit).toBeCloseTo(values.profit, 6);
    }
  });

  it('stops a bankrupt company at its bankruptcy month', () => {
    const history = runSimulation(37);
    const final = history.snapshots[history.snapshots.length - 1];
    const bankrupt = final.companies.find((company) => company.status === 'bankrupt')!;
    expect(bankrupt.bankruptIndex).toBeDefined();
    const series = buildCompanyTrendSeries(history, bankrupt.id, final.index, 'monthly');
    expect(series.bankrupt).toBe(true);
    const last = series.points[series.points.length - 1];
    const bankruptIndex = bankrupt.bankruptIndex!;
    expect(last.label).toBe(`${yearOf(bankruptIndex)}/${String(monthOf(bankruptIndex)).padStart(2, '0')}`);
  });
});
