import { createActionGroup, emptyProps, props } from '@ngrx/store';
import { HospitalProfileDto } from '../settings-api';
import {
  AuthorityForm, HistoryData, HistoryTarget, PageFilter, PageResult, PermissionInfo, RoleForm, SettingsSlice,
} from './settings.model';

export const SettingsActions = createActionGroup({
  source: 'Settings',
  events: {
    'Load Page': props<{ slice: SettingsSlice; filters?: Partial<PageFilter> }>(),
    'Load Page Success': props<{ slice: SettingsSlice; result: PageResult<never> }>(),
    'Load Page Failure': props<{ slice: SettingsSlice; error: string }>(),
    'Search Changed': props<{ slice: SettingsSlice; term: string }>(),
    'Reset Filters': props<{ slice: SettingsSlice }>(),
    'Refresh Page': props<{ slice: SettingsSlice }>(),

    'Load Permissions': emptyProps(),
    'Load Permissions Success': props<{ permissions: PermissionInfo[] }>(),

    'Save Role': props<{ id: string | null; form: RoleForm }>(),
    'Retire Role': props<{ id: string; name: string }>(),
    'Save Authority': props<{ id: string | null; form: AuthorityForm }>(),
    'Saved': props<{ slice: SettingsSlice; text: string }>(),
    'Save Failure': props<{ error: string }>(),

    'Load Profile': emptyProps(),
    'Load Profile Success': props<{ profile: HospitalProfileDto }>(),
    'Load Profile Failure': props<{ error: string }>(),
    'Save Profile': props<{ body: Partial<HospitalProfileDto> }>(),
    'Profile Saved': props<{ profile: HospitalProfileDto }>(),

    'Open History': props<{ target: HistoryTarget }>(),
    'History Success': props<{ history: HistoryData }>(),
    'History Failure': props<{ error: string }>(),
    'Close History': emptyProps(),
  },
});
