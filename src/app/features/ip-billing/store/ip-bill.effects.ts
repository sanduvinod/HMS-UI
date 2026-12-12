import { Injectable, inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { Store } from '@ngrx/store';
import { Observable, catchError, concatMap, debounceTime, distinctUntilChanged, exhaustMap, map, of, switchMap, tap, withLatestFrom } from 'rxjs';
import { ui } from '../../../core/services/api-session';
import { activityCenter } from '../../../core/services/activity-center';
import { IpBillRow } from '../models/ip-bill.model';
import { IpBillsHttpService } from '../services/ip-bills-http.service';
import { IpBillActions } from './ip-bill.actions';
import { selectIpFilters } from './ip-bill.selectors';

const message = (e: unknown, fallback: string) => (e as { message?: string })?.message || fallback;

@Injectable()
export class IpBillEffects {
  private readonly actions$ = inject(Actions);
  private readonly store = inject(Store);
  private readonly api = inject(IpBillsHttpService);

  searchChanged$ = createEffect(() =>
    this.actions$.pipe(
      ofType(IpBillActions.searchChanged),
      map(({ term }) => term.trim()),
      debounceTime(350),
      distinctUntilChanged(),
      map(term => IpBillActions.loadBills({ filters: { search: term, page: 1 } }))
    )
  );

  load$ = createEffect(() =>
    this.actions$.pipe(
      ofType(IpBillActions.loadBills, IpBillActions.refreshBills),
      withLatestFrom(this.store.select(selectIpFilters)),
      switchMap(([, filters]) =>
        this.api.getBills(filters).pipe(
          map(response => IpBillActions.loadBillsSuccess({ response })),
          catchError(e => of(IpBillActions.loadBillsFailure({ error: message(e, 'IP bills could not be loaded.') })))
        )
      )
    )
  );

  loadOne$ = createEffect(() =>
    this.actions$.pipe(
      ofType(IpBillActions.loadBill),
      switchMap(({ apiId, calculate }) =>
        (calculate
          ? this.api.getById(apiId).pipe(switchMap(bill => bill.stay === 'Admitted' ? this.api.calculate(apiId).pipe(catchError(() => of(bill))) : of(bill)))
          : this.api.getById(apiId)).pipe(
          map(bill => IpBillActions.loadBillSuccess({ bill })),
          catchError(e => of(IpBillActions.loadBillFailure({ error: message(e, 'The IP bill could not be loaded.') })))
        )
      )
    )
  );

  private save(call: Observable<IpBillRow>, text: string, failure: string) {
    return call.pipe(
      map(bill => IpBillActions.saveSuccess({ bill, text })),
      catchError(e => of(IpBillActions.saveFailure({ error: (e as { message?: string })?.message ? `${failure} ${(e as { message: string }).message}` : failure })))
    );
  }

  addCharge$ = createEffect(() => this.actions$.pipe(ofType(IpBillActions.addCharge),
    concatMap(({ apiId, body }) => this.save(this.api.addCharge(apiId, body), `"${body.description}" added to the bill.`, `"${body.description}" was not added to the bill.`))));
  quantity$ = createEffect(() => this.actions$.pipe(ofType(IpBillActions.changeQuantity),
    exhaustMap(({ apiId, chargeId, quantity }) => this.save(this.api.updateQuantity(apiId, chargeId, quantity), 'Quantity updated.', 'The quantity could not be changed.'))));
  remove$ = createEffect(() => this.actions$.pipe(ofType(IpBillActions.removeCharge),
    exhaustMap(({ apiId, chargeId }) => this.save(this.api.removeCharge(apiId, chargeId), 'Service removed from the bill.', 'The service could not be removed.'))));
  payment$ = createEffect(() => this.actions$.pipe(ofType(IpBillActions.addPayment),
    exhaustMap(({ apiId, body }) => this.save(this.api.addPayment(apiId, body), 'Payment recorded.', 'The payment could not be saved.'))));
  discharge$ = createEffect(() => this.actions$.pipe(ofType(IpBillActions.discharge),
    exhaustMap(({ apiId }) => this.save(this.api.discharge(apiId), 'Patient discharged. The bed needs cleaning.', 'The patient could not be discharged.'))));

  saved$ = createEffect(() =>
    this.actions$.pipe(
      ofType(IpBillActions.saveSuccess),
      tap(({ bill, text }) => { activityCenter.push('IP billing', `${bill.number} · ${text}`); ui.toast(text, 'success'); }),
      map(() => IpBillActions.refreshBills())
    )
  );

  failed$ = createEffect(
    () => this.actions$.pipe(ofType(IpBillActions.saveFailure), map(({ error }) => ui.toast(error, 'error'))),
    { dispatch: false }
  );
}
