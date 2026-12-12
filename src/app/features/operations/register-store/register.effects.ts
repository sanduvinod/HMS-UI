import { Injectable, inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { Store } from '@ngrx/store';
import { catchError, debounceTime, distinctUntilChanged, groupBy, map, mergeMap, of, switchMap, withLatestFrom } from 'rxjs';
import { RegisterActions as A } from './register.actions';
import { RegisterHttpService } from './register-http.service';
import { selectRegister } from './register.selectors';

@Injectable()
export class RegisterEffects {
  private readonly actions$ = inject(Actions);
  private readonly store = inject(Store);
  private readonly api = inject(RegisterHttpService);

  search$ = createEffect(() => this.actions$.pipe(
    ofType(A.searchChanged),
    groupBy(a => a.module),
    mergeMap(group$ => group$.pipe(
      map(a => a.term.trim()), debounceTime(350), distinctUntilChanged(),
      map(term => A.loadRecords({ module: group$.key, filters: { search: term, page: 1 } })),
    ))));

  load$ = createEffect(() => this.actions$.pipe(
    ofType(A.loadRecords, A.refreshRecords),
    groupBy(a => a.module),
    mergeMap(group$ => group$.pipe(
      withLatestFrom(this.store.select(selectRegister(group$.key))),
      switchMap(([a, slice]) => this.api.getPage(a.module, slice.filters).pipe(
        map(page => A.loadRecordsSuccess({ module: a.module, page })),
        catchError(e => of(A.loadRecordsFailure({ module: a.module, error: (e as { message?: string })?.message || 'The records could not be loaded.' }))),
      )),
    ))));
}
