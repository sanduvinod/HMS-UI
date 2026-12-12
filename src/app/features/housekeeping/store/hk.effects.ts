import { Injectable, inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { Store } from '@ngrx/store';
import { Observable, catchError, debounceTime, distinctUntilChanged, exhaustMap, filter, map, of, switchMap, tap, withLatestFrom } from 'rxjs';
import { ui } from '../../../core/services/api-session';
import { activityCenter } from '../../../core/services/activity-center';
import { HkTask } from '../models/hk.model';
import { HkHttpService } from '../services/hk-http.service';
import { HkActions } from './hk.actions';
import { selectHkFilters } from './hk.selectors';

const message = (e: unknown, fallback: string) => (e as { message?: string })?.message || fallback;

@Injectable()
export class HkEffects {
  private readonly actions$ = inject(Actions);
  private readonly store = inject(Store);
  private readonly api = inject(HkHttpService);

  searchChanged$ = createEffect(() =>
    this.actions$.pipe(
      ofType(HkActions.searchChanged),
      map(({ term }) => term.trim()),
      debounceTime(350),
      distinctUntilChanged(),
      map(term => HkActions.loadTasks({ filters: { search: term, page: 1 } }))
    )
  );

  load$ = createEffect(() =>
    this.actions$.pipe(
      ofType(HkActions.loadTasks, HkActions.refreshTasks),
      withLatestFrom(this.store.select(selectHkFilters)),
      switchMap(([, filters]) =>
        this.api.getTasks(filters).pipe(
          map(response => HkActions.loadTasksSuccess({ response })),
          catchError(e => of(HkActions.loadTasksFailure({ error: message(e, 'Cleaning tasks could not be loaded.') })))
        )
      )
    )
  );

  staff$ = createEffect(() =>
    this.actions$.pipe(
      ofType(HkActions.loadStaff),
      switchMap(() => this.api.getStaff().pipe(map(staff => HkActions.loadStaffSuccess({ staff })), catchError(() => of(HkActions.loadStaffSuccess({ staff: [] })))))
    )
  );

  private save(call: Observable<HkTask>, text: string, fallback: string) {
    return call.pipe(map(task => HkActions.taskSaved({ task, text })), catchError(e => of(HkActions.saveFailure({ error: message(e, fallback) }))));
  }

  create$ = createEffect(() => this.actions$.pipe(ofType(HkActions.createTask), exhaustMap(({ form }) => this.save(this.api.create(form), 'Cleaning task created.', 'The cleaning task could not be created.'))));
  assign$ = createEffect(() => this.actions$.pipe(ofType(HkActions.assignTask), exhaustMap(({ id, assigneeId }) => this.save(this.api.assign(id, assigneeId), 'Staff assignment saved.', 'The staff assignment was not saved.'))));
  start$ = createEffect(() => this.actions$.pipe(ofType(HkActions.startTask), exhaustMap(({ id }) => this.save(this.api.start(id), 'Cleaning started.', 'The task could not be started.'))));
  upload$ = createEffect(() => this.actions$.pipe(ofType(HkActions.uploadPhoto), exhaustMap(({ id, kind, file }) => this.save(this.api.uploadPhoto(id, kind, file), `${kind === 'before' ? 'Before' : 'After'} photo attached.`, 'The photo was not saved.'))));
  removePhoto$ = createEffect(() => this.actions$.pipe(ofType(HkActions.removePhoto), exhaustMap(({ id, kind }) => this.save(this.api.removePhoto(id, kind), 'Photo removed.', 'The photo could not be removed.'))));
  submit$ = createEffect(() => this.actions$.pipe(ofType(HkActions.submitTask), exhaustMap(({ id }) => this.save(this.api.submit(id), 'Submitted for supervisor review.', 'The task could not be submitted.'))));
  review$ = createEffect(() => this.actions$.pipe(ofType(HkActions.reviewTask), exhaustMap(({ id, approved, note }) =>
    this.save(this.api.review(id, approved, note), approved ? 'Cleaning approved. A linked bed is now available.' : 'Task returned for rework.', 'The review could not be saved.'))));

  checks$ = createEffect(() =>
    this.actions$.pipe(
      ofType(HkActions.changeChecks),
      switchMap(({ id, checks }) => this.api.checks(id, checks).pipe(
        map(task => HkActions.taskSaved({ task })),
        catchError(e => of(HkActions.saveFailure({ error: message(e, 'The checklist was not saved.') })))
      ))
    )
  );

  saved$ = createEffect(
    () => this.actions$.pipe(ofType(HkActions.taskSaved), tap(({ text }) => { if (text) { activityCenter.push('Housekeeping', text); ui.toast(text); } })),
    { dispatch: false }
  );

  reload$ = createEffect(() =>
    this.actions$.pipe(ofType(HkActions.taskSaved), filter(({ text }) => !!text), map(() => HkActions.refreshTasks()))
  );

  failed$ = createEffect(
    () => this.actions$.pipe(ofType(HkActions.saveFailure), tap(() => this.store.dispatch(HkActions.refreshTasks())), map(({ error }) => ui.toast(error, 'error'))),
    { dispatch: false }
  );
}
