import { createReducer, on } from '@ngrx/store';
import { AppointmentState, initialAppointmentFilters, initialAppointmentState } from '../models/appointment.model';
import { AppointmentActions } from './appointment.actions';

export const appointmentFeatureKey = 'appointments';

export const appointmentReducer = createReducer(
  initialAppointmentState as AppointmentState,

  on(AppointmentActions.loadAppointments, (state, { filters }) => ({
    ...state,
    loading: true,
    error: null,
    filters: filters ? { ...state.filters, ...filters } : state.filters,
  })),
  on(AppointmentActions.loadAppointmentsSuccess, (state, { response }) => ({
    ...state,
    loading: false,
    items: response.items,
    totalRecords: response.totalCount,
    totalAll: response.totalAll,
    periodCount: response.periodCount,
    statusCounts: response.statusCounts,
    filters: { ...state.filters, page: response.page, pageSize: response.pageSize },
  })),
  on(AppointmentActions.loadAppointmentsFailure, (state, { error }) => ({ ...state, loading: false, error })),

  on(AppointmentActions.resetFilters, state => ({
    ...state,
    filters: { ...initialAppointmentFilters, pageSize: state.filters.pageSize },
  })),

  on(AppointmentActions.loadAppointment, state => ({ ...state, current: null, currentLoading: true, currentError: null })),
  on(AppointmentActions.loadAppointmentSuccess, (state, { appointment }) => ({ ...state, current: appointment, currentLoading: false })),
  on(AppointmentActions.loadAppointmentFailure, (state, { error }) => ({ ...state, currentLoading: false, currentError: error })),
  on(AppointmentActions.clearCurrent, state => ({ ...state, current: null, currentLoading: false, currentError: null })),

  on(AppointmentActions.bookAppointment, AppointmentActions.rescheduleAppointment, AppointmentActions.changeStatus, state => ({
    ...state,
    saving: true,
    saveSuccess: false,
    saveError: null,
  })),
  on(AppointmentActions.saveSuccess, (state, { appointment }) => ({
    ...state,
    saving: false,
    saveSuccess: true,
    current: state.current && state.current.apiId === appointment.apiId ? appointment : state.current,
    items: state.items.map(i => (i.apiId === appointment.apiId ? appointment : i)),
  })),
  on(AppointmentActions.saveFailure, (state, { error }) => ({ ...state, saving: false, saveError: error })),
  on(AppointmentActions.resetSaveStatus, state => ({ ...state, saveSuccess: false, saveError: null }))
);
