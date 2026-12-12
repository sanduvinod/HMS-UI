import { createActionGroup, emptyProps, props } from '@ngrx/store';
import { AddIpCharge, AddIpPayment, IpBillRow, IpListFilter, IpListResponse } from '../models/ip-bill.model';

export const IpBillActions = createActionGroup({
  source: 'IP Bills',
  events: {
    'Load Bills': props<{ filters?: Partial<IpListFilter> }>(),
    'Load Bills Success': props<{ response: IpListResponse }>(),
    'Load Bills Failure': props<{ error: string }>(),
    'Search Changed': props<{ term: string }>(),
    'Reset Filters': emptyProps(),
    'Refresh Bills': emptyProps(),

    'Load Bill': props<{ apiId: string; calculate: boolean }>(),
    'Load Bill Success': props<{ bill: IpBillRow }>(),
    'Load Bill Failure': props<{ error: string }>(),
    'Clear Current': emptyProps(),

    'Add Charge': props<{ apiId: string; body: AddIpCharge }>(),
    'Change Quantity': props<{ apiId: string; chargeId: string; quantity: number }>(),
    'Remove Charge': props<{ apiId: string; chargeId: string }>(),
    'Add Payment': props<{ apiId: string; body: AddIpPayment }>(),
    'Discharge': props<{ apiId: string }>(),
    'Save Success': props<{ bill: IpBillRow; text: string }>(),
    'Save Failure': props<{ error: string }>(),
  },
});
