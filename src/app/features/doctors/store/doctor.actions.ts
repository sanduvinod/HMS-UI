import { createActionGroup, emptyProps, props } from '@ngrx/store';
import { DoctorFormValue, DoctorHistory, DoctorListFilter, DoctorListResponse, DoctorRow } from '../models/doctor.model';

export const DoctorActions = createActionGroup({
  source: 'Doctors',
  events: {
    'Load Doctors': props<{ filters?: Partial<DoctorListFilter> }>(),
    'Load Doctors Success': props<{ response: DoctorListResponse }>(),
    'Load Doctors Failure': props<{ error: string }>(),
    'Search Changed': props<{ term: string }>(),
    'Reset Filters': emptyProps(),
    'Refresh Doctors': emptyProps(),

    'Load Doctor': props<{ apiId: string }>(),
    'Load Doctor Success': props<{ doctor: DoctorRow }>(),
    'Load Doctor Failure': props<{ error: string }>(),
    'Load History': props<{ apiId: string }>(),
    'Load History Success': props<{ history: DoctorHistory }>(),
    'Load History Failure': props<{ error: string }>(),
    'Clear Current': emptyProps(),

    'Add Doctor': props<{ value: DoctorFormValue }>(),
    'Update Doctor': props<{ apiId: string; value: DoctorFormValue; previous?: DoctorRow }>(),
    'Save Success': props<{ doctor: DoctorRow; message: string }>(),
    'Save Failure': props<{ error: string }>(),
    'Reset Save Status': emptyProps(),
  },
});
