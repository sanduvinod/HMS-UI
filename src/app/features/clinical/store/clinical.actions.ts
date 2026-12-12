import { createActionGroup, emptyProps, props } from '@ngrx/store';
import { ClinicalFilter, ClinicalPage } from './clinical.model';

export const ClinicalActions = createActionGroup({
  source: 'Clinical',
  events: {
    'Load Records': props<{ filters?: Partial<ClinicalFilter> }>(),
    'Load Records Success': props<{ page: ClinicalPage }>(),
    'Load Records Failure': props<{ error: string }>(),
    'Search Changed': props<{ term: string }>(),
    /** Reads the current page again (after a record was created, saved or finalized, and every minute). */
    'Refresh Records': emptyProps(),
    'Reset Filters': emptyProps(),
  },
});
