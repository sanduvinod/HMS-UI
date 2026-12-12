import { createFeatureSelector, createSelector } from '@ngrx/store';
import { dxFeatureKey } from './dx.reducer';
import { DxState } from './dx.model';

const selectDx = createFeatureSelector<DxState>(dxFeatureKey);
const pharmacy = createSelector(selectDx, s => s.Pharmacy);

export const pharmSelectors = {
  indents: createSelector(pharmacy, s => s.indents),
  saving: createSelector(pharmacy, s => s.saving),
};
