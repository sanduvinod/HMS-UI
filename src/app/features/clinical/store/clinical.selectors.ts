import { createFeatureSelector } from '@ngrx/store';
import { clinicalFeatureKey } from './clinical.reducer';
import { ClinicalState } from './clinical.model';

export const selectClinical = createFeatureSelector<ClinicalState>(clinicalFeatureKey);
