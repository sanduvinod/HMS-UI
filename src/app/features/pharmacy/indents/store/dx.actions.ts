import { createActionGroup, props } from '@ngrx/store';
import { DxDept, DxFilter, DxIndent, DxPage } from './dx.model';

export const DxActions = createActionGroup({
  source: 'Pharmacy indents',
  events: {
    'Load Indents': props<{ dept: DxDept; filters?: Partial<DxFilter> }>(),
    'Load Indents Success': props<{ dept: DxDept; page: DxPage<DxIndent> }>(),
    'Load Indents Failure': props<{ dept: DxDept; error: string }>(),
    'Indents Search Changed': props<{ dept: DxDept; term: string }>(),
    'Refresh Indents': props<{ dept: DxDept }>(),
    'Reset Filters': props<{ dept: DxDept }>(),
    'Transition Indent': props<{ dept: DxDept; id: string; status: string; note: string }>(),
    'Transition Indent Success': props<{ dept: DxDept; text: string }>(),
    'Transition Indent Failure': props<{ dept: DxDept; error: string }>(),
  },
});
