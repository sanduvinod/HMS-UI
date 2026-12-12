import { createReducer, on } from '@ngrx/store';
import { BedState, initialBedFilters, initialBedState } from '../models/bed.model';
import { BedActions } from './bed.actions';

export const bedFeatureKey = 'beds';

export const bedReducer = createReducer(
  initialBedState as BedState,
  on(BedActions.loadBeds, (s, { filters }) => ({ ...s, loading: true, error: null, filters: filters ? { ...s.filters, ...filters } : s.filters })),
  on(BedActions.loadBedsSuccess, (s, { response: r }) => ({
    ...s, loading: false, items: r.items, totalRecords: r.totalCount, totalAll: r.totalAll, statusCounts: r.statusCounts,
    filters: { ...s.filters, page: r.page, pageSize: r.pageSize },
  })),
  on(BedActions.loadBedsFailure, (s, { error }) => ({ ...s, loading: false, error })),
  on(BedActions.resetFilters, s => ({ ...s, filters: { ...initialBedFilters, pageSize: s.filters.pageSize } })),
  on(BedActions.loadWardsSuccess, (s, { wards }) => ({ ...s, wards })),
  on(BedActions.createBed, BedActions.changeStatus, BedActions.transfer, s => ({ ...s, saving: true })),
  on(BedActions.saveSuccess, BedActions.saveFailure, s => ({ ...s, saving: false })),
  on(BedActions.loadAvailable, s => ({ ...s, availableLoading: true })),
  on(BedActions.loadAvailableSuccess, (s, { beds }) => ({ ...s, available: beds, availableLoading: false })),
  on(BedActions.loadHistory, s => ({ ...s, history: null, historyLoading: true, historyError: null })),
  on(BedActions.loadHistorySuccess, (s, { history }) => ({ ...s, history, historyLoading: false })),
  on(BedActions.loadHistoryFailure, (s, { error }) => ({ ...s, historyLoading: false, historyError: error })),
  on(BedActions.clearHistory, s => ({ ...s, history: null, historyLoading: false, historyError: null })),
);
