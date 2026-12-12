export type PdPeriod = 'all' | 'today' | 'week' | 'month' | 'year' | 'custom';

export interface PdTypeTotal { saleType: 'OP' | 'IP' | 'Walk-in'; count: number; revenue: number; }

export interface PdDashboard {
  saleCount: number; revenue: number; discounts: number; itemsSold: number; returnCount: number; averageBill: number;
  byType: PdTypeTotal[]; byPayment: Record<string, number>;
}

export interface PdAdmission { id: string; patientId: string; admissionNumber: string; bedNumber: string; doctorName: string; }

export type PdSaleDto = Record<string, unknown> & { id: string; saleNumber: string; patientName: string; saleType: string; admissionNumber?: string | null; total: number; soldAtUtc: string; returns: unknown[] };

export interface PdSalesFilter { page: number; pageSize: number; search: string; saleType: string; }
export const initialSalesFilter: PdSalesFilter = { page: 1, pageSize: 10, search: '', saleType: '' };

export interface PdState {
  sales: PdSaleDto[]; salesTotal: number; salesLoading: boolean; salesError: string | null; salesFilters: PdSalesFilter;
  period: PdPeriod; from: string; to: string;
  data: PdDashboard | null; loading: boolean; error: string | null;
  admissions: PdAdmission[]; admissionsLoading: boolean;
}

export const initialPdState: PdState = { sales: [], salesTotal: 0, salesLoading: false, salesError: null, salesFilters: initialSalesFilter, period: 'all', from: '', to: '', data: null, loading: false, error: null, admissions: [], admissionsLoading: false };
