import { createFeatureSelector, createSelector } from '@ngrx/store';
import { EmployeeState } from '../models/employee.model';
import { employeeFeatureKey } from './employee.reducer';

const feature = createFeatureSelector<EmployeeState>(employeeFeatureKey);

export const selectEmployees = createSelector(feature, s => s.items);
export const selectEmployeeTotal = createSelector(feature, s => s.totalRecords);
export const selectEmployeeTotalAll = createSelector(feature, s => s.totalAll);
export const selectEmployeePeriodCount = createSelector(feature, s => s.periodCount);
export const selectEmployeeStatusCounts = createSelector(feature, s => s.statusCounts);
export const selectDepartments = createSelector(feature, s => s.departments);
export const selectEmployeesLoading = createSelector(feature, s => s.loading);
export const selectEmployeesError = createSelector(feature, s => s.error);
export const selectEmployeeFilters = createSelector(feature, s => s.filters);
export const selectCurrentEmployee = createSelector(feature, s => s.current);
export const selectCurrentEmployeeError = createSelector(feature, s => s.currentError);
export const selectEmployeeHistory = createSelector(feature, s => s.history);
export const selectEmployeeHistoryLoading = createSelector(feature, s => s.historyLoading);
export const selectEmployeeHistoryError = createSelector(feature, s => s.historyError);
export const selectEmployeeSaving = createSelector(feature, s => s.saving);
export const selectEmployeeSaveSuccess = createSelector(feature, s => s.saveSuccess);
export const selectEmployeeSaveError = createSelector(feature, s => s.saveError);
export const selectIssuedLogin = createSelector(feature, s => s.issued);
