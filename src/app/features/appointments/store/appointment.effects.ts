import { Injectable, inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { Store } from '@ngrx/store';
import { catchError, debounceTime, distinctUntilChanged, exhaustMap, map, of, switchMap, withLatestFrom } from 'rxjs';
import { ui } from '../../../core/services/api-session';
import { activityCenter } from '../../../core/services/activity-center';
import { AppointmentsApiService } from '../services/appointments-api.service';
import { AppointmentActions } from './appointment.actions';
import { selectAppointmentFilters } from './appointment.selectors';

export const APPOINTMENT_SEARCH_DEBOUNCE_MS = 350;

const message = (e: unknown, fallback: string) => (e as { message?: string })?.message || fallback;

@Injectable()
export class AppointmentEffects {
  private readonly actions$ = inject(Actions);
  private readonly store = inject(Store);
  private readonly api = inject(AppointmentsApiService);

  searchChanged$ = createEffect(() =>
    this.actions$.pipe(
      ofType(AppointmentActions.searchChanged),
      map(({ term }) => term.trim()),
      debounceTime(APPOINTMENT_SEARCH_DEBOUNCE_MS),
      distinctUntilChanged(),
      map(term => AppointmentActions.loadAppointments({ filters: { search: term, page: 1 } }))
    )
  );

  load$ = createEffect(() =>
    this.actions$.pipe(
      ofType(AppointmentActions.loadAppointments, AppointmentActions.refreshAppointments),
      withLatestFrom(this.store.select(selectAppointmentFilters)),
      switchMap(([, filters]) =>
        this.api.getAppointments(filters).pipe(
          map(response => AppointmentActions.loadAppointmentsSuccess({ response })),
          catchError(e => of(AppointmentActions.loadAppointmentsFailure({ error: message(e, 'Appointments could not be loaded.') })))
        )
      )
    )
  );

  loadOne$ = createEffect(() =>
    this.actions$.pipe(
      ofType(AppointmentActions.loadAppointment),
      switchMap(({ apiId }) =>
        this.api.getById(apiId).pipe(
          map(appointment => AppointmentActions.loadAppointmentSuccess({ appointment })),
          catchError(e => of(AppointmentActions.loadAppointmentFailure({ error: message(e, 'The appointment could not be loaded.') })))
        )
      )
    )
  );

  book$ = createEffect(() =>
    this.actions$.pipe(
      ofType(AppointmentActions.bookAppointment),
      exhaustMap(({ request }) =>
        this.api.book(request).pipe(
          map(appointment => AppointmentActions.saveSuccess({ appointment, message: 'Appointment booked.' })),
          catchError(e => of(AppointmentActions.saveFailure({ error: message(e, 'The appointment could not be booked.') })))
        )
      )
    )
  );

  reschedule$ = createEffect(() =>
    this.actions$.pipe(
      ofType(AppointmentActions.rescheduleAppointment),
      exhaustMap(({ apiId, request }) =>
        this.api.reschedule(apiId, request).pipe(
          map(appointment => AppointmentActions.saveSuccess({ appointment, message: 'Appointment rescheduled.' })),
          catchError(e => of(AppointmentActions.saveFailure({ error: message(e, 'The appointment could not be rescheduled.') })))
        )
      )
    )
  );

  status$ = createEffect(() =>
    this.actions$.pipe(
      ofType(AppointmentActions.changeStatus),
      exhaustMap(({ apiId, status, reason }) =>
        this.api.updateStatus(apiId, status, reason).pipe(
          map(appointment => AppointmentActions.saveSuccess({
            appointment,
            message: status === 'Cancelled' ? 'Appointment cancelled. The slot is free again.' : `${appointment.patientName} · ${appointment.status}`,
          })),
          catchError(e => of(AppointmentActions.saveFailure({ error: message(e, 'The status could not be changed.') })))
        )
      )
    )
  );

  saved$ = createEffect(() =>
    this.actions$.pipe(
      ofType(AppointmentActions.saveSuccess),
      map(({ message: text }) => {
        activityCenter.push('Appointments', text);
        ui.toast(text);
        return AppointmentActions.refreshAppointments();
      })
    )
  );

  failed$ = createEffect(
    () =>
      this.actions$.pipe(
        ofType(AppointmentActions.saveFailure),
        map(({ error }) => ui.toast(error, 'error'))
      ),
    { dispatch: false }
  );
}
