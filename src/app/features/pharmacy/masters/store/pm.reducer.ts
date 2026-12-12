import { createReducer, on } from '@ngrx/store';
import { PmActions as A } from './pm.actions';
import { PmKind, PmSlice, PmState, initialPmFilter, initialPmState } from './pm.model';

export const pmFeatureKey = 'pharmacyMasters';

function patch(s: PmState, kind: PmKind, fn: (x: PmSlice<unknown>) => Partial<PmSlice<unknown>>): PmState {
  const cur = s[kind] as PmSlice<unknown>;
  return { ...s, [kind]: { ...cur, ...fn(cur) } } as PmState;
}

export const pmReducer = createReducer(
  initialPmState,
  on(A.load, (s, { kind, filters }): PmState => patch(s, kind, c => ({ loading: true, error: null, filters: { ...c.filters, ...(filters ?? {}) } }))),
  on(A.refresh, (s, { kind }): PmState => patch(s, kind, () => ({ loading: true, error: null }))),
  on(A.loadSuccess, (s, { kind, page: p }): PmState => patch(s, kind, c => ({
    items: p.items, total: p.totalCount, totalAll: p.totalAll, activeCount: p.activeCount, noLocation: p.noLocation, loading: false, error: null,
    filters: { ...c.filters, page: p.page, pageSize: p.pageSize },
  }))),
  on(A.loadFailure, (s, { kind, error }): PmState => patch(s, kind, () => ({ loading: false, error }))),
  on(A.resetFilters, (s, { kind }): PmState => patch(s, kind, c => ({ filters: { ...initialPmFilter, pageSize: c.filters.pageSize } }))),
  on(A.save, A.remove, (s): PmState => ({ ...s, saving: true })),
  on(A.saveSuccess, A.saveFailure, A.removeSuccess, A.removeFailure, (s): PmState => ({ ...s, saving: false })),
);
