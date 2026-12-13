export interface OpReceiptRow { id: string; receiptNumber: string; date: string; amount: number; mode: string; reference: string }
export interface OpLineRow { category: string; name: string; price: number; quantity: number; total: number }

export type OpStatus = 'Paid' | 'Part paid' | 'Unpaid';

export interface OpInvoiceRow {
  apiId: string;
  number: string;
  date: string;
  patientApiId: string;
  patientName: string;
  doctor: string;
  subtotal: number;
  discount: number;
  total: number;
  paid: number;
  due: number;
  status: OpStatus;
  mode: string;
  reference: string;
  reason: string;
  authorityId: string | null;
  authorityName: string | null;
  discountPercent: number | null;
  /** Collected at booking beyond this bill: held for the patient. */
  advanceHeld: number;
  /** True once the bulk Invoice action generated this invoice. */
  reportIssued?: boolean;
  /** Buttons the API offers for this row. */
  allowedActions: string[];
  lines: OpLineRow[];
  receipts: OpReceiptRow[];
}

export interface OpInvoiceDto {
  id: string; invoiceNumber: string; patientId: string; patientName: string; doctorName: string; invoiceDate: string;
  grossSubtotal: number; discountAmount: number; netTotal: number; totalPaid: number; balanceDue: number; paymentStatus: string;
  paymentMode: string; paymentReference: string | null; discountReason: string | null;
  discountAuthorityId?: string | null; discountAuthorityName?: string | null; discountPercent?: number | null; advanceHeld?: number; reportIssued?: boolean; allowedActions?: string[];
  payments: { id: string; receiptNumber: string; paymentDate: string; amount: number; paymentMode: string; paymentReference: string | null }[];
  lines: { category: string; itemName: string; price: number; quantity: number; lineTotal: number }[];
}

export function opInvoiceFromDto(i: OpInvoiceDto): OpInvoiceRow {
  const due = i.balanceDue, paid = i.totalPaid;
  return {
    apiId: i.id, number: i.invoiceNumber, date: i.invoiceDate, patientApiId: i.patientId, patientName: i.patientName, doctor: i.doctorName,
    subtotal: i.grossSubtotal, discount: i.discountAmount, total: i.netTotal, paid, due,
    status: due <= 0 ? 'Paid' : paid <= 0 ? 'Unpaid' : 'Part paid',
    mode: i.paymentMode, reference: i.paymentReference || '', reason: i.discountReason || '',
    authorityId: i.discountAuthorityId ?? null, authorityName: i.discountAuthorityName ?? null, discountPercent: i.discountPercent ?? null, advanceHeld: i.advanceHeld ?? 0, reportIssued: !!i.reportIssued, allowedActions: i.allowedActions ?? [],
    lines: (i.lines ?? []).map(l => ({ category: l.category, name: l.itemName, price: l.price, quantity: l.quantity, total: l.lineTotal })),
    receipts: (i.payments ?? []).map(p => ({ id: p.id, receiptNumber: p.receiptNumber, date: p.paymentDate, amount: p.amount, mode: p.paymentMode, reference: p.paymentReference || '' })),
  };
}

export interface CreateOpInvoice {
  appointmentId?: string | null;
  applyAdvance?: boolean;
  patientId: string; patientName: string; doctorName: string; discountAmount: number; discountReason: string | null;
  discountAuthorityId?: string | null; discountPercent?: number | null;
  invoiceDate?: string | null;
  totalPaid: number; paymentMode: string; paymentReference: string | null;
  lines: { serviceId?: string | null; consultationDoctorId?: string | null; quantity: number }[];
}

export interface AddOpLine { serviceId?: string | null; consultationDoctorId?: string | null; quantity: number }

export interface CollectPayment { amount: number; paymentMode: string; paymentReference: string | null; paymentDate: string }

export type OpPeriod = 'all' | 'today' | 'week' | 'month' | 'year' | 'custom';

export interface OpListFilter {
  search: string; status: string; period: OpPeriod; from: string; to: string;
  page: number; pageSize: number; sortField: string; sortOrder: number;
}

export interface OpListResponse {
  items: OpInvoiceRow[]; totalCount: number; totalAll: number; periodCount: number;
  periodBilled: number; periodCollected: number; periodDue: number; statusCounts: Record<string, number>; page: number; pageSize: number;
}

export interface OpHistoryEntry { atUtc: string; by: string; action: string; changes: { field: string; from: string; to: string }[] }
export interface OpHistory { registeredAtUtc: string; registeredBy: string; entries: OpHistoryEntry[] }

export interface OpInvoiceState {
  items: OpInvoiceRow[]; totalRecords: number; totalAll: number; periodCount: number;
  periodBilled: number; periodCollected: number; periodDue: number; statusCounts: Record<string, number>;
  loading: boolean; error: string | null; filters: OpListFilter;
  current: OpInvoiceRow | null; currentLoading: boolean; currentError: string | null;
  history: OpHistory | null; historyLoading: boolean; historyError: string | null;
  saving: boolean; saveSuccess: boolean; saveError: string | null;
  createdId: string | null;
}

export const initialOpFilters: OpListFilter = {
  search: '', status: '', period: 'all', from: '', to: '', page: 1, pageSize: 10, sortField: 'date', sortOrder: -1,
};

export const initialOpState: OpInvoiceState = {
  items: [], totalRecords: 0, totalAll: 0, periodCount: 0, periodBilled: 0, periodCollected: 0, periodDue: 0, statusCounts: {},
  loading: false, error: null, filters: initialOpFilters, current: null, currentLoading: false, currentError: null,
  history: null, historyLoading: false, historyError: null, saving: false, saveSuccess: false, saveError: null, createdId: null,
};
