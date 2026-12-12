import { createReducer, on } from '@ngrx/store';
import { DxActions } from './dx.actions';
import { DxFilter, DxSlice, DxState, initialDxFilter, initialDxState } from './dx.model';

export const dxFeatureKey = 'pharmacyIndents';

const startLoad = <T>(s: DxSlice<T>, filters?: Partial<DxFilter>): DxSlice<T> => ({ ...s, loading: true, error: null, filters: { ...s.filters, ...(filters ?? {}) } });

export const dxReducer = createReducer(
  initialDxState,
  on(DxActions.loadIndents, (st, { dept, filters }): DxState => ({ ...st, [dept]: { ...st[dept], indents: startLoad(st[dept].indents, filters) } })),
  on(DxActions.refreshIndents, (st, { dept }): DxState => ({ ...st, [dept]: { ...st[dept], indents: startLoad(st[dept].indents) } })),
  on(DxActions.loadIndentsSuccess, (st, { dept, page: p }): DxState => ({
    ...st, [dept]: { ...st[dept], indents: {
      ...st[dept].indents, items: p.items, total: p.totalCount, totalAll: p.totalAll, periodCount: p.periodCount, statusCounts: p.statusCounts, urgentOpen: p.urgentOpen,
      loading: false, error: null, filters: { ...st[dept].indents.filters, page: p.page, pageSize: p.pageSize },
    } },
  })),
  on(DxActions.loadIndentsFailure, (st, { dept, error }): DxState => ({ ...st, [dept]: { ...st[dept], indents: { ...st[dept].indents, loading: false, error } } })),
  on(DxActions.resetFilters, (st, { dept }): DxState => ({
    ...st, [dept]: { ...st[dept], indents: { ...st[dept].indents, filters: { ...initialDxFilter, pageSize: st[dept].indents.filters.pageSize } } },
  })),
  on(DxActions.transitionIndent, (st, { dept }): DxState => ({ ...st, [dept]: { ...st[dept], saving: true } })),
  on(DxActions.transitionIndentSuccess, DxActions.transitionIndentFailure, (st, { dept }): DxState => ({ ...st, [dept]: { ...st[dept], saving: false } })),
);
