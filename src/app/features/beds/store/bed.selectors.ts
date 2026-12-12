import { createFeatureSelector, createSelector } from '@ngrx/store';
import { BedState } from '../models/bed.model';
import { bedFeatureKey } from './bed.reducer';

const f = createFeatureSelector<BedState>(bedFeatureKey);
export const selectBeds = createSelector(f, s => s.items);
export const selectBedTotal = createSelector(f, s => s.totalRecords);
export const selectBedTotalAll = createSelector(f, s => s.totalAll);
export const selectBedStatusCounts = createSelector(f, s => s.statusCounts);
export const selectBedLoading = createSelector(f, s => s.loading);
export const selectBedError = createSelector(f, s => s.error);
export const selectBedFilters = createSelector(f, s => s.filters);
export const selectWards = createSelector(f, s => s.wards);
export const selectAvailableBeds = createSelector(f, s => s.available);
export const selectBedSaving = createSelector(f, s => s.saving);
export const selectBedHistory = createSelector(f, s => s.history);
export const selectBedHistoryLoading = createSelector(f, s => s.historyLoading);
export const selectBedHistoryError = createSelector(f, s => s.historyError);
