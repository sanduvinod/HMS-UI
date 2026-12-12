import { Injectable, inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { Store } from '@ngrx/store';
import { catchError, debounceTime, distinctUntilChanged, exhaustMap, map, of, switchMap, tap, withLatestFrom } from 'rxjs';
import { ui } from '../../../core/services/api-session';
import { activityCenter } from '../../../core/services/activity-center';
import { InvoiceStore } from '../invoice-store';
import { OpInvoicesHttpService } from '../services/op-invoices-http.service';
import { OpInvoiceActions } from './op-invoice.actions';
import { selectOpFilters } from './op-invoice.selectors';

export const OP_SEARCH_DEBOUNCE_MS = 350;
const message = (e: unknown, fallback: string) => (e as { message?: string })?.message || fallback;

@Injectable()
export class OpInvoiceEffects {
  private readonly actions$ = inject(Actions);
  private readonly store = inject(Store);
  private readonly api = inject(OpInvoicesHttpService);
  private readonly legacy = inject(InvoiceStore);

  searchChanged$ = createEffect(() =>
    this.actions$.pipe(
      ofType(OpInvoiceActions.searchChanged),
      map(({ term }) => term.trim()),
      debounceTime(OP_SEARCH_DEBOUNCE_MS),
      distinctUntilChanged(),
      map(term => OpInvoiceActions.loadInvoices({ filters: { search: term, page: 1 } }))
    )
  );

  load$ = createEffect(() =>
    this.actions$.pipe(
      ofType(OpInvoiceActions.loadInvoices, OpInvoiceActions.refreshInvoices),
      withLatestFrom(this.store.select(selectOpFilters)),
      switchMap(([, filters]) =>
        this.api.getInvoices(filters).pipe(
          map(response => OpInvoiceActions.loadInvoicesSuccess({ response })),
          catchError(e => of(OpInvoiceActions.loadInvoicesFailure({ error: message(e, 'OP invoices could not be loaded.') })))
        )
      )
    )
  );

  loadOne$ = createEffect(() =>
    this.actions$.pipe(
      ofType(OpInvoiceActions.loadInvoice),
      switchMap(({ apiId }) =>
        this.api.getById(apiId).pipe(
          map(invoice => OpInvoiceActions.loadInvoiceSuccess({ invoice })),
          catchError(e => of(OpInvoiceActions.loadInvoiceFailure({ error: message(e, 'The invoice could not be loaded.') })))
        )
      )
    )
  );

  loadHistory$ = createEffect(() =>
    this.actions$.pipe(
      ofType(OpInvoiceActions.loadHistory),
      switchMap(({ apiId }) =>
        this.api.getHistory(apiId).pipe(
          map(history => OpInvoiceActions.loadHistorySuccess({ history })),
          catchError(e => of(OpInvoiceActions.loadHistoryFailure({ error: message(e, 'The history could not be loaded.') })))
        )
      )
    )
  );

  create$ = createEffect(() =>
    this.actions$.pipe(
      ofType(OpInvoiceActions.createInvoice),
      exhaustMap(({ body }) =>
        this.api.create(body).pipe(
          map(invoice => OpInvoiceActions.createSuccess({ invoice })),
          catchError(e => of(OpInvoiceActions.saveFailure({ error: message(e, 'The invoice could not be saved.') })))
        )
      )
    )
  );

  collect$ = createEffect(() =>
    this.actions$.pipe(
      ofType(OpInvoiceActions.collectPayment),
      exhaustMap(({ apiId, body }) =>
        this.api.collect(apiId, body).pipe(
          map(invoice => OpInvoiceActions.collectSuccess({ invoice })),
          catchError(e => of(OpInvoiceActions.saveFailure({ error: message(e, 'The payment could not be saved.') })))
        )
      )
    )
  );

  addLines$ = createEffect(() =>
    this.actions$.pipe(
      ofType(OpInvoiceActions.addLines),
      exhaustMap(({ apiId, lines }) =>
        this.api.addLines(apiId, lines).pipe(
          map(invoice => OpInvoiceActions.addLinesSuccess({ invoice })),
          catchError(e => of(OpInvoiceActions.saveFailure({ error: message(e, 'The services could not be added.') })))
        )
      )
    )
  );

  saved$ = createEffect(() =>
    this.actions$.pipe(
      ofType(OpInvoiceActions.createSuccess, OpInvoiceActions.collectSuccess, OpInvoiceActions.addLinesSuccess),
      tap(a => {
        const text = a.type === OpInvoiceActions.createSuccess.type ? `${a.invoice.number} saved.`
          : a.type === OpInvoiceActions.addLinesSuccess.type ? `Services added to ${a.invoice.number}.` : `Payment recorded on ${a.invoice.number}.`;
        activityCenter.push('OP billing', text);
        ui.toast(text);
        const legacy = this.legacy as InvoiceStore & { load?: () => Promise<void> };
        if (typeof legacy.load === 'function') void legacy.load();
      }),
      map(() => OpInvoiceActions.refreshInvoices())
    )
  );

  failed$ = createEffect(
    () => this.actions$.pipe(ofType(OpInvoiceActions.saveFailure), map(({ error }) => ui.toast(error, 'error'))),
    { dispatch: false }
  );
}
