import { Injectable, inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { Store } from '@ngrx/store';
import { Observable, catchError, debounceTime, distinctUntilChanged, exhaustMap, filter, groupBy, map, mergeMap, of, switchMap, tap, withLatestFrom } from 'rxjs';
import { ui } from '../../../core/services/api-session';
import { activityCenter } from '../../../core/services/activity-center';
import { HospitalConfig } from '../../../core/services/hospital-config';
import { DiscountAuthorityActions } from '../discount-authorities/discount-authority.store';
import { applyHospitalLists, hospitalDetailsFromDto } from '../settings-api';
import { SettingsActions } from './settings.actions';
import { SettingsHttpService } from './settings-http.service';
import { SettingsSlice, SettingsState } from './settings.model';
import { settingsFeatureKey } from './settings.reducer';

const message = (e: unknown, fallback: string) => (e as { message?: string })?.message || fallback;

@Injectable()
export class SettingsEffects {
  private readonly actions$ = inject(Actions);
  private readonly store = inject(Store);
  private readonly api = inject(SettingsHttpService);
  private readonly config = inject(HospitalConfig);

  searchChanged$ = createEffect(() =>
    this.actions$.pipe(
      ofType(SettingsActions.searchChanged),
      groupBy(a => a.slice),
      mergeMap(group => group.pipe(
        map(({ slice, term }) => ({ slice, term: term.trim() })),
        debounceTime(350),
        distinctUntilChanged((a, b) => a.term === b.term),
        map(({ slice, term }) => SettingsActions.loadPage({ slice, filters: { search: term, page: 1 } }))
      ))
    )
  );

  load$ = createEffect(() =>
    this.actions$.pipe(
      ofType(SettingsActions.loadPage, SettingsActions.refreshPage),
      groupBy(a => a.slice),
      mergeMap(group => group.pipe(
        withLatestFrom(this.store.select(s => (s as Record<string, SettingsState>)[settingsFeatureKey])),
        switchMap(([{ slice }, state]) =>
          this.api.getPage(slice, state[slice].filters).pipe(
            map(result => SettingsActions.loadPageSuccess({ slice, result: result as never })),
            catchError(e => of(SettingsActions.loadPageFailure({ slice, error: message(e, 'The list could not be loaded.') })))
          )
        )
      ))
    )
  );

  permissions$ = createEffect(() =>
    this.actions$.pipe(
      ofType(SettingsActions.loadPermissions),
      switchMap(() => this.api.permissions().pipe(map(permissions => SettingsActions.loadPermissionsSuccess({ permissions })), catchError(() => of(SettingsActions.loadPermissionsSuccess({ permissions: [] })))))
    )
  );

  private done(call: Observable<unknown>, slice: SettingsSlice, text: string, fallback: string) {
    return call.pipe(map(() => SettingsActions.saved({ slice, text })), catchError(e => of(SettingsActions.saveFailure({ error: message(e, fallback) }))));
  }

  saveRole$ = createEffect(() => this.actions$.pipe(ofType(SettingsActions.saveRole), exhaustMap(({ id, form }) =>
    this.done(this.api.saveRole(id, form), 'roles', `Role "${form.name}" saved. It applies on each user's next action.`, 'The role could not be saved.'))));
  retireRole$ = createEffect(() => this.actions$.pipe(ofType(SettingsActions.retireRole), exhaustMap(({ id, name }) =>
    this.done(this.api.retireRole(id), 'roles', `Role "${name}" retired.`, 'The role could not be retired.'))));
  saveAuthority$ = createEffect(() => this.actions$.pipe(ofType(SettingsActions.saveAuthority), exhaustMap(({ id, form }) =>
    this.done(this.api.saveAuthority(id, form), 'authorities', `${form.name} ${id ? 'updated' : 'added'}.`, 'The authority could not be saved.'))));

  saved$ = createEffect(() => this.actions$.pipe(ofType(SettingsActions.saved), tap(({ text }) => { activityCenter.push('Settings', text); ui.toast(text); })), { dispatch: false });

  reload$ = createEffect(() => this.actions$.pipe(ofType(SettingsActions.saved), map(({ slice }) => SettingsActions.refreshPage({ slice }))));

  sharedAuthorities$ = createEffect(() =>
    this.actions$.pipe(ofType(SettingsActions.saved), filter(a => a.slice === 'authorities'), map(() => DiscountAuthorityActions.load()))
  );

  sharedLists$ = createEffect(() =>
    this.actions$.pipe(
      ofType(SettingsActions.saved),
      filter(a => a.slice !== 'authorities'),
      switchMap(() => this.api.lists().pipe(tap(l => { applyHospitalLists(this.config, l); ui.redraw(); }), catchError(() => of(null))))
    ),
    { dispatch: false }
  );

  profile$ = createEffect(() => this.actions$.pipe(ofType(SettingsActions.loadProfile), switchMap(() =>
    this.api.profile().pipe(map(profile => SettingsActions.loadProfileSuccess({ profile })), catchError(e => of(SettingsActions.loadProfileFailure({ error: message(e, 'Hospital details could not be loaded.') })))))));

  saveProfile$ = createEffect(() => this.actions$.pipe(ofType(SettingsActions.saveProfile), exhaustMap(({ body }) =>
    this.api.saveProfile(body).pipe(map(profile => SettingsActions.profileSaved({ profile })), catchError(e => of(SettingsActions.saveFailure({ error: message(e, 'Hospital details were not saved.') })))))));

  profileSaved$ = createEffect(() => this.actions$.pipe(ofType(SettingsActions.profileSaved), tap(({ profile }) => {
    this.config.hospital = hospitalDetailsFromDto(profile);
    this.config.hospitalLoaded(this.config.hospital);
    activityCenter.push('Settings', 'Hospital details and logo saved successfully.');
    ui.toast('Hospital details and logo saved successfully.');
    ui.redraw();
  })), { dispatch: false });

  history$ = createEffect(() => this.actions$.pipe(ofType(SettingsActions.openHistory), switchMap(({ target }) =>
    this.api.history(target.kind, target.id).pipe(map(history => SettingsActions.historySuccess({ history })), catchError(e => of(SettingsActions.historyFailure({ error: message(e, 'The history could not be loaded.') })))))));

  failed$ = createEffect(() => this.actions$.pipe(
    ofType(SettingsActions.saveFailure, SettingsActions.loadProfileFailure),
    tap(({ error }) => ui.toast(error, 'error'))), { dispatch: false });
}
