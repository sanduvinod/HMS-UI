import { createActionGroup, emptyProps, props } from '@ngrx/store';
import {
  AppointmentListFilter,
  AppointmentListResponse,
  AppointmentRow,
  BookAppointmentRequest,
  RescheduleAppointmentRequest,
} from '../models/appointment.model';

export const AppointmentActions = createActionGroup({
  source: 'Appointments',
  events: {
    'Load Appointments': props<{ filters?: Partial<AppointmentListFilter> }>(),
    'Load Appointments Success': props<{ response: AppointmentListResponse }>(),
    'Load Appointments Failure': props<{ error: string }>(),
    'Search Changed': props<{ term: string }>(),
    'Reset Filters': emptyProps(),
    'Refresh Appointments': emptyProps(),

    'Load Appointment': props<{ apiId: string }>(),
    'Load Appointment Success': props<{ appointment: AppointmentRow }>(),
    'Load Appointment Failure': props<{ error: string }>(),
    'Clear Current': emptyProps(),

    'Book Appointment': props<{ request: BookAppointmentRequest }>(),
    'Reschedule Appointment': props<{ apiId: string; request: RescheduleAppointmentRequest }>(),
    'Change Status': props<{ apiId: string; status: string; reason?: string }>(),
    'Save Success': props<{ appointment: AppointmentRow; message: string }>(),
    'Save Failure': props<{ error: string }>(),
    'Reset Save Status': emptyProps(),
  },
});
