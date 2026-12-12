import { Patient, PatientListFilter } from './patient.model';
import { PatientHistory } from '../services/patients-api.service';

export interface PatientState {
  patients: Patient[];
  totalRecords: number;
  totalAll: number;
  periodCount: number;
  genderCounts: Record<string, number>;
  loading: boolean;
  error: string | null;
  filters: PatientListFilter;

  selectedPatient: Patient | null;

  current: Patient | null;
  currentLoading: boolean;
  currentError: string | null;

  history: PatientHistory | null;
  historyLoading: boolean;
  historyError: string | null;

  saving: boolean;
  saveSuccess: boolean;
  saveError: string | null;

  refreshing: boolean;
  autoRefreshEnabled: boolean;
}

export const initialPatientFilters: PatientListFilter = {
  search: '',
  gender: '',
  period: 'all',
  page: 1,
  pageSize: 10,
  sortField: 'registered',
  sortOrder: -1,
};

export const initialPatientState: PatientState = {
  patients: [],
  totalRecords: 0,
  totalAll: 0,
  periodCount: 0,
  genderCounts: {},
  loading: false,
  error: null,
  filters: { ...initialPatientFilters },
  selectedPatient: null,
  current: null,
  currentLoading: false,
  currentError: null,
  history: null,
  historyLoading: false,
  historyError: null,
  saving: false,
  saveSuccess: false,
  saveError: null,
  refreshing: false,
  autoRefreshEnabled: false,
};
