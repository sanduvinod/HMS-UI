export type DxDept = 'Pharmacy';
export type DxPeriod = 'all' | 'today' | 'week' | 'month' | 'year' | 'custom';

export interface DxIndent {
  id: string; indentNumber: string; admissionId: string; patientName: string; bedNumber: string; nurseName: string;
  department: string; item: string; quantity: number; priority: string; reference: string; note: string | null; status: string; history: string[];
}

export interface DxFilter {
  search: string; status: string; priority: string; period: DxPeriod; from: string; to: string;
  page: number; pageSize: number; sortField: string; sortOrder: number;
}

export const initialDxFilter: DxFilter = { search: '', status: '', priority: '', period: 'all', from: '', to: '', page: 1, pageSize: 10, sortField: 'date', sortOrder: -1 };

export interface DxPage<T> {
  items: T[]; totalCount: number; totalAll: number; periodCount: number; statusCounts: Record<string, number>; urgentOpen: number; page: number; pageSize: number;
}

export interface DxSlice<T> {
  items: T[]; total: number; totalAll: number; periodCount: number; statusCounts: Record<string, number>; urgentOpen: number;
  loading: boolean; error: string | null; filters: DxFilter;
}

export interface DxDeptState { indents: DxSlice<DxIndent>; saving: boolean }
export interface DxState { Pharmacy: DxDeptState }

export const emptySlice = <T>(): DxSlice<T> => ({
  items: [], total: 0, totalAll: 0, periodCount: 0, statusCounts: {}, urgentOpen: 0, loading: false, error: null, filters: { ...initialDxFilter },
});

export const initialDxState: DxState = { Pharmacy: { indents: emptySlice<DxIndent>(), saving: false } };
