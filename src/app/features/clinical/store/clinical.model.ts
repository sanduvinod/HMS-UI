import type { ConsultationDto } from '../clinical-api';

export type ClinicalPeriod = 'all' | 'today' | 'week' | 'month' | 'year' | 'custom';

/** A consultation or discharge summary row, as the server sends it. */
export type ClinicalRow = ConsultationDto;

export interface ClinicalFilter {
  search: string; kind: string; status: string; doctorId: string; period: ClinicalPeriod; from: string; to: string;
  page: number; pageSize: number; sortField: string; sortOrder: number;
}

export const initialClinicalFilter: ClinicalFilter = {
  search: '', kind: '', status: '', doctorId: '', period: 'all', from: '', to: '', page: 1, pageSize: 10, sortField: 'date', sortOrder: -1,
};

/** One server page plus the dashboard counts that come with it. */
export interface ClinicalPage {
  items: ClinicalRow[]; totalCount: number; totalAll: number; periodCount: number;
  statusCounts: Record<string, number>; kindCounts: Record<string, number>; page: number; pageSize: number;
}

export interface ClinicalState {
  items: ClinicalRow[]; total: number; totalAll: number; periodCount: number;
  statusCounts: Record<string, number>; kindCounts: Record<string, number>;
  loading: boolean; error: string | null; filters: ClinicalFilter;
}

export const initialClinicalState: ClinicalState = {
  items: [], total: 0, totalAll: 0, periodCount: 0, statusCounts: {}, kindCounts: {}, loading: false, error: null, filters: { ...initialClinicalFilter },
};
