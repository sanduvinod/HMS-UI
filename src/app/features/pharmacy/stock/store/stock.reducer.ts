import { createReducer, on } from '@ngrx/store';
import { StockActions as A } from './stock.actions';
import { StockState, initialStockFilter, initialStockState } from './stock.model';

export const stockFeatureKey = 'pharmacyStock';

export const stockReducer = createReducer(
  initialStockState,
  on(A.load, (s, { filters }): StockState => ({ ...s, loading: true, error: null, filters: { ...s.filters, ...(filters ?? {}) } })),
  on(A.refresh, (s): StockState => ({ ...s, loading: true, error: null })),
  on(A.loadSuccess, (s, { page: p }): StockState => ({
    ...s, items: p.items, total: p.totalCount, totalAll: p.totalAll, statusCounts: p.statusCounts, loading: false, error: null,
    filters: { ...s.filters, page: p.page, pageSize: p.pageSize },
  })),
  on(A.loadFailure, (s, { error }): StockState => ({ ...s, loading: false, error })),
  on(A.resetFilters, (s): StockState => ({ ...s, filters: { ...initialStockFilter, pageSize: s.filters.pageSize } })),
  on(A.loadRecentSuccess, (s, { items }): StockState => ({ ...s, recent: items })),
  on(A.receive, (s): StockState => ({ ...s, receiving: true })),
  on(A.receiveSuccess, A.receiveFailure, (s): StockState => ({ ...s, receiving: false })),
);
