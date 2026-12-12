export type RegModule = 'MRD' | 'Insurance / TPA' | 'Operation theatre' | 'Equipment';
export type RegPeriod = 'all' | 'today' | 'week' | 'month' | 'year' | 'custom';

export interface RegRow {
  id: string; recordNumber: string; module: string; fields: Record<string, string>; status: string; createdAtUtc: string; history: string[];
  title: string; subtitle: string; info: string; dueDate: string | null;
}

export interface RegFilter {
  search: string; status: string; period: RegPeriod; from: string; to: string;
  page: number; pageSize: number; sortField: string; sortOrder: number;
}

export const initialRegFilter: RegFilter = { search: '', status: '', period: 'all', from: '', to: '', page: 1, pageSize: 10, sortField: 'created', sortOrder: -1 };

export interface RegPage {
  items: RegRow[]; totalCount: number; totalAll: number; periodCount: number; statusCounts: Record<string, number>;
  todayCount: number; dueSoon: number; page: number; pageSize: number;
}

export interface RegSlice {
  items: RegRow[]; total: number; totalAll: number; periodCount: number; statusCounts: Record<string, number>;
  todayCount: number; dueSoon: number; loading: boolean; error: string | null; filters: RegFilter;
}

export type RegState = Record<RegModule, RegSlice>;

export const emptyRegSlice = (): RegSlice => ({
  items: [], total: 0, totalAll: 0, periodCount: 0, statusCounts: {}, todayCount: 0, dueSoon: 0, loading: false, error: null, filters: { ...initialRegFilter },
});

export const initialRegState: RegState = {
  'MRD': emptyRegSlice(), 'Insurance / TPA': emptyRegSlice(), 'Operation theatre': emptyRegSlice(), 'Equipment': emptyRegSlice(),
};
