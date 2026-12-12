import { createFeatureSelector } from '@ngrx/store';
import { StockState } from './stock.model';
import { stockFeatureKey } from './stock.reducer';

export const selectStock = createFeatureSelector<StockState>(stockFeatureKey);
