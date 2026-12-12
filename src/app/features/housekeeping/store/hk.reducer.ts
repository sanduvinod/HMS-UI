import { createReducer, on } from '@ngrx/store';
import { HkState, initialHkFilters, initialHkState } from '../models/hk.model';
import { HkActions } from './hk.actions';

export const hkFeatureKey = 'housekeeping';

export const hkReducer = createReducer(
  initialHkState as HkState,
  on(HkActions.loadTasks, (s, { filters }) => ({ ...s, loading: true, error: null, filters: filters ? { ...s.filters, ...filters } : s.filters })),
  on(HkActions.loadTasksSuccess, (s, { response: r }) => ({
    ...s, loading: false, items: r.items, totalRecords: r.totalCount, totalAll: r.totalAll, statusCounts: r.statusCounts, highPending: r.highPending,
    filters: { ...s.filters, page: r.page, pageSize: r.pageSize },
    selected: s.selected ? r.items.find(t => t.id === s.selected!.id) ?? s.selected : null,
  })),
  on(HkActions.loadTasksFailure, (s, { error }) => ({ ...s, loading: false, error })),
  on(HkActions.resetFilters, s => ({ ...s, filters: { ...initialHkFilters, pageSize: s.filters.pageSize } })),
  on(HkActions.loadStaffSuccess, (s, { staff }) => ({ ...s, staff })),
  on(HkActions.selectTask, (s, { task }) => ({ ...s, selected: task })),
  on(HkActions.changeChecks, (s, { id, checks }) => {
    const patch = (t: typeof s.selected) => (t && t.id === id ? { ...t, checks } : t);
    return { ...s, selected: patch(s.selected), items: s.items.map(t => patch(t)!) };
  }),
  on(HkActions.createTask, HkActions.assignTask, HkActions.startTask, HkActions.uploadPhoto, HkActions.removePhoto, HkActions.submitTask, HkActions.reviewTask, s => ({ ...s, saving: true })),
  on(HkActions.taskSaved, (s, { task }) => ({
    ...s, saving: false, items: s.items.map(t => (t.id === task.id ? task : t)), selected: s.selected && s.selected.id === task.id ? task : s.selected,
  })),
  on(HkActions.saveFailure, s => ({ ...s, saving: false })),
);
