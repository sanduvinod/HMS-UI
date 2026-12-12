import { createActionGroup, emptyProps, props } from '@ngrx/store';
import { PdAdmission, PdDashboard, PdPeriod, PdSaleDto, PdSalesFilter } from './pd.model';

export const PdActions = createActionGroup({
  source: 'Pharmacy Dashboard',
  events: {
    'Load': props<{ period?: PdPeriod; from?: string; to?: string }>(),
    'Load Success': props<{ data: PdDashboard }>(),
    'Load Failure': props<{ error: string }>(),
    'Refresh': emptyProps(),
    'Load Sales': props<{ filters?: Partial<PdSalesFilter> }>(),
    'Load Sales Success': props<{ items: PdSaleDto[]; total: number; page: number; pageSize: number }>(),
    'Load Sales Failure': props<{ error: string }>(),
    'Sales Search Changed': props<{ term: string }>(),
    'Refresh Sales': emptyProps(),
    'Reset Sales Filters': emptyProps(),
    'Load Admissions': emptyProps(),
    'Load Admissions Success': props<{ items: PdAdmission[] }>(),
  },
});
