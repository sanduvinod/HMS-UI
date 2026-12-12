import { Injectable, inject } from '@angular/core';
import { Benefit, memberBenefit } from '../../features/memberships/membership-model';
import { MembershipStore } from '../../features/memberships/membership-store';
import { localDay } from './hospital-config';

@Injectable({ providedIn: 'root' })
export class MemberBenefit {
  private readonly memberships = inject(MembershipStore);

  benefit(patientId: string, lines: { category: string; amount: number }[]): Benefit {
    return memberBenefit(this.memberships.memberships, patientId, lines, localDay());
  }
}
