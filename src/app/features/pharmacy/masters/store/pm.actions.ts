import { createActionGroup, props } from '@ngrx/store';
import { PmFilter, PmKind, PmPage } from './pm.model';

export const PmActions = createActionGroup({
  source: 'Pharmacy Masters',
  events: {
    'Load': props<{ kind: PmKind; filters?: Partial<PmFilter> }>(),
    'Load Success': props<{ kind: PmKind; page: PmPage<unknown> }>(),
    'Load Failure': props<{ kind: PmKind; error: string }>(),
    'Search Changed': props<{ kind: PmKind; term: string }>(),
    'Refresh': props<{ kind: PmKind }>(),
    'Reset Filters': props<{ kind: PmKind }>(),

    'Save': props<{ kind: PmKind; id: string | null; body: Record<string, unknown> }>(),
    'Save Success': props<{ kind: PmKind; text: string }>(),
    'Save Failure': props<{ error: string }>(),
    'Remove': props<{ kind: PmKind; id: string }>(),
    'Remove Success': props<{ kind: PmKind; text: string }>(),
    'Remove Failure': props<{ error: string }>(),
  },
});
