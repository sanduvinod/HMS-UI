import { Injectable, inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { Store } from '@ngrx/store';
import { catchError, debounceTime, distinctUntilChanged, map, of, switchMap, withLatestFrom } from 'rxjs';
import { MembershipActions as A } from './membership.actions';
import { MembershipHttpService } from './membership-http.service';
import { selectMembers, selectPlans } from './membership.selectors';

const message = (e: unknown, fallback: string) => (e as { message?: string })?.message || fallback;

@Injectable()
export class MembershipEffects {
  private readonly actions$ = inject(Actions);
  private readonly store = inject(Store);
  private readonly api = inject(MembershipHttpService);

  membersSearch$ = createEffect(() => this.actions$.pipe(
    ofType(A.membersSearchChanged), map(a => a.term.trim()), debounceTime(350), distinctUntilChanged(),
    map(term => A.loadMembers({ filters: { search: term, page: 1 } }))));
  plansSearch$ = createEffect(() => this.actions$.pipe(
    ofType(A.plansSearchChanged), map(a => a.term.trim()), debounceTime(350), distinctUntilChanged(),
    map(term => A.loadPlans({ filters: { search: term, page: 1 } }))));

  loadMembers$ = createEffect(() => this.actions$.pipe(
    ofType(A.loadMembers, A.refreshMembers),
    withLatestFrom(this.store.select(selectMembers)),
    switchMap(([, s]) => this.api.getMembers(s.filters).pipe(
      map(page => A.loadMembersSuccess({ page })),
      catchError(e => of(A.loadMembersFailure({ error: message(e, 'The memberships could not be loaded.') })))))));

  loadPlans$ = createEffect(() => this.actions$.pipe(
    ofType(A.loadPlans, A.refreshPlans),
    withLatestFrom(this.store.select(selectPlans)),
    switchMap(([, s]) => this.api.getPlans(s.filters).pipe(
      map(page => A.loadPlansSuccess({ page })),
      catchError(e => of(A.loadPlansFailure({ error: message(e, 'The plans could not be loaded.') })))))));
}
