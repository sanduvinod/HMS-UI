import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';
import { Membership, Plan } from './membership-model';

@Injectable()
export class MembershipStore {
  private planRows: Plan[] = [];
  private memberRows: Membership[] = [];
  get plans(): Plan[] { return this.planRows; }
  set plans(v: Plan[]) { this.planRows = v; }
  get memberships(): Membership[] { return this.memberRows; }
  set memberships(v: Membership[]) { this.memberRows = v; }
  serverManaged = false;
  readonly changed = new Subject<void>();
  planFromRow(_r: unknown): Plan | null { return null; }
  memberFromRow(_r: unknown): Membership | null { return null; }
  planSaved(_p: Plan): void {}
  enrolled(_m: Membership): void {}
  cancelled(_m: Membership): void {}
}
