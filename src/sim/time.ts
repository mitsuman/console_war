export const START_YEAR = 1986;
export const START_MONTH = 1;
export const END_YEAR = 2010;
export const END_MONTH = 12;
export const SIMULATION_MONTHS =
  (END_YEAR - START_YEAR) * 12 + (END_MONTH - START_MONTH) + 1;
export const SIMULATION_YEARS = END_YEAR - START_YEAR + 1;
export const ERA_LABEL = `${START_YEAR}—${END_YEAR}`;
export const ERA_YEARS_LABEL = `${SIMULATION_YEARS}年間`;
export const START_LABEL = `${START_YEAR}年${START_MONTH}月`;
export const END_LABEL = `${END_YEAR}年${END_MONTH}月`;

export function yearOf(index: number): number {
  return START_YEAR + Math.floor((START_MONTH - 1 + index) / 12);
}

export function monthOf(index: number): number {
  return ((((START_MONTH - 1 + index) % 12) + 12) % 12) + 1;
}

export function monthLabel(month: number): string {
  return `${month}月`;
}

export function dateLabel(index: number): string {
  return `${yearOf(index)}年${monthOf(index)}月`;
}

/** 年単位の配列を、月の進み具合に合わせて線形補間する。 */
export function interpolateYearly(values: readonly number[], index: number): number {
  if (values.length === 0) return 0;
  const progress = index / 12;
  const lower = Math.floor(progress);
  const upper = Math.min(values.length - 1, lower + 1);
  if (lower >= values.length - 1) return values[values.length - 1];
  const fraction = progress - lower;
  return values[lower] + (values[upper] - values[lower]) * fraction;
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function seasonIndex(index: number): number {
  return ((((START_MONTH - 1 + index) % 12) + 12) % 12);
}

export function issueLabel(index: number): string {
  return `${yearOf(index)}年${monthOf(index)}月号`;
}

/** 年末商戦。11月から正月商戦の1月までを、同じ買い替え・贈答シーズンとして扱う。 */
export function isYearEndSeason(index: number): boolean {
  const month = monthOf(index);
  return month === 11 || month === 12 || month === 1;
}
