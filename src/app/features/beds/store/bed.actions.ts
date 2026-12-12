import { createActionGroup, emptyProps, props } from '@ngrx/store';
import { BedHistory, BedListFilter, BedListResponse, BedRow, CreateBedForm, WardRow } from '../models/bed.model';

export const BedActions = createActionGroup({
  source: 'Beds',
  events: {
    'Load Beds': props<{ filters?: Partial<BedListFilter> }>(),
    'Load Beds Success': props<{ response: BedListResponse }>(),
    'Load Beds Failure': props<{ error: string }>(),
    'Search Changed': props<{ term: string }>(),
    'Reset Filters': emptyProps(),
    'Refresh Beds': emptyProps(),

    'Load Wards': emptyProps(),
    'Load Wards Success': props<{ wards: WardRow[] }>(),

    'Create Bed': props<{ form: CreateBedForm }>(),
    'Change Status': props<{ id: string; status: string; bed: string }>(),
    'Transfer': props<{ admissionId: string; newBedId: string; reason: string; from: string; to: string }>(),
    'Save Success': props<{ text: string }>(),
    'Save Failure': props<{ error: string }>(),

    'Load Available': emptyProps(),
    'Load Available Success': props<{ beds: BedRow[] }>(),

    'Load History': props<{ apiId: string }>(),
    'Load History Success': props<{ history: BedHistory }>(),
    'Load History Failure': props<{ error: string }>(),
    'Clear History': emptyProps(),
  },
});
