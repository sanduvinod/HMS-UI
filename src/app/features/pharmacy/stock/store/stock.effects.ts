import { Injectable, inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { Store } from '@ngrx/store';
import { catchError, debounceTime, distinctUntilChanged, exhaustMap, map, of, switchMap, withLatestFrom, mergeMap } from 'rxjs';
import { ui } from '../../../../core/services/api-session';
import { StockActions as A } from './stock.actions';
import { StockHttpService } from './stock-http.service';
import { selectStock } from './stock.selectors';

const message = (e: unknown, fallback: string) => (e as { message?: string })?.message || fallback;

@Injectable()
export class StockEffects {
  private readonly actions$ = inject(Actions);
  private readonly store = inject(Store);
  private readonly api = inject(StockHttpService);

  search$ = createEffect(() => this.actions$.pipe(
    ofType(A.searchChanged), map(a => a.term.trim()), debounceTime(350), distinctUntilChanged(), map(term => A.load({ filters: { search: term, page: 1 } }))));

  load$ = createEffect(() => this.actions$.pipe(
    ofType(A.load, A.refresh), withLatestFrom(this.store.select(selectStock)),
    switchMap(([, s]) => this.api.list(s.filters).pipe(
      map(page => A.loadSuccess({ page })),
      catchError(e => of(A.loadFailure({ error: message(e, 'The stock could not be loaded.') })))))));

  loadRecent$ = createEffect(() => this.actions$.pipe(
    ofType(A.loadRecent), switchMap(() => this.api.recent().pipe(map(items => A.loadRecentSuccess({ items })), catchError(() => of(A.loadRecentSuccess({ items: [] })))))));

  receive$ = createEffect(() => this.actions$.pipe(
    ofType(A.receive),
    exhaustMap(a => this.api.receive(a.request).pipe(
      map(() => A.receiveSuccess()),
      catchError(e => of(A.receiveFailure({ error: message(e, 'The batch could not be received.') })))))));

  afterReceive$ = createEffect(() => this.actions$.pipe(ofType(A.receiveSuccess), mergeMap(() => [A.refresh(), A.loadRecent()])));
  toast$ = createEffect(() => this.actions$.pipe(ofType(A.receiveSuccess), map(() => { ui.success('Batch received.'); return null; })), { dispatch: false });
}
