import { createFeatureSelector, createSelector } from '@ngrx/store';
import { PmState } from './pm.model';
import { pmFeatureKey } from './pm.reducer';

const selectPm = createFeatureSelector<PmState>(pmFeatureKey);
export const selectMedicines = createSelector(selectPm, s => s.medicines);
export const selectCategories = createSelector(selectPm, s => s.categories);
export const selectManufacturers = createSelector(selectPm, s => s.manufacturers);
export const selectSuppliers = createSelector(selectPm, s => s.suppliers);
export const selectPmSaving = createSelector(selectPm, s => s.saving);
export const selectPmState = selectPm;
