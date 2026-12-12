import type { MembershipPlanDto, PatientMembershipDto } from '../memberships-api';

export type MembershipPeriod = 'all' | 'today' | 'week' | 'month' | 'year' | 'custom';
export type MemberRow = PatientMembershipDto;
export type PlanRow = MembershipPlanDto;

export interface MemberFilter {
  search: string; status: string; planId: string; period: MembershipPeriod; from: string; to: string;
  page: number; pageSize: number; sortField: string; sortOrder: number;
}
export interface PlanFilter { search: string; status: string; page: number; pageSize: number; sortField: string; sortOrder: number }

export const initialMemberFilter: MemberFilter = {
  search: '', status: '', planId: '', period: 'all', from: '', to: '', page: 1, pageSize: 10, sortField: 'sold', sortOrder: -1,
};
export const initialPlanFilter: PlanFilter = { search: '', status: '', page: 1, pageSize: 10, sortField: 'created', sortOrder: -1 };

export interface MemberPage {
  items: MemberRow[]; totalCount: number; totalAll: number; periodCount: number; statusCounts: Record<string, number>;
  expiringSoon: number; revenue: number; page: number; pageSize: number;
}
export interface PlanPage { items: PlanRow[]; totalCount: number; totalAll: number; activeCount: number; page: number; pageSize: number }

export interface MemberSlice {
  items: MemberRow[]; total: number; totalAll: number; periodCount: number; statusCounts: Record<string, number>;
  expiringSoon: number; revenue: number; loading: boolean; error: string | null; filters: MemberFilter;
}
export interface PlanSlice {
  items: PlanRow[]; total: number; totalAll: number; activeCount: number; loading: boolean; error: string | null; filters: PlanFilter;
}
export interface MembershipState { members: MemberSlice; plans: PlanSlice }

export const initialMembershipState: MembershipState = {
  members: { items: [], total: 0, totalAll: 0, periodCount: 0, statusCounts: {}, expiringSoon: 0, revenue: 0, loading: false, error: null, filters: { ...initialMemberFilter } },
  plans: { items: [], total: 0, totalAll: 0, activeCount: 0, loading: false, error: null, filters: { ...initialPlanFilter } },
};
