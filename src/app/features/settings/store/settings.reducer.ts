import { createReducer, on } from '@ngrx/store';
import { SettingsState, SettingsSlice, initialFilters, initialSettingsState } from './settings.model';
import { SettingsActions } from './settings.actions';

export const settingsFeatureKey = 'settingsDirectory';

const SORT: Record<SettingsSlice, [string, number]> = { roles: ['name', 1], referrals: ['created', -1], authorities: ['name', 1] };

const patch = (s: SettingsState, slice: SettingsSlice, p: object): SettingsState => ({ ...s, [slice]: { ...s[slice], ...p } }) as SettingsState;

export const settingsReducer = createReducer(
  initialSettingsState,
  on(SettingsActions.loadPage, (s, { slice, filters }) => patch(s, slice, { loading: true, error: null, filters: filters ? { ...s[slice].filters, ...filters } : s[slice].filters })),
  on(SettingsActions.loadPageSuccess, (s, { slice, result }) =>
    patch(s, slice, { items: result.items, total: result.total, totalAll: result.totalAll, counts: result.counts, loading: false, filters: { ...s[slice].filters, page: result.page, pageSize: result.pageSize } })),
  on(SettingsActions.loadPageFailure, (s, { slice, error }) => patch(s, slice, { loading: false, error })),
  on(SettingsActions.resetFilters, (s, { slice }) => patch(s, slice, { filters: { ...initialFilters(...SORT[slice]), pageSize: s[slice].filters.pageSize } })),
  on(SettingsActions.loadPermissionsSuccess, (s, { permissions }) => ({ ...s, permissions })),
  on(SettingsActions.saveRole, SettingsActions.retireRole, SettingsActions.saveAuthority, SettingsActions.saveProfile, s => ({ ...s, saving: true })),
  on(SettingsActions.saved, SettingsActions.saveFailure, SettingsActions.profileSaved, s => ({ ...s, saving: false })),
  on(SettingsActions.loadProfile, s => ({ ...s, profileLoading: true })),
  on(SettingsActions.loadProfileSuccess, SettingsActions.profileSaved, (s, { profile }) => ({ ...s, profile, profileLoading: false })),
  on(SettingsActions.loadProfileFailure, s => ({ ...s, profileLoading: false })),
  on(SettingsActions.openHistory, (s, { target }) => ({ ...s, historyTarget: target, history: null, historyLoading: true, historyError: null })),
  on(SettingsActions.historySuccess, (s, { history }) => ({ ...s, history, historyLoading: false })),
  on(SettingsActions.historyFailure, (s, { error }) => ({ ...s, historyLoading: false, historyError: error })),
  on(SettingsActions.closeHistory, s => ({ ...s, historyTarget: null, history: null, historyLoading: false, historyError: null })),
);
