import { Injectable, inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { Store } from '@ngrx/store';
import { catchError, debounceTime, distinctUntilChanged, map, of, switchMap, withLatestFrom } from 'rxjs';
import { PdActions as A } from './pd.actions';
import { PdHttpService } from './pd-http.service';
import { selectPd } from './pd.selectors';

@Injectable()
export class PdEffects {
  private readonly actions$ = inject(Actions);
  private readonly store = inject(Store);
  private readonly api = inject(PdHttpService);

  load$ = createEffect(() => this.actions$.pipe(
    ofType(A.load, A.refresh), withLatestFrom(this.store.select(selectPd)),
    switchMap(([, s]) => this.api.dashboard(s.from, s.to).pipe(
      map(data => A.loadSuccess({ data })),
      catchError(e => of(A.loadFailure({ error: (e as { message?: string })?.message || 'The pharmacy figures could not be loaded.' })))))));

  searchSales$ = createEffect(() => this.actions$.pipe(
    ofType(A.salesSearchChanged), map(a => a.term.trim()), debounceTime(350), distinctUntilChanged(), map(term => A.loadSales({ filters: { search: term, page: 1 } }))));

  loadSales$ = createEffect(() => this.actions$.pipe(
    ofType(A.loadSales, A.refreshSales), withLatestFrom(this.store.select(selectPd)),
    switchMap(([, s]) => this.api.sales(s.salesFilters).pipe(
      map(r => A.loadSalesSuccess({ items: r.items, total: r.totalCount, page: r.page, pageSize: r.pageSize })),
      catchError(e => of(A.loadSalesFailure({ error: (e as { message?: string })?.message || 'The sales could not be loaded.' })))))));

  admissions$ = createEffect(() => this.actions$.pipe(
    ofType(A.loadAdmissions),
    switchMap(() => this.api.admitted().pipe(map(items => A.loadAdmissionsSuccess({ items })), catchError(() => of(A.loadAdmissionsSuccess({ items: [] })))))));
}
