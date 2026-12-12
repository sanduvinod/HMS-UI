import { Injectable, inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { createActionGroup, createFeature, createReducer, emptyProps, on, props } from '@ngrx/store';
import { catchError, exhaustMap, map, of, switchMap, tap } from 'rxjs';
import { ui } from '../../../core/services/api-session';
import { DiscountAuthorityHttp } from './discount-authority.http';
import { DiscountAuthority, SaveDiscountAuthority } from './discount-authority.model';

export const DiscountAuthorityActions = createActionGroup({
  source: 'Discount Authorities',
  events: {
    'Load': emptyProps(),
    'Load Success': props<{ items: DiscountAuthority[] }>(),
    'Load Failure': props<{ error: string }>(),
    'Save': props<{ id: string | null; body: SaveDiscountAuthority }>(),
    'Save Success': props<{ item: DiscountAuthority; created: boolean }>(),
    'Save Failure': props<{ error: string }>(),
  },
});

export interface DiscountAuthorityState { items: DiscountAuthority[]; loaded: boolean; loading: boolean; saving: boolean; error: string | null }
const initial: DiscountAuthorityState = { items: [], loaded: false, loading: false, saving: false, error: null };

export const discountAuthorityFeature = createFeature({
  name: 'discountAuthorities',
  reducer: createReducer(
    initial,
    on(DiscountAuthorityActions.load, s => ({ ...s, loading: true, error: null })),
    on(DiscountAuthorityActions.loadSuccess, (s, { items }) => ({ ...s, items, loaded: true, loading: false })),
    on(DiscountAuthorityActions.loadFailure, (s, { error }) => ({ ...s, loading: false, error })),
    on(DiscountAuthorityActions.save, s => ({ ...s, saving: true, error: null })),
    on(DiscountAuthorityActions.saveSuccess, (s, { item }) => ({
      ...s, saving: false,
      items: [...s.items.filter(i => i.id !== item.id), item].sort((a, b) => a.name.localeCompare(b.name)),
    })),
    on(DiscountAuthorityActions.saveFailure, (s, { error }) => ({ ...s, saving: false, error })),
  ),
});

export const {
  selectDiscountAuthoritiesState, selectItems: selectAuthorities, selectLoading: selectAuthoritiesLoading,
  selectSaving: selectAuthoritiesSaving, selectLoaded: selectAuthoritiesLoaded,
} = discountAuthorityFeature;

const message = (e: unknown, fallback: string) => (e as { message?: string })?.message || fallback;

@Injectable()
export class DiscountAuthorityEffects {
  private readonly actions$ = inject(Actions);
  private readonly api = inject(DiscountAuthorityHttp);

  load$ = createEffect(() => this.actions$.pipe(
    ofType(DiscountAuthorityActions.load),
    switchMap(() => this.api.getAll().pipe(
      map(items => DiscountAuthorityActions.loadSuccess({ items })),
      catchError(e => of(DiscountAuthorityActions.loadFailure({ error: message(e, 'Discount authorities could not be loaded.') }))),
    )),
  ));

  save$ = createEffect(() => this.actions$.pipe(
    ofType(DiscountAuthorityActions.save),
    exhaustMap(({ id, body }) => this.api.save(id, body).pipe(
      map(item => DiscountAuthorityActions.saveSuccess({ item, created: !id })),
      catchError(e => of(DiscountAuthorityActions.saveFailure({ error: message(e, 'The authority could not be saved.') }))),
    )),
  ));

  saved$ = createEffect(() => this.actions$.pipe(
    ofType(DiscountAuthorityActions.saveSuccess),
    tap(({ item, created }) => ui.success(`${item.name} ${created ? 'added' : 'updated'}.`)),
  ), { dispatch: false });

  failed$ = createEffect(() => this.actions$.pipe(
    ofType(DiscountAuthorityActions.loadFailure, DiscountAuthorityActions.saveFailure),
    tap(({ error }) => ui.error(error)),
  ), { dispatch: false });
}
