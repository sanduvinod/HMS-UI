import { createActionGroup, props } from '@ngrx/store';
import { RegFilter, RegModule, RegPage } from './register.model';

export const RegisterActions = createActionGroup({
  source: 'Registers',
  events: {
    'Load Records': props<{ module: RegModule; filters?: Partial<RegFilter> }>(),
    'Load Records Success': props<{ module: RegModule; page: RegPage }>(),
    'Load Records Failure': props<{ module: RegModule; error: string }>(),
    'Search Changed': props<{ module: RegModule; term: string }>(),
    'Refresh Records': props<{ module: RegModule }>(),
    'Reset Filters': props<{ module: RegModule }>(),
  },
});
