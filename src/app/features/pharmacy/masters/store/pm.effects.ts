import { Injectable, inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { Store } from '@ngrx/store';
import { catchError, debounceTime, distinctUntilChanged, exhaustMap, groupBy, map, mergeMap, of, switchMap, withLatestFrom } from 'rxjs';
import { ui } from '../../../../core/services/api-session';
import { PmActions as A } from './pm.actions';
import { PmHttpService } from './pm-http.service';
import { PmKind, PmSlice } from './pm.model';
import { selectPmState } from './pm.selectors';

const message = (e: unknown, fallback: string) => (e as { message?: string })?.message || fallback;
const NAME: Record<PmKind, string> = { medicines: 'Medicine', categories: 'Category', manufacturers: 'Manufacturer', suppliers: 'Supplier' };

@Injectable()
export class PmEffects {
  private readonly actions$ = inject(Actions);
  private readonly store = inject(Store);
  private readonly api = inject(PmHttpService);

  search$ = createEffect(() => this.actions$.pipe(
    ofType(A.searchChanged), groupBy(a => a.kind),
    mergeMap(g => g.pipe(map(a => a.term.trim()), debounceTime(350), distinctUntilChanged(), map(term => A.load({ kind: g.key, filters: { search: term, page: 1 } }))))));

  load$ = createEffect(() => this.actions$.pipe(
    ofType(A.load, A.refresh), groupBy(a => a.kind),
    mergeMap(g => g.pipe(
      withLatestFrom(this.store.select(selectPmState)),
      switchMap(([, s]) => this.api.list(g.key, (s[g.key] as PmSlice<unknown>).filters).pipe(
        map(page => A.loadSuccess({ kind: g.key, page })),
        catchError(e => of(A.loadFailure({ kind: g.key, error: message(e, 'The list could not be loaded.') })))))))));

  save$ = createEffect(() => this.actions$.pipe(
    ofType(A.save),
    exhaustMap(a => this.api.save(a.kind, a.id, a.body).pipe(
      map(() => A.saveSuccess({ kind: a.kind, text: `${NAME[a.kind]} ${a.id ? 'updated' : 'added'}.` })),
      catchError(e => of(A.saveFailure({ error: message(e, 'It could not be saved.') })))))));

  remove$ = createEffect(() => this.actions$.pipe(
    ofType(A.remove),
    exhaustMap(a => this.api.remove(a.kind, a.id).pipe(
      map(() => A.removeSuccess({ kind: a.kind, text: `${NAME[a.kind]} deleted.` })),
      catchError(e => of(A.removeFailure({ error: message(e, 'It could not be deleted.') })))))));

  afterChange$ = createEffect(() => this.actions$.pipe(
    ofType(A.saveSuccess, A.removeSuccess),
    mergeMap(a => (a.kind === 'categories' || a.kind === 'manufacturers' ? [A.refresh({ kind: a.kind }), A.refresh({ kind: 'medicines' })] : [A.refresh({ kind: a.kind })]))));

  toast$ = createEffect(() => this.actions$.pipe(
    ofType(A.saveSuccess, A.removeSuccess), map(a => { ui.success(a.text); return null; })), { dispatch: false });
  failToast$ = createEffect(() => this.actions$.pipe(
    ofType(A.removeFailure), map(a => { ui.error(a.error); return null; })), { dispatch: false });
}
