import { Injectable, inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { Store } from '@ngrx/store';
import { catchError, debounceTime, distinctUntilChanged, map, of, switchMap, withLatestFrom } from 'rxjs';
import { ClinicalActions } from './clinical.actions';
import { ClinicalHttpService } from './clinical-http.service';
import { selectClinical } from './clinical.selectors';

@Injectable()
export class ClinicalEffects {
  private readonly actions$ = inject(Actions);
  private readonly store = inject(Store);
  private readonly api = inject(ClinicalHttpService);

  /** Typing in the search box: wait for a pause, skip repeats, then go back to page 1. */
  search$ = createEffect(() =>
    this.actions$.pipe(
      ofType(ClinicalActions.searchChanged),
      map(a => a.term.trim()), debounceTime(350), distinctUntilChanged(),
      map(term => ClinicalActions.loadRecords({ filters: { search: term, page: 1 } })),
    ));

  /** Loads one page; a newer request cancels the one still running. */
  load$ = createEffect(() =>
    this.actions$.pipe(
      ofType(ClinicalActions.loadRecords, ClinicalActions.refreshRecords),
      withLatestFrom(this.store.select(selectClinical)),
      switchMap(([, s]) => this.api.getPage(s.filters).pipe(
        map(page => ClinicalActions.loadRecordsSuccess({ page })),
        catchError(e => of(ClinicalActions.loadRecordsFailure({ error: (e as { message?: string })?.message || 'The records could not be loaded.' }))),
      )),
    ));
}
