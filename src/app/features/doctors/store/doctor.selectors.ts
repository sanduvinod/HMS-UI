import { createFeatureSelector, createSelector } from '@ngrx/store';
import { DoctorState } from '../models/doctor.model';
import { doctorFeatureKey } from './doctor.reducer';

const feature = createFeatureSelector<DoctorState>(doctorFeatureKey);

export const selectDoctors = createSelector(feature, s => s.items);
export const selectDoctorTotal = createSelector(feature, s => s.totalRecords);
export const selectDoctorTotalAll = createSelector(feature, s => s.totalAll);
export const selectDoctorPeriodCount = createSelector(feature, s => s.periodCount);
export const selectDoctorStatusCounts = createSelector(feature, s => s.statusCounts);
export const selectSpecializations = createSelector(feature, s => s.specializations);
export const selectDoctorsLoading = createSelector(feature, s => s.loading);
export const selectDoctorsError = createSelector(feature, s => s.error);
export const selectDoctorFilters = createSelector(feature, s => s.filters);
export const selectCurrentDoctor = createSelector(feature, s => s.current);
export const selectCurrentDoctorError = createSelector(feature, s => s.currentError);
export const selectDoctorHistory = createSelector(feature, s => s.history);
export const selectDoctorHistoryLoading = createSelector(feature, s => s.historyLoading);
export const selectDoctorHistoryError = createSelector(feature, s => s.historyError);
export const selectDoctorSaving = createSelector(feature, s => s.saving);
export const selectDoctorSaveSuccess = createSelector(feature, s => s.saveSuccess);
export const selectDoctorSaveError = createSelector(feature, s => s.saveError);
