import { createReducer, on } from '@ngrx/store';
import { DoctorState, initialDoctorFilters, initialDoctorState } from '../models/doctor.model';
import { DoctorActions } from './doctor.actions';

export const doctorFeatureKey = 'doctors';

export const doctorReducer = createReducer(
  initialDoctorState as DoctorState,
  on(DoctorActions.loadDoctors, (state, { filters }) => ({ ...state, loading: true, error: null, filters: filters ? { ...state.filters, ...filters } : state.filters })),
  on(DoctorActions.loadDoctorsSuccess, (state, { response }) => ({
    ...state, loading: false, items: response.items, totalRecords: response.totalCount, totalAll: response.totalAll,
    periodCount: response.periodCount, statusCounts: response.statusCounts, specializations: response.specializations,
    filters: { ...state.filters, page: response.page, pageSize: response.pageSize },
  })),
  on(DoctorActions.loadDoctorsFailure, (state, { error }) => ({ ...state, loading: false, error })),
  on(DoctorActions.resetFilters, state => ({ ...state, filters: { ...initialDoctorFilters, pageSize: state.filters.pageSize } })),

  on(DoctorActions.loadDoctor, state => ({ ...state, current: null, currentLoading: true, currentError: null })),
  on(DoctorActions.loadDoctorSuccess, (state, { doctor }) => ({ ...state, current: doctor, currentLoading: false })),
  on(DoctorActions.loadDoctorFailure, (state, { error }) => ({ ...state, currentLoading: false, currentError: error })),
  on(DoctorActions.loadHistory, state => ({ ...state, history: null, historyLoading: true, historyError: null })),
  on(DoctorActions.loadHistorySuccess, (state, { history }) => ({ ...state, history, historyLoading: false })),
  on(DoctorActions.loadHistoryFailure, (state, { error }) => ({ ...state, historyLoading: false, historyError: error })),
  on(DoctorActions.clearCurrent, state => ({ ...state, current: null, currentLoading: false, currentError: null, history: null, historyLoading: false, historyError: null })),

  on(DoctorActions.addDoctor, DoctorActions.updateDoctor, state => ({ ...state, saving: true, saveSuccess: false, saveError: null })),
  on(DoctorActions.saveSuccess, (state, { doctor }) => ({
    ...state, saving: false, saveSuccess: true,
    current: state.current && state.current.apiId === doctor.apiId ? doctor : state.current,
    items: state.items.map(i => (i.apiId === doctor.apiId ? doctor : i)),
  })),
  on(DoctorActions.saveFailure, (state, { error }) => ({ ...state, saving: false, saveError: error })),
  on(DoctorActions.resetSaveStatus, state => ({ ...state, saveSuccess: false, saveError: null }))
);
