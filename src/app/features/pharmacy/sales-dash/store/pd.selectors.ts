import { createFeatureSelector } from '@ngrx/store';
import { PdState } from './pd.model';
import { pdFeatureKey } from './pd.reducer';

export const selectPd = createFeatureSelector<PdState>(pdFeatureKey);
