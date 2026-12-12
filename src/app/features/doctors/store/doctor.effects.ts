import { Injectable, inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { Store } from '@ngrx/store';
import { catchError, debounceTime, distinctUntilChanged, exhaustMap, map, of, switchMap, tap, withLatestFrom } from 'rxjs';
import { ui } from '../../../core/services/api-session';
import { activityCenter } from '../../../core/services/activity-center';
import { ApiDoctorSync } from '../../settings/doctors-api';
import { DoctorsApiService } from '../services/doctors-api.service';
import { DoctorActions } from './doctor.actions';
import { selectDoctorFilters } from './doctor.selectors';

export const DOCTOR_SEARCH_DEBOUNCE_MS = 350;

const message = (e: unknown, fallback: string) => (e as { message?: string })?.message || fallback;

@Injectable()
export class DoctorEffects {
  private readonly actions$ = inject(Actions);
  private readonly store = inject(Store);
  private readonly api = inject(DoctorsApiService);
  private readonly sync = inject(ApiDoctorSync);

  searchChanged$ = createEffect(() =>
    this.actions$.pipe(
      ofType(DoctorActions.searchChanged),
      map(({ term }) => term.trim()),
      debounceTime(DOCTOR_SEARCH_DEBOUNCE_MS),
      distinctUntilChanged(),
      map(term => DoctorActions.loadDoctors({ filters: { search: term, page: 1 } }))
    )
  );

  load$ = createEffect(() =>
    this.actions$.pipe(
      ofType(DoctorActions.loadDoctors, DoctorActions.refreshDoctors),
      withLatestFrom(this.store.select(selectDoctorFilters)),
      switchMap(([, filters]) =>
        this.api.getDoctors(filters).pipe(
          map(response => DoctorActions.loadDoctorsSuccess({ response })),
          catchError(e => of(DoctorActions.loadDoctorsFailure({ error: message(e, 'Doctors could not be loaded.') })))
        )
      )
    )
  );

  loadOne$ = createEffect(() =>
    this.actions$.pipe(
      ofType(DoctorActions.loadDoctor),
      switchMap(({ apiId }) =>
        this.api.getById(apiId).pipe(
          map(doctor => DoctorActions.loadDoctorSuccess({ doctor })),
          catchError(e => of(DoctorActions.loadDoctorFailure({ error: message(e, 'The doctor could not be loaded.') })))
        )
      )
    )
  );

  loadHistory$ = createEffect(() =>
    this.actions$.pipe(
      ofType(DoctorActions.loadHistory),
      switchMap(({ apiId }) =>
        this.api.getHistory(apiId).pipe(
          map(history => DoctorActions.loadHistorySuccess({ history })),
          catchError(e => of(DoctorActions.loadHistoryFailure({ error: message(e, 'The history could not be loaded.') })))
        )
      )
    )
  );

  add$ = createEffect(() =>
    this.actions$.pipe(
      ofType(DoctorActions.addDoctor),
      exhaustMap(({ value }) =>
        this.api.create(value).pipe(
          map(doctor => DoctorActions.saveSuccess({ doctor, message: 'Doctor added.' })),
          catchError(e => of(DoctorActions.saveFailure({ error: message(e, 'The doctor could not be added.') })))
        )
      )
    )
  );

  update$ = createEffect(() =>
    this.actions$.pipe(
      ofType(DoctorActions.updateDoctor),
      exhaustMap(({ apiId, value, previous }) =>
        this.api.update(apiId, value, previous).pipe(
          map(doctor => DoctorActions.saveSuccess({ doctor, message: 'Doctor updated.' })),
          catchError(e => of(DoctorActions.saveFailure({ error: message(e, 'The doctor could not be updated.') })))
        )
      )
    )
  );

  saved$ = createEffect(() =>
    this.actions$.pipe(
      ofType(DoctorActions.saveSuccess),
      tap(({ message: text }) => {
        activityCenter.push('Doctors', text);
        ui.toast(text);
        void this.sync.load();
      }),
      map(() => DoctorActions.refreshDoctors())
    )
  );

  failed$ = createEffect(
    () => this.actions$.pipe(ofType(DoctorActions.saveFailure), map(({ error }) => ui.toast(error, 'error'))),
    { dispatch: false }
  );
}
