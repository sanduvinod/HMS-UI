import { createFeatureSelector, createSelector } from '@ngrx/store';
import { SettingsState } from './settings.model';
import { settingsFeatureKey } from './settings.reducer';

const f = createFeatureSelector<SettingsState>(settingsFeatureKey);
export const selectRoles = createSelector(f, s => s.roles);
export const selectReferrals = createSelector(f, s => s.referrals);
export const selectAuthorities = createSelector(f, s => s.authorities);
export const selectPermissions = createSelector(f, s => s.permissions);
export const selectProfile = createSelector(f, s => s.profile);
export const selectProfileLoading = createSelector(f, s => s.profileLoading);
export const selectSettingsSaving = createSelector(f, s => s.saving);
export const selectHistoryTarget = createSelector(f, s => s.historyTarget);
export const selectHistory = createSelector(f, s => s.history);
export const selectHistoryLoading = createSelector(f, s => s.historyLoading);
export const selectHistoryError = createSelector(f, s => s.historyError);
