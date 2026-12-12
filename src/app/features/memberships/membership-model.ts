import { validDate } from '../../core/services/hospital-config';

export interface Benefit { amount: number; membershipId: string; }

export interface Plan {
  apiId?: string;
  id: string;
  name: string;
  months: number;
  discount: number;
  purchaseFee: number;
  renewalFee: number;
  pharmacy: boolean;
  active: boolean;
  services?: string[];
}

export interface Membership {
  apiId?: string;
  planId?: string;
  planName?: string;
  discount?: number;
  pharmacy?: boolean;
  services?: string[];
  id: string;
  patientId: string;
  patientName: string;
  start: string;
  end: string;
  cancelled: boolean;
  fee: number;
  purchaseType: 'Purchase' | 'Renewal';
  renewedFrom: string;
  paymentMode?: string;
  paymentReference?: string;
}

export function membershipStatus(m: Membership, today: string) {
  return m.cancelled ? 'Cancelled' : today < m.start ? 'Scheduled' : today >= m.end ? 'Expired' : 'Active';
}

export function memberBenefit(memberships: Membership[], patientId: string, lines: { category: string; amount: number }[], today: string): Benefit {
  const active = memberships.filter(m => m.patientId === patientId && membershipStatus(m, today) === 'Active');
  let total = 0;
  const ids = new Set<string>();
  for (const line of lines) {
    const category = line.category.toLowerCase();
    const eligible = active.filter(m => {
      const services = m.services?.length ? m.services : (m.pharmacy ? ['OP consultation', 'Pharmacy'] : ['OP consultation', 'Laboratory', 'Radiology']);
      return services.some(service => service.toLowerCase() === category || category.includes(service.toLowerCase()) || service.toLowerCase().includes(category));
    });
    const best = eligible.sort((x, y) => (y.discount ?? 0) - (x.discount ?? 0))[0];
    if (best) { total += Math.round(line.amount * (best.discount ?? 0) / 100); ids.add(best.id); }
  }
  return { amount: total, membershipId: [...ids].join(', ') };
}

export function anniversary(start: string) {
  if (!validDate(start)) throw new Error('Choose a valid start date.');
  const [y, m, d] = start.split('-').map(Number);
  return [y + 1, String(m).padStart(2, '0'), String(Math.min(d, new Date(y + 1, m, 0).getDate())).padStart(2, '0')].join('-');
}

export function periodEnd(start: string, months: number) {
  const [y, m, d] = start.split('-').map(Number), target = new Date(y, m - 1 + months, 1);
  return [target.getFullYear(), String(target.getMonth() + 1).padStart(2, '0'), String(Math.min(d, new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate())).padStart(2, '0')].join('-');
}
