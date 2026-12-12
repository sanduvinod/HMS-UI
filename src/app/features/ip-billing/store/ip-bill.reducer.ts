import { createReducer, on } from '@ngrx/store';
import { IpBillState, initialIpFilters, initialIpState } from '../models/ip-bill.model';
import { IpBillActions } from './ip-bill.actions';

export const ipBillFeatureKey = 'ipBills';

export const ipBillReducer = createReducer(
  initialIpState as IpBillState,
  on(IpBillActions.loadBills, (s, { filters }) => ({ ...s, loading: true, error: null, filters: filters ? { ...s.filters, ...filters } : s.filters })),
  on(IpBillActions.loadBillsSuccess, (s, { response: r }) => ({
    ...s, loading: false, items: r.items, totalRecords: r.totalCount, totalAll: r.totalAll, periodCount: r.periodCount,
    periodBilled: r.periodBilled, periodCollected: r.periodCollected, periodDue: r.periodDue, statusCounts: r.statusCounts,
    filters: { ...s.filters, page: r.page, pageSize: r.pageSize },
  })),
  on(IpBillActions.loadBillsFailure, (s, { error }) => ({ ...s, loading: false, error })),
  on(IpBillActions.resetFilters, s => ({ ...s, filters: { ...initialIpFilters, pageSize: s.filters.pageSize } })),

  on(IpBillActions.loadBill, s => ({ ...s, current: null, currentLoading: true, currentError: null })),
  on(IpBillActions.loadBillSuccess, (s, { bill }) => ({ ...s, current: bill, currentLoading: false })),
  on(IpBillActions.loadBillFailure, (s, { error }) => ({ ...s, currentLoading: false, currentError: error })),
  on(IpBillActions.clearCurrent, s => ({ ...s, current: null, currentLoading: false, currentError: null, saving: false, saveSuccess: false })),

  on(IpBillActions.addCharge, IpBillActions.changeQuantity, IpBillActions.removeCharge, IpBillActions.addPayment, IpBillActions.discharge,
    s => ({ ...s, saving: true, saveSuccess: false })),
  on(IpBillActions.saveSuccess, (s, { bill }) => ({
    ...s, saving: false, saveSuccess: true, current: s.current?.apiId === bill.apiId ? bill : s.current,
    items: s.items.map(i => (i.apiId === bill.apiId ? bill : i)),
  })),
  on(IpBillActions.saveFailure, s => ({ ...s, saving: false })),
);
