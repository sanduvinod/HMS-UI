import { Injectable, inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { Store } from '@ngrx/store';
import { catchError, debounceTime, distinctUntilChanged, exhaustMap, map, mergeMap, of, switchMap, tap, withLatestFrom } from 'rxjs';
import { ui } from '../../../core/services/api-session';
import { activityCenter } from '../../../core/services/activity-center';
import { BedsHttpService } from '../services/beds-http.service';
import { BedActions } from './bed.actions';
import { selectBedFilters } from './bed.selectors';

const message = (e: unknown, fallback: string) => (e as { message?: string })?.message || fallback;

@Injectable()
export class BedEffects {
  private readonly actions$ = inject(Actions);
  private readonly store = inject(Store);
  private readonly api = inject(BedsHttpService);

  searchChanged$ = createEffect(() =>
    this.actions$.pipe(
      ofType(BedActions.searchChanged),
      map(({ term }) => term.trim()),
      debounceTime(350),
      distinctUntilChanged(),
      map(term => BedActions.loadBeds({ filters: { search: term, page: 1 } }))
    )
  );

  load$ = createEffect(() =>
    this.actions$.pipe(
      ofType(BedActions.loadBeds, BedActions.refreshBeds),
      withLatestFrom(this.store.select(selectBedFilters)),
      switchMap(([, filters]) =>
        this.api.getBeds(filters).pipe(
          map(response => BedActions.loadBedsSuccess({ response })),
          catchError(e => of(BedActions.loadBedsFailure({ error: message(e, 'Beds could not be loaded.') })))
        )
      )
    )
  );

  wards$ = createEffect(() =>
    this.actions$.pipe(
      ofType(BedActions.loadWards, BedActions.saveSuccess),
      switchMap(() => this.api.getWards().pipe(map(wards => BedActions.loadWardsSuccess({ wards })), catchError(() => of(BedActions.loadWardsSuccess({ wards: [] })))))
    )
  );

  available$ = createEffect(() =>
    this.actions$.pipe(
      ofType(BedActions.loadAvailable),
      switchMap(() => this.api.getBeds({ status: 'Available', page: 1, pageSize: 100, sortField: 'number', sortOrder: 1 }).pipe(
        map(r => BedActions.loadAvailableSuccess({ beds: r.items })),
        catchError(() => of(BedActions.loadAvailableSuccess({ beds: [] })))
      ))
    )
  );

  createBed$ = createEffect(() =>
    this.actions$.pipe(
      ofType(BedActions.createBed),
      exhaustMap(({ form }) =>
        this.api.getWards().pipe(
          switchMap(wards => {
            const existing = wards.find(w => w.name.toLowerCase() === form.ward.trim().toLowerCase());
            return existing ? of(existing) : this.api.createWard(form.ward.trim());
          }),
          switchMap(ward => this.api.createBed(ward.id, form)),
          map(bed => BedActions.saveSuccess({ text: `Bed ${bed.number} created and available for admission.` })),
          catchError(e => of(BedActions.saveFailure({ error: message(e, 'The bed could not be created.') })))
        )
      )
    )
  );

  status$ = createEffect(() =>
    this.actions$.pipe(
      ofType(BedActions.changeStatus),
      exhaustMap(({ id, status, bed }) =>
        this.api.updateStatus(id, status).pipe(
          map(() => BedActions.saveSuccess({ text: `Bed ${bed} is now ${status}.` })),
          catchError(e => of(BedActions.saveFailure({ error: message(e, 'The bed status could not be changed.') })))
        )
      )
    )
  );

  transfer$ = createEffect(() =>
    this.actions$.pipe(
      ofType(BedActions.transfer),
      exhaustMap(({ admissionId, newBedId, reason, from, to }) =>
        this.api.transfer(admissionId, newBedId, reason).pipe(
          map(() => BedActions.saveSuccess({ text: `Patient moved from ${from} to ${to}. ${from} needs cleaning.` })),
          catchError(e => of(BedActions.saveFailure({ error: message(e, 'The patient could not be transferred.') })))
        )
      )
    )
  );

  saved$ = createEffect(() =>
    this.actions$.pipe(
      ofType(BedActions.saveSuccess),
      tap(({ text }) => { activityCenter.push('Admissions & beds', text); ui.toast(text); }),
      map(() => BedActions.refreshBeds())
    )
  );

  failed$ = createEffect(
    () => this.actions$.pipe(ofType(BedActions.saveFailure), map(({ error }) => ui.toast(error, 'error'))),
    { dispatch: false }
  );

  history$ = createEffect(() =>
    this.actions$.pipe(
      ofType(BedActions.loadHistory),
      mergeMap(({ apiId }) => this.api.getHistory(apiId).pipe(
        map(history => BedActions.loadHistorySuccess({ history })),
        catchError(e => of(BedActions.loadHistoryFailure({ error: message(e, 'The bed history could not be loaded.') })))
      ))
    )
  );
}
