export interface IpChargeRow {
  id: string; category: string; description: string; unitPrice: number; quantity: number; total: number;
  date: string; doctorId: string | null; doctorName: string | null;
  isAuto?: boolean;
}

export interface IpDxOrder { orderNumber: string; department: string; testName: string; status: string }
export interface IpBedStay { bedNumber: string; wardName: string | null; roomLabel: string | null; dailyRate: number; fromUtc: string; toUtc: string | null; days: number }
export interface IpPaymentRow { id: string; receiptNumber: string; date: string; amount: number; mode: string; reference: string }

export type IpPayStatus = 'Unpaid' | 'Part paid' | 'Settled' | 'Refund pending';
export type IpStay = 'Admitted' | 'Discharged';

export interface IpBillRow {
  apiId: string; number: string; patientApiId: string; patientName: string; patientUhid: string;
  doctorId: string; doctor: string; bed: string; admittedAt: string; dischargedAt: string | null; stay: IpStay; reason: string;
  gross: number; discount: number; total: number; paid: number; due: number; refund: number; status: IpPayStatus;
  charges: IpChargeRow[]; payments: IpPaymentRow[]; history: string[];
  stayDays: number; bedStays: IpBedStay[]; diagnosticOrders: IpDxOrder[];
  /** True once the bulk Invoice action generated this discharged stay's invoice. */
  reportIssued?: boolean;
  /** Buttons the API offers for this row. */
  allowedActions: string[];
}

export interface IpBillDto {
  id: string; admissionNumber: string; patientId: string; patientName: string; patientUhid: string; doctorId: string; doctorName: string;
  doctorSpecialization: string; bedNumber: string; admissionDate: string; dischargeDate: string | null; admissionReason: string; status: string;
  reportIssued?: boolean;
  allowedActions?: string[];
  grossTotal: number; discountAmount: number; netTotal: number; advancePaid: number; balanceDue: number; history: string[]; stayDays?: number; bedStays?: IpBedStay[]; diagnosticOrders?: IpDxOrder[];
  charges: { id: string; category: string; description: string; unitPrice: number; quantity: number; totalPrice: number; chargeDate: string; doctorId: string | null; doctorName: string | null; isAuto?: boolean }[];
  payments: { id: string; amount: number; paymentMode: string; transactionReference: string | null; paymentDate: string; receiptNumber: string }[];
}

export function ipBillFromDto(a: IpBillDto): IpBillRow {
  const due = a.balanceDue, paid = a.advancePaid;
  return {
    apiId: a.id, number: a.admissionNumber, patientApiId: a.patientId, patientName: a.patientName, patientUhid: a.patientUhid,
    doctorId: a.doctorId, doctor: a.doctorName + (a.doctorSpecialization ? ' · ' + a.doctorSpecialization : ''), bed: a.bedNumber,
    admittedAt: a.admissionDate, dischargedAt: a.dischargeDate, stay: a.status === 'Discharged' ? 'Discharged' : 'Admitted', reason: a.admissionReason,
    gross: a.grossTotal, discount: a.discountAmount, total: a.netTotal, paid, due: Math.max(due, 0), refund: Math.max(-due, 0),
    status: due < 0 ? 'Refund pending' : due === 0 ? 'Settled' : paid <= 0 ? 'Unpaid' : 'Part paid',
    charges: (a.charges ?? []).map(c => ({
      id: c.id, category: c.category, description: c.description, unitPrice: c.unitPrice, quantity: c.quantity, total: c.totalPrice,
      date: c.chargeDate, doctorId: c.doctorId ?? null, doctorName: c.doctorName ?? null, isAuto: !!c.isAuto,
    })),
    payments: (a.payments ?? []).map(p => ({ id: p.id, receiptNumber: p.receiptNumber, date: p.paymentDate, amount: p.amount, mode: p.paymentMode, reference: p.transactionReference || '' })),
    history: a.history ?? [], reportIssued: !!a.reportIssued, allowedActions: a.allowedActions ?? [],
    stayDays: a.stayDays ?? 0, bedStays: a.bedStays ?? [], diagnosticOrders: a.diagnosticOrders ?? [],
  };
}

export interface AddIpCharge { category: string; description: string; unitPrice: number; quantity: number; chargeDate: string; doctorId: string | null }
export interface AddIpPayment { amount: number; paymentMode: string; transactionReference: string | null; paymentDate: string }

export type IpPeriod = 'all' | 'today' | 'week' | 'month' | 'year' | 'custom';

export interface IpListFilter {
  search: string; status: string; stay: string; period: IpPeriod; from: string; to: string;
  page: number; pageSize: number; sortField: string; sortOrder: number;
}

export interface IpListResponse {
  items: IpBillRow[]; totalCount: number; totalAll: number; periodCount: number;
  periodBilled: number; periodCollected: number; periodDue: number; statusCounts: Record<string, number>; page: number; pageSize: number;
}

export interface DoctorIpCharge {
  chargeId: string; admissionId: string; admissionNumber: string; patientName: string; description: string; category: string;
  unitPrice: number; quantity: number; totalPrice: number; chargeDate: string; stayStatus: string;
}
export interface DoctorIpChargePage { items: DoctorIpCharge[]; totalCount: number; totalAmount: number; page: number; pageSize: number }

export interface IpBillState {
  items: IpBillRow[]; totalRecords: number; totalAll: number; periodCount: number;
  periodBilled: number; periodCollected: number; periodDue: number; statusCounts: Record<string, number>;
  loading: boolean; error: string | null; filters: IpListFilter;
  current: IpBillRow | null; currentLoading: boolean; currentError: string | null;
  saving: boolean; saveSuccess: boolean;
}

export const initialIpFilters: IpListFilter = {
  search: '', status: '', stay: '', period: 'all', from: '', to: '', page: 1, pageSize: 10, sortField: 'date', sortOrder: -1,
};

export const initialIpState: IpBillState = {
  items: [], totalRecords: 0, totalAll: 0, periodCount: 0, periodBilled: 0, periodCollected: 0, periodDue: 0, statusCounts: {},
  loading: false, error: null, filters: initialIpFilters, current: null, currentLoading: false, currentError: null, saving: false, saveSuccess: false,
};
