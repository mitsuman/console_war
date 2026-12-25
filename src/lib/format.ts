import { dateLabel, monthOf } from '../sim/time';

export function formatUnits(units: number, suffix: string): string {
  const value = Math.max(0, units);
  if (value >= 100_000_000) {
    return `${trimZeros((value / 100_000_000).toFixed(2))}億${suffix}`;
  }
  if (value >= 1_000_000) {
    return `${Math.round(value / 10_000).toLocaleString('ja-JP')}万${suffix}`;
  }
  if (value >= 10_000) {
    return `${(value / 10_000).toFixed(1)}万${suffix}`;
  }
  return `${Math.round(value).toLocaleString('ja-JP')}${suffix}`;
}

export function formatOku(value: number, digits = 1): string {
  const rounded = Math.abs(value) >= 100 ? Math.round(value) : Number(value.toFixed(digits));
  return `${rounded.toLocaleString('ja-JP', {
    minimumFractionDigits: Math.abs(value) >= 100 ? 0 : digits,
    maximumFractionDigits: Math.abs(value) >= 100 ? 0 : digits,
  })}億円`;
}

export function formatPrice(yen: number): string {
  return `¥${Math.round(yen).toLocaleString('ja-JP')}`;
}

export function formatPercent(value: number, digits = 0): string {
  return `${(value * 100).toFixed(digits)}%`;
}

export function formatSignedPercent(value: number, digits = 1): string {
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(digits)}%`;
}

export function formatNumber(value: number, digits = 0): string {
  return value.toLocaleString('ja-JP', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatDate(index: number): string {
  return dateLabel(index);
}

export function formatShortDate(index: number): string {
  return `${dateLabel(index).replace('年', '.').replace('月', '')}`;
}

export function formatMonth(index: number): string {
  return `${monthOf(index)}月`;
}

export function formatGenreLabel(genre: string, labels: Record<string, string>): string {
  return labels[genre] ?? genre;
}

export function trimZeros(value: string): string {
  return value.replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1');
}
