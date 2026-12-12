import { createActionGroup, emptyProps, props } from '@ngrx/store';
import { ReceiveRequest, StockFilter, StockPage, StockRow } from './stock.model';

export const StockActions = createActionGroup({
  source: 'Pharmacy Stock',
  events: {
    'Load': props<{ filters?: Partial<StockFilter> }>(),
    'Load Success': props<{ page: StockPage }>(),
    'Load Failure': props<{ error: string }>(),
    'Search Changed': props<{ term: string }>(),
    'Refresh': emptyProps(),
    'Reset Filters': emptyProps(),
    'Load Recent': emptyProps(),
    'Load Recent Success': props<{ items: StockRow[] }>(),

    'Receive': props<{ request: ReceiveRequest }>(),
    'Receive Success': emptyProps(),
    'Receive Failure': props<{ error: string }>(),
  },
});
