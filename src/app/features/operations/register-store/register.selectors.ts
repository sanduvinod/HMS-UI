import { createFeatureSelector, createSelector } from '@ngrx/store';
import { registerFeatureKey } from './register.reducer';
import { RegModule, RegState } from './register.model';

const selectRegisters = createFeatureSelector<RegState>(registerFeatureKey);

const cache = new Map<RegModule, ReturnType<typeof build>>();
const build = (m: RegModule) => createSelector(selectRegisters, s => s[m]);
export const selectRegister = (m: RegModule) => {
  let sel = cache.get(m);
  if (!sel) { sel = build(m); cache.set(m, sel); }
  return sel;
};
