import { createActionGroup, emptyProps, props } from '@ngrx/store';
import { AddOpLine, CollectPayment, CreateOpInvoice, OpHistory, OpInvoiceRow, OpListFilter, OpListResponse } from '../models/op-invoice.model';

export const OpInvoiceActions = createActionGroup({
  source: 'OP Invoices',
  events: {
    'Load Invoices': props<{ filters?: Partial<OpListFilter> }>(),
    'Load Invoices Success': props<{ response: OpListResponse }>(),
    'Load Invoices Failure': props<{ error: string }>(),
    'Search Changed': props<{ term: string }>(),
    'Reset Filters': emptyProps(),
    'Refresh Invoices': emptyProps(),

    'Load Invoice': props<{ apiId: string }>(),
    'Load Invoice Success': props<{ invoice: OpInvoiceRow }>(),
    'Load Invoice Failure': props<{ error: string }>(),
    'Load History': props<{ apiId: string }>(),
    'Load History Success': props<{ history: OpHistory }>(),
    'Load History Failure': props<{ error: string }>(),
    'Clear Current': emptyProps(),

    'Create Invoice': props<{ body: CreateOpInvoice }>(),
    'Collect Payment': props<{ apiId: string; body: CollectPayment }>(),
    'Add Lines': props<{ apiId: string; lines: AddOpLine[] }>(),
    'Add Lines Success': props<{ invoice: OpInvoiceRow }>(),
    'Create Success': props<{ invoice: OpInvoiceRow }>(),
    'Collect Success': props<{ invoice: OpInvoiceRow }>(),
    'Save Failure': props<{ error: string }>(),
    'Reset Save Status': emptyProps(),
  },
});
