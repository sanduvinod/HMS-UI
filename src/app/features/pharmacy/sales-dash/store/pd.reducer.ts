import { createReducer, on } from '@ngrx/store';
import { PdActions as A } from './pd.actions';
import { PdState, initialPdState, initialSalesFilter } from './pd.model';

export const pdFeatureKey = 'pharmacyDashboard';

export const pdReducer = createReducer(
  initialPdState,
  on(A.load, (s, a): PdState => ({ ...s, loading: true, error: null, period: a.period ?? s.period, from: a.from ?? s.from, to: a.to ?? s.to })),
  on(A.refresh, (s): PdState => ({ ...s, loading: true, error: null })),
  on(A.loadSuccess, (s, { data }): PdState => ({ ...s, data, loading: false })),
  on(A.loadFailure, (s, { error }): PdState => ({ ...s, loading: false, error })),
  on(A.loadSales, (s, { filters }): PdState => ({ ...s, salesLoading: true, salesError: null, salesFilters: { ...s.salesFilters, ...(filters ?? {}) } })),
  on(A.refreshSales, (s): PdState => ({ ...s, salesLoading: true, salesError: null })),
  on(A.loadSalesSuccess, (s, a): PdState => ({ ...s, sales: a.items, salesTotal: a.total, salesLoading: false, salesFilters: { ...s.salesFilters, page: a.page, pageSize: a.pageSize } })),
  on(A.loadSalesFailure, (s, { error }): PdState => ({ ...s, salesLoading: false, salesError: error })),
  on(A.resetSalesFilters, (s): PdState => ({ ...s, salesFilters: { ...initialSalesFilter, pageSize: s.salesFilters.pageSize } })),
  on(A.loadAdmissions, (s): PdState => ({ ...s, admissionsLoading: true })),
  on(A.loadAdmissionsSuccess, (s, { items }): PdState => ({ ...s, admissions: items, admissionsLoading: false })),
);
