import { createReducer, on } from '@ngrx/store';
import { EmployeeState, initialEmployeeFilters, initialEmployeeState } from '../models/employee.model';
import { EmployeeActions } from './employee.actions';

export const employeeFeatureKey = 'employees';

export const employeeReducer = createReducer(
  initialEmployeeState as EmployeeState,
  on(EmployeeActions.loadEmployees, (state, { filters }) => ({ ...state, loading: true, error: null, filters: filters ? { ...state.filters, ...filters } : state.filters })),
  on(EmployeeActions.loadEmployeesSuccess, (state, { response }) => ({
    ...state, loading: false, items: response.items, totalRecords: response.totalCount, totalAll: response.totalAll,
    periodCount: response.periodCount, statusCounts: response.statusCounts, departments: response.departments,
    filters: { ...state.filters, page: response.page, pageSize: response.pageSize },
  })),
  on(EmployeeActions.loadEmployeesFailure, (state, { error }) => ({ ...state, loading: false, error })),
  on(EmployeeActions.resetFilters, state => ({ ...state, filters: { ...initialEmployeeFilters, pageSize: state.filters.pageSize } })),

  on(EmployeeActions.loadEmployee, state => ({ ...state, current: null, currentLoading: true, currentError: null })),
  on(EmployeeActions.loadEmployeeSuccess, (state, { employee }) => ({ ...state, current: employee, currentLoading: false })),
  on(EmployeeActions.loadEmployeeFailure, (state, { error }) => ({ ...state, currentLoading: false, currentError: error })),
  on(EmployeeActions.loadHistory, state => ({ ...state, history: null, historyLoading: true, historyError: null })),
  on(EmployeeActions.loadHistorySuccess, (state, { history }) => ({ ...state, history, historyLoading: false })),
  on(EmployeeActions.loadHistoryFailure, (state, { error }) => ({ ...state, historyLoading: false, historyError: error })),
  on(EmployeeActions.clearCurrent, state => ({ ...state, current: null, currentLoading: false, currentError: null, history: null, historyLoading: false, historyError: null })),

  on(EmployeeActions.addEmployee, EmployeeActions.updateEmployee, EmployeeActions.changeStatus, EmployeeActions.resetLogin,
    state => ({ ...state, saving: true, saveSuccess: false, saveError: null })),
  on(EmployeeActions.saveSuccess, (state, { employee, issued }) => ({
    ...state, saving: false, saveSuccess: true, issued: issued ?? state.issued,
    current: state.current && state.current.apiId === employee.apiId ? employee : state.current,
    items: state.items.map(i => (i.apiId === employee.apiId ? employee : i)),
  })),
  on(EmployeeActions.saveFailure, (state, { error }) => ({ ...state, saving: false, saveError: error })),
  on(EmployeeActions.resetSaveStatus, state => ({ ...state, saveSuccess: false, saveError: null })),
  on(EmployeeActions.clearIssued, state => ({ ...state, issued: null }))
);
