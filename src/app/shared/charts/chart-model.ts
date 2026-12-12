export interface ChartSeries { name: string; color: string; values: number[]; }
export interface ChartSlice { label: string; value: number; color: string; }
export interface ChartRow { label: string; value: number; hint?: string; }

export function niceMax(max: number): number {
  if (!(max > 0)) return 1;
  const pow = Math.pow(10, Math.floor(Math.log10(max)));
  const n = max / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
}

const trim = (n: number, digits: number) => n.toFixed(digits).replace(/\.0$/, '');

export function compactMoney(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e7) return '₹' + trim(v / 1e7, a >= 1e8 ? 0 : 1) + 'Cr';
  if (a >= 1e5) return '₹' + trim(v / 1e5, a >= 1e6 ? 0 : 1) + 'L';
  if (a >= 1e3) return '₹' + trim(v / 1e3, a >= 1e4 ? 0 : 1) + 'K';
  return '₹' + Math.round(v);
}

export function fullMoney(v: number): string {
  return '₹' + v.toLocaleString('en-IN', { maximumFractionDigits: 0 });
}

export const CHART_SLICE_COLORS = ['var(--chart-2)', 'var(--chart-3)', 'var(--chart-5)', 'var(--chart-4)', 'var(--chart-6)', 'var(--chart-1)'];
