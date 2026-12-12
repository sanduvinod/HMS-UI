import { createActionGroup, emptyProps, props } from '@ngrx/store';
import { MemberFilter, MemberPage, PlanFilter, PlanPage } from './membership.model';

export const MembershipActions = createActionGroup({
  source: 'Memberships',
  events: {
    'Load Members': props<{ filters?: Partial<MemberFilter> }>(),
    'Load Members Success': props<{ page: MemberPage }>(),
    'Load Members Failure': props<{ error: string }>(),
    'Members Search Changed': props<{ term: string }>(),
    'Refresh Members': emptyProps(),
    'Reset Member Filters': emptyProps(),

    'Load Plans': props<{ filters?: Partial<PlanFilter> }>(),
    'Load Plans Success': props<{ page: PlanPage }>(),
    'Load Plans Failure': props<{ error: string }>(),
    'Plans Search Changed': props<{ term: string }>(),
    'Refresh Plans': emptyProps(),
    'Reset Plan Filters': emptyProps(),
  },
});
