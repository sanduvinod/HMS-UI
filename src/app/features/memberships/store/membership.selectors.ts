import { createFeatureSelector, createSelector } from '@ngrx/store';
import { membershipFeatureKey } from './membership.reducer';
import { MembershipState } from './membership.model';

const selectMembership = createFeatureSelector<MembershipState>(membershipFeatureKey);
export const selectMembers = createSelector(selectMembership, s => s.members);
export const selectPlans = createSelector(selectMembership, s => s.plans);
