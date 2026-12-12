import { createFeatureSelector, createSelector } from '@ngrx/store';
import { PatientState } from '../models/patient-state.model';
import { patientFeatureKey } from './patient.reducer';

export const selectPatientState = createFeatureSelector<PatientState>(patientFeatureKey);

export const selectPatients = createSelector(
  selectPatientState,
  state => state?.patients ?? []
);

export const selectTotalPatients = createSelector(
  selectPatientState,
  state => state?.totalRecords ?? 0
);

export const selectPatientsLoading = createSelector(
  selectPatientState,
  state => state?.loading ?? false
);

export const selectPatientsRefreshing = createSelector(
  selectPatientState,
  state => state?.refreshing ?? false
);

export const selectPatientsError = createSelector(
  selectPatientState,
  state => state?.error ?? null
);

export const selectPatientFilters = createSelector(
  selectPatientState,
  state => state?.filters
);

export const selectPatientSaving = createSelector(
  selectPatientState,
  state => state?.saving ?? false
);

export const selectPatientSaveSuccess = createSelector(
  selectPatientState,
  state => state?.saveSuccess ?? false
);

export const selectPatientSaveError = createSelector(
  selectPatientState,
  state => state?.saveError ?? null
);

export const selectAutoRefreshEnabled = createSelector(
  selectPatientState,
  state => state?.autoRefreshEnabled ?? false
);

export const selectTotalAll = createSelector(selectPatientState, state => state?.totalAll ?? 0);
export const selectPeriodCount = createSelector(selectPatientState, state => state?.periodCount ?? 0);
export const selectGenderCounts = createSelector(selectPatientState, state => state?.genderCounts ?? {});
export const selectPatientPeriod = createSelector(selectPatientFilters, filters => filters?.period ?? 'all');

export const selectCurrentPatient = createSelector(selectPatientState, state => state?.current ?? null);
export const selectCurrentLoading = createSelector(selectPatientState, state => state?.currentLoading ?? false);
export const selectCurrentError = createSelector(selectPatientState, state => state?.currentError ?? null);
export const selectHistory = createSelector(selectPatientState, state => state?.history ?? null);
export const selectHistoryLoading = createSelector(selectPatientState, state => state?.historyLoading ?? false);
export const selectHistoryError = createSelector(selectPatientState, state => state?.historyError ?? null);
