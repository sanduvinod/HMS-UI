import { createReducer, on } from '@ngrx/store';
import { initialPatientFilters, initialPatientState } from '../models/patient-state.model';
import { PatientActions } from './patient.actions';

export const patientFeatureKey = 'patients';

export const patientReducer = createReducer(
  initialPatientState,

  on(PatientActions.loadPatients, (state, { filters }) => ({
    ...state,
    loading: true,
    error: null,
    filters: filters ? { ...state.filters, ...filters } : state.filters,
  })),

  on(PatientActions.loadPatientsSuccess, (state, { response }) => ({
    ...state,
    loading: false,
    patients: response.items,
    totalRecords: response.totalCount,
    totalAll: response.totalAll ?? response.totalCount,
    periodCount: response.periodCount ?? response.totalCount,
    genderCounts: response.genderCounts ?? {},
    filters: {
      ...state.filters,
      page: response.page,
      pageSize: response.pageSize,
    },
  })),

  on(PatientActions.loadPatientsFailure, (state, { error }) => ({
    ...state,
    loading: false,
    error,
  })),

  on(PatientActions.setFilters, (state, { filters }) => ({
    ...state,
    filters: {
      ...state.filters,
      ...filters,
      page: filters.page !== undefined ? filters.page : (filters.search !== undefined || filters.gender !== undefined ? 1 : state.filters.page),
    },
  })),

  on(PatientActions.resetFilters, state => ({
    ...state,
    filters: {
      ...initialPatientFilters,
      pageSize: state.filters.pageSize,
    },
  })),

  on(PatientActions.refreshPatients, state => ({
    ...state,
    refreshing: true,
  })),

  on(PatientActions.refreshPatientsSuccess, (state, { response }) => ({
    ...state,
    refreshing: false,
    patients: response.items,
    totalRecords: response.totalCount,
    totalAll: response.totalAll ?? response.totalCount,
    periodCount: response.periodCount ?? response.totalCount,
    genderCounts: response.genderCounts ?? {},
  })),

  on(PatientActions.refreshPatientsFailure, (state, { error }) => ({
    ...state,
    refreshing: false,
    error,
  })),

  on(PatientActions.toggleAutoRefresh, (state, { enabled }) => ({
    ...state,
    autoRefreshEnabled: enabled !== undefined ? enabled : !state.autoRefreshEnabled,
  })),

  on(PatientActions.loadPatientCountSuccess, (state, { totalAll }) => ({ ...state, totalAll })),

  on(PatientActions.loadPatient, state => ({ ...state, current: null, currentLoading: true, currentError: null })),
  on(PatientActions.loadPatientSuccess, (state, { patient }) => ({ ...state, current: patient, currentLoading: false })),
  on(PatientActions.loadPatientFailure, (state, { error }) => ({ ...state, currentLoading: false, currentError: error })),
  on(PatientActions.loadHistory, state => ({ ...state, history: null, historyLoading: true, historyError: null })),
  on(PatientActions.loadHistorySuccess, (state, { history }) => ({ ...state, history, historyLoading: false })),
  on(PatientActions.loadHistoryFailure, (state, { error }) => ({ ...state, historyLoading: false, historyError: error })),
  on(PatientActions.clearCurrent, state => ({
    ...state, current: null, currentLoading: false, currentError: null, history: null, historyLoading: false, historyError: null,
  })),

  on(PatientActions.selectPatient, (state, { patient }) => ({
    ...state,
    selectedPatient: patient,
  })),

  on(PatientActions.registerPatient, PatientActions.updatePatient, state => ({
    ...state,
    saving: true,
    saveSuccess: false,
    saveError: null,
  })),

  on(PatientActions.registerPatientSuccess, (state, { patient }) => ({
    ...state,
    saving: false,
    saveSuccess: true,
    saveError: null,
    patients: [patient, ...state.patients.filter(p => p.id !== patient.id)],
    totalRecords: state.totalRecords + 1,
    totalAll: state.totalAll + 1,
  })),

  on(PatientActions.updatePatientSuccess, (state, { patient }) => ({
    ...state,
    saving: false,
    saveSuccess: true,
    saveError: null,
    patients: state.patients.map(p => (p.id === patient.id || p.apiId === patient.apiId ? patient : p)),
    selectedPatient: state.selectedPatient?.id === patient.id ? patient : state.selectedPatient,
    current: state.current?.apiId === patient.apiId ? patient : state.current,
  })),

  on(PatientActions.registerPatientFailure, PatientActions.updatePatientFailure, (state, { error }) => ({
    ...state,
    saving: false,
    saveSuccess: false,
    saveError: error,
  })),

  on(PatientActions.resetRegistrationStatus, state => ({
    ...state,
    saving: false,
    saveSuccess: false,
    saveError: null,
  }))
);
