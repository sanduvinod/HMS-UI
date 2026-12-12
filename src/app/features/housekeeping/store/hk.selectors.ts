import { createFeatureSelector, createSelector } from '@ngrx/store';
import { HkState } from '../models/hk.model';
import { hkFeatureKey } from './hk.reducer';

const f = createFeatureSelector<HkState>(hkFeatureKey);
export const selectHkTasks = createSelector(f, s => s.items);
export const selectHkTotal = createSelector(f, s => s.totalRecords);
export const selectHkTotalAll = createSelector(f, s => s.totalAll);
export const selectHkStatusCounts = createSelector(f, s => s.statusCounts);
export const selectHkHighPending = createSelector(f, s => s.highPending);
export const selectHkLoading = createSelector(f, s => s.loading);
export const selectHkError = createSelector(f, s => s.error);
export const selectHkFilters = createSelector(f, s => s.filters);
export const selectHkStaff = createSelector(f, s => s.staff);
export const selectHkSelected = createSelector(f, s => s.selected);
export const selectHkSaving = createSelector(f, s => s.saving);
