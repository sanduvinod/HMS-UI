import { createReducer, on } from '@ngrx/store';
import { MembershipActions as A } from './membership.actions';
import { MembershipState, initialMemberFilter, initialMembershipState, initialPlanFilter } from './membership.model';

export const membershipFeatureKey = 'membershipDirectory';

export const membershipReducer = createReducer(
  initialMembershipState,
  on(A.loadMembers, (s, { filters }): MembershipState => ({ ...s, members: { ...s.members, loading: true, error: null, filters: { ...s.members.filters, ...(filters ?? {}) } } })),
  on(A.refreshMembers, (s): MembershipState => ({ ...s, members: { ...s.members, loading: true, error: null } })),
  on(A.loadMembersSuccess, (s, { page: p }): MembershipState => ({
    ...s, members: {
      ...s.members, items: p.items, total: p.totalCount, totalAll: p.totalAll, periodCount: p.periodCount, statusCounts: p.statusCounts,
      expiringSoon: p.expiringSoon, revenue: p.revenue, loading: false, error: null, filters: { ...s.members.filters, page: p.page, pageSize: p.pageSize },
    },
  })),
  on(A.loadMembersFailure, (s, { error }): MembershipState => ({ ...s, members: { ...s.members, loading: false, error } })),
  on(A.resetMemberFilters, (s): MembershipState => ({ ...s, members: { ...s.members, filters: { ...initialMemberFilter, pageSize: s.members.filters.pageSize } } })),

  on(A.loadPlans, (s, { filters }): MembershipState => ({ ...s, plans: { ...s.plans, loading: true, error: null, filters: { ...s.plans.filters, ...(filters ?? {}) } } })),
  on(A.refreshPlans, (s): MembershipState => ({ ...s, plans: { ...s.plans, loading: true, error: null } })),
  on(A.loadPlansSuccess, (s, { page: p }): MembershipState => ({
    ...s, plans: {
      ...s.plans, items: p.items, total: p.totalCount, totalAll: p.totalAll, activeCount: p.activeCount, loading: false, error: null,
      filters: { ...s.plans.filters, page: p.page, pageSize: p.pageSize },
    },
  })),
  on(A.loadPlansFailure, (s, { error }): MembershipState => ({ ...s, plans: { ...s.plans, loading: false, error } })),
  on(A.resetPlanFilters, (s): MembershipState => ({ ...s, plans: { ...s.plans, filters: { ...initialPlanFilter, pageSize: s.plans.filters.pageSize } } })),
);
