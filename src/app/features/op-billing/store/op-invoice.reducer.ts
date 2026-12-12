import { createReducer, on } from '@ngrx/store';
import { OpInvoiceState, initialOpFilters, initialOpState } from '../models/op-invoice.model';
import { OpInvoiceActions } from './op-invoice.actions';

export const opInvoiceFeatureKey = 'opInvoices';

export const opInvoiceReducer = createReducer(
  initialOpState as OpInvoiceState,
  on(OpInvoiceActions.loadInvoices, (s, { filters }) => ({ ...s, loading: true, error: null, filters: filters ? { ...s.filters, ...filters } : s.filters })),
  on(OpInvoiceActions.loadInvoicesSuccess, (s, { response: r }) => ({
    ...s, loading: false, items: r.items, totalRecords: r.totalCount, totalAll: r.totalAll, periodCount: r.periodCount,
    periodBilled: r.periodBilled, periodCollected: r.periodCollected, periodDue: r.periodDue, statusCounts: r.statusCounts,
    filters: { ...s.filters, page: r.page, pageSize: r.pageSize },
  })),
  on(OpInvoiceActions.loadInvoicesFailure, (s, { error }) => ({ ...s, loading: false, error })),
  on(OpInvoiceActions.resetFilters, s => ({ ...s, filters: { ...initialOpFilters, pageSize: s.filters.pageSize } })),

  on(OpInvoiceActions.loadInvoice, s => ({ ...s, current: null, currentLoading: true, currentError: null })),
  on(OpInvoiceActions.loadInvoiceSuccess, (s, { invoice }) => ({ ...s, current: invoice, currentLoading: false })),
  on(OpInvoiceActions.loadInvoiceFailure, (s, { error }) => ({ ...s, currentLoading: false, currentError: error })),
  on(OpInvoiceActions.loadHistory, s => ({ ...s, history: null, historyLoading: true, historyError: null })),
  on(OpInvoiceActions.loadHistorySuccess, (s, { history }) => ({ ...s, history, historyLoading: false })),
  on(OpInvoiceActions.loadHistoryFailure, (s, { error }) => ({ ...s, historyLoading: false, historyError: error })),
  on(OpInvoiceActions.clearCurrent, s => ({ ...s, current: null, currentLoading: false, currentError: null, history: null, historyLoading: false, historyError: null })),

  on(OpInvoiceActions.createInvoice, OpInvoiceActions.collectPayment, OpInvoiceActions.addLines, s => ({ ...s, saving: true, saveSuccess: false, saveError: null, createdId: null })),
  on(OpInvoiceActions.createSuccess, (s, { invoice }) => ({ ...s, saving: false, saveSuccess: true, createdId: invoice.apiId })),
  on(OpInvoiceActions.collectSuccess, OpInvoiceActions.addLinesSuccess, (s, { invoice }) => ({
    ...s, saving: false, saveSuccess: true, current: s.current?.apiId === invoice.apiId ? invoice : s.current,
    items: s.items.map(i => (i.apiId === invoice.apiId ? invoice : i)),
  })),
  on(OpInvoiceActions.saveFailure, (s, { error }) => ({ ...s, saving: false, saveError: error })),
  on(OpInvoiceActions.resetSaveStatus, s => ({ ...s, saveSuccess: false, saveError: null, createdId: null }))
);
