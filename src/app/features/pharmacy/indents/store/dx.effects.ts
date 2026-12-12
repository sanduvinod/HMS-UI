import { Injectable, inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { Store } from '@ngrx/store';
import { catchError, debounceTime, distinctUntilChanged, exhaustMap, map, of, switchMap, withLatestFrom } from 'rxjs';
import { ui } from '../../../../core/services/api-session';
import { activityCenter } from '../../../../core/services/activity-center';
import { DxActions } from './dx.actions';
import { DxHttpService } from './dx-http.service';
import { pharmSelectors } from './dx.selectors';

const message = (e: unknown, fallback: string) => (e as { message?: string })?.message || fallback;

@Injectable()
export class DxEffects {
  private readonly actions$ = inject(Actions);
  private readonly store = inject(Store);
  private readonly api = inject(DxHttpService);

  indentsSearch$ = createEffect(() =>
    this.actions$.pipe(
      ofType(DxActions.indentsSearchChanged),
      map(a => ({ dept: a.dept, term: a.term.trim() })), debounceTime(350), distinctUntilChanged((x, y) => x.term === y.term),
      map(({ dept, term }) => DxActions.loadIndents({ dept, filters: { search: term, page: 1 } })),
    ));

  loadIndents$ = createEffect(() =>
    this.actions$.pipe(
      ofType(DxActions.loadIndents, DxActions.refreshIndents),
      withLatestFrom(this.store.select(pharmSelectors.indents)),
      switchMap(([a, slice]) => this.api.getIndents(a.dept, slice.filters).pipe(
        map(page => DxActions.loadIndentsSuccess({ dept: a.dept, page })),
        catchError(e => of(DxActions.loadIndentsFailure({ dept: a.dept, error: message(e, 'The ward requests could not be loaded.') }))),
      )),
    ));

  transition$ = createEffect(() =>
    this.actions$.pipe(
      ofType(DxActions.transitionIndent),
      exhaustMap(({ dept, id, status, note }) => this.api.transitionIndent(id, status, note).pipe(
        map(indent => {
          const text = `${indent.indentNumber} · ${status}`;
          activityCenter.push(dept, text);
          return DxActions.transitionIndentSuccess({ dept, text });
        }),
        catchError(e => of(DxActions.transitionIndentFailure({ dept, error: message(e, 'The request could not be updated.') }))),
      )),
    ));

  afterTransition$ = createEffect(() =>
    this.actions$.pipe(ofType(DxActions.transitionIndentSuccess), map(({ dept }) => DxActions.refreshIndents({ dept }))));

  toast$ = createEffect(() =>
    this.actions$.pipe(ofType(DxActions.transitionIndentSuccess), map(({ text }) => { ui.toast(text); return null; })), { dispatch: false });
  failToast$ = createEffect(() =>
    this.actions$.pipe(ofType(DxActions.transitionIndentFailure), map(({ error }) => { ui.toast(error); return null; })), { dispatch: false });
}
