import { createActionGroup, emptyProps, props } from '@ngrx/store';
import { PatientHistory } from '../services/patients-api.service';
import { Patient, PatientListFilter, PatientListResponse } from '../models/patient.model';

export const PatientActions = createActionGroup({
  source: 'Patients',
  events: {
    'Load Patients': props<{ filters?: Partial<PatientListFilter> }>(),
    'Load Patients Success': props<{ response: PatientListResponse }>(),
    'Load Patients Failure': props<{ error: string }>(),

    'Search Changed': props<{ term: string }>(),

    'Load Patient Count': emptyProps(),
    'Load Patient Count Success': props<{ totalAll: number }>(),

    'Load Patient': props<{ apiId: string }>(),
    'Load Patient Success': props<{ patient: Patient }>(),
    'Load Patient Failure': props<{ error: string }>(),
    'Load History': props<{ apiId: string }>(),
    'Load History Success': props<{ history: PatientHistory }>(),
    'Load History Failure': props<{ error: string }>(),
    'Clear Current': emptyProps(),

    'Set Filters': props<{ filters: Partial<PatientListFilter> }>(),
    'Reset Filters': emptyProps(),

    'Refresh Patients': emptyProps(),
    'Refresh Patients Success': props<{ response: PatientListResponse }>(),
    'Refresh Patients Failure': props<{ error: string }>(),
    'Toggle Auto Refresh': props<{ enabled?: boolean }>(),

    'Select Patient': props<{ patient: Patient | null }>(),

    'Register Patient': props<{ patient: Patient }>(),
    'Register Patient Success': props<{ patient: Patient }>(),
    'Register Patient Failure': props<{ error: string }>(),

    'Update Patient': props<{ patient: Patient }>(),
    'Update Patient Success': props<{ patient: Patient }>(),
    'Update Patient Failure': props<{ error: string }>(),

    'Reset Registration Status': emptyProps(),
  },
});
