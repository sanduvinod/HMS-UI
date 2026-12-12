import { createActionGroup, emptyProps, props } from '@ngrx/store';
import { CreateHkForm, HkFilter, HkListResponse, HkStaff, HkTask } from '../models/hk.model';

export const HkActions = createActionGroup({
  source: 'Housekeeping',
  events: {
    'Load Tasks': props<{ filters?: Partial<HkFilter> }>(),
    'Load Tasks Success': props<{ response: HkListResponse }>(),
    'Load Tasks Failure': props<{ error: string }>(),
    'Search Changed': props<{ term: string }>(),
    'Reset Filters': emptyProps(),
    'Refresh Tasks': emptyProps(),

    'Load Staff': emptyProps(),
    'Load Staff Success': props<{ staff: HkStaff[] }>(),

    'Select Task': props<{ task: HkTask | null }>(),

    'Create Task': props<{ form: CreateHkForm }>(),
    'Assign Task': props<{ id: string; assigneeId: string | null }>(),
    'Start Task': props<{ id: string }>(),
    'Change Checks': props<{ id: string; checks: boolean[] }>(),
    'Upload Photo': props<{ id: string; kind: 'before' | 'after'; file: File }>(),
    'Remove Photo': props<{ id: string; kind: 'before' | 'after' }>(),
    'Submit Task': props<{ id: string }>(),
    'Review Task': props<{ id: string; approved: boolean; note: string }>(),

    'Task Saved': props<{ task: HkTask; text?: string }>(),
    'Save Failure': props<{ error: string }>(),
  },
});
