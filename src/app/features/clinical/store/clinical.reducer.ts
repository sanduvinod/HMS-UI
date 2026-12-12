import { createReducer, on } from '@ngrx/store';
import { ClinicalActions } from './clinical.actions';
import { ClinicalState, initialClinicalFilter, initialClinicalState } from './clinical.model';

export const clinicalFeatureKey = 'clinicalDirectory';

export const clinicalReducer = createReducer(
  initialClinicalState,
  on(ClinicalActions.loadRecords, (s, { filters }): ClinicalState => ({ ...s, loading: true, error: null, filters: { ...s.filters, ...(filters ?? {}) } })),
  on(ClinicalActions.refreshRecords, (s): ClinicalState => ({ ...s, loading: true, error: null })),
  on(ClinicalActions.loadRecordsSuccess, (s, { page: p }): ClinicalState => ({
    ...s, items: p.items, total: p.totalCount, totalAll: p.totalAll, periodCount: p.periodCount, statusCounts: p.statusCounts, kindCounts: p.kindCounts,
    loading: false, error: null, filters: { ...s.filters, page: p.page, pageSize: p.pageSize },
  })),
  on(ClinicalActions.loadRecordsFailure, (s, { error }): ClinicalState => ({ ...s, loading: false, error })),
  // Clearing the filters keeps the page size the user picked.
  on(ClinicalActions.resetFilters, (s): ClinicalState => ({ ...s, filters: { ...initialClinicalFilter, pageSize: s.filters.pageSize } })),
);
