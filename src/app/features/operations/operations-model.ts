export function day() {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}
export function dateValid(s: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
}
export function amount(value: number) {
  if (!Number.isFinite(value) || value < 0 || Math.abs(value * 100 - Math.round(value * 100)) > 0.000001) {
    throw Error('Enter a non-negative amount with up to two decimals.');
  }
  return Math.round(value * 100);
}
export function range(period: string, from: string, to: string) {
  const now = day();
  let start = now, end = now;
  const d = new Date(now + 'T12:00:00');
  if (period === 'Custom') {
    start = from;
    end = to;
  } else if (period === 'Week') {
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    start = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  } else if (period === 'Month') {
    start = now.slice(0, 7) + '-01';
  } else if (period === 'Year') {
    start = now.slice(0, 4) + '-01-01';
  }
  if (!dateValid(start) || !dateValid(end) || start > end) {
    throw Error('Choose a valid date range, with From on or before To.');
  }
  return { start, end };
}
export interface Payment {
  apiId?: string;
  date: string;
  amount: number;
  mode: string;
  reference: string;
}
export interface WorkTask {
  apiId?: string;
  id: string;
  title: string;
  employeeId: string;
  employeeName: string;
  floor: string;
  due: string;
  priority: string;
  status: string;
  note: string;
  created: string;
  history: string[];
}
export interface RegisterRecord {
  apiId?: string;
  id: string;
  module: string;
  created: string;
  fields: Record<string, string>;
  status: string;
  history: string[];
}
export interface Earning {
  apiId?: string;
  id: string;
  source: string;
  doctorId: string;
  doctorName: string;
  date: string;
  total: number;
  breakdown: string;
  payments: Payment[];
}
export function paid(r: {
  payments: Payment[];
}) {
  return r.payments.reduce((s, p) => s + p.amount, 0);
}
export function recordPayment(r: {
  total: number;
  payments: Payment[];
}, value: number, date: string, mode: string, reference: string) {
  const p = amount(value);
  if (p <= 0 || p > r.total - paid(r)) {
    throw Error('Payment must be positive and no more than the balance.');
  }
  if (!dateValid(date) || date > day()) {
    throw Error('Choose a valid payment date, today or earlier.');
  }
  if (!['Cash', 'UPI', 'Card', 'Bank transfer'].includes(mode)) {
    throw Error('Choose a payment mode.');
  }
  if (mode !== 'Cash' && !reference.trim()) {
    throw Error('Enter the transaction reference.');
  }
  r.payments.push({ date, amount: p, mode, reference: reference.trim() });
}
export function shareTotal(lines: {
  category: string;
  amount: number;
}[], rates: {
  op: number;
  ip: number;
  diagnostic: number;
  pharmacy: number;
}) {
  if (Object.values(rates).some(r => !Number.isFinite(r) || r < 0 || r > 100)) {
    throw Error('Set valid doctor share percentages first.');
  }
  return lines.reduce((s, l) => s + Math.round(l.amount * (l.category === 'IP' ? rates.ip : l.category === 'Pharmacy' ? rates.pharmacy : ['Laboratory', 'Radiology'].includes(l.category) ? rates.diagnostic : rates.op) / 100), 0);
}
