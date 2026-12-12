import { createFeatureSelector, createSelector } from '@ngrx/store';
import { AppointmentState } from '../models/appointment.model';
import { appointmentFeatureKey } from './appointment.reducer';

const feature = createFeatureSelector<AppointmentState>(appointmentFeatureKey);

export const selectAppointments = createSelector(feature, s => s.items);
export const selectAppointmentTotal = createSelector(feature, s => s.totalRecords);
export const selectAppointmentTotalAll = createSelector(feature, s => s.totalAll);
export const selectAppointmentPeriodCount = createSelector(feature, s => s.periodCount);
export const selectStatusCounts = createSelector(feature, s => s.statusCounts);
export const selectAppointmentsLoading = createSelector(feature, s => s.loading);
export const selectAppointmentsError = createSelector(feature, s => s.error);
export const selectAppointmentFilters = createSelector(feature, s => s.filters);
export const selectCurrentAppointment = createSelector(feature, s => s.current);
export const selectCurrentAppointmentLoading = createSelector(feature, s => s.currentLoading);
export const selectCurrentAppointmentError = createSelector(feature, s => s.currentError);
export const selectAppointmentSaving = createSelector(feature, s => s.saving);
export const selectAppointmentSaveSuccess = createSelector(feature, s => s.saveSuccess);
