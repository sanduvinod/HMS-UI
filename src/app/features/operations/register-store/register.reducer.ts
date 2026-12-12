import { createReducer, on } from '@ngrx/store';
import { RegisterActions as A } from './register.actions';
import { RegState, initialRegFilter, initialRegState } from './register.model';

export const registerFeatureKey = 'registerDirectory';

export const registerReducer = createReducer(
  initialRegState,
  on(A.loadRecords, (s, { module, filters }): RegState => ({ ...s, [module]: { ...s[module], loading: true, error: null, filters: { ...s[module].filters, ...(filters ?? {}) } } })),
  on(A.refreshRecords, (s, { module }): RegState => ({ ...s, [module]: { ...s[module], loading: true, error: null } })),
  on(A.loadRecordsSuccess, (s, { module, page: p }): RegState => ({
    ...s, [module]: {
      ...s[module], items: p.items, total: p.totalCount, totalAll: p.totalAll, periodCount: p.periodCount, statusCounts: p.statusCounts,
      todayCount: p.todayCount, dueSoon: p.dueSoon, loading: false, error: null, filters: { ...s[module].filters, page: p.page, pageSize: p.pageSize },
    },
  })),
  on(A.loadRecordsFailure, (s, { module, error }): RegState => ({ ...s, [module]: { ...s[module], loading: false, error } })),
  on(A.resetFilters, (s, { module }): RegState => ({ ...s, [module]: { ...s[module], filters: { ...initialRegFilter, pageSize: s[module].filters.pageSize } } })),
);
