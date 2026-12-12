import { ApiSession, errorMessage, ui } from '../../core/services/api-session';
import { DEFAULT_PAGE_SIZE, LazyStoreLoader, ListQueryParams, buildQueryPath, unwrapListResponse } from '../../shared/api-format';
import type { ApiPatientStore } from '../patients/patients-api';
import { Membership, Plan } from './membership-model';
import { MembershipStore } from './membership-store';

export interface MembershipPlanDto {
  id: string; name: string; months: number; discountPercent: number; purchaseFee: number; renewalFee: number;
  includesPharmacy: boolean; isActive: boolean; services: string[];
}
export interface PatientMembershipDto {
  id: string; membershipNumber: string; patientId: string; patientName: string; patientUhid: string; membershipPlanId: string; planName: string;
  discountPercent: number; includesPharmacy: boolean; services: string[]; startDate: string; endDate: string; fee: number;
  purchaseType: 'Purchase' | 'Renewal'; renewedFromMembershipId: string | null; renewedFromNumber: string | null; isCancelled: boolean;
}

export class ApiMembershipStore extends MembershipStore {
  private planList: Plan[] = [];
  private memberList: Membership[] = [];
  totalCount = 0;
  page = 1;
  pageSize = DEFAULT_PAGE_SIZE;
  private readonly loader: LazyStoreLoader<ListQueryParams>;

  constructor(private api: ApiSession, private patients: ApiPatientStore) {
    super();
    this.serverManaged = true;
    this.loader = new LazyStoreLoader(
      cb => api.onSignedIn(cb),
      params => this.fetchPage(params),
      () => { this.planList = []; this.memberList = []; this.totalCount = 0; this.page = 1; },
    );
  }

  override get plans(): Plan[] {
    if (this.api.ready && !this.loader.isLoaded) void this.loader.ensure();
    return this.planList ?? [];
  }
  override set plans(v: Plan[]) { this.planList = v; }
  override get memberships(): Membership[] {
    if (this.api.ready && !this.loader.isLoaded) void this.loader.ensure();
    return this.memberList ?? [];
  }
  override set memberships(v: Membership[]) { this.memberList = v; }

  override planFromRow(r: unknown): Plan {
    const d = r as MembershipPlanDto;
    return this.planList.find(p => p.apiId === d.id) ?? this.planFromDto(d, d.id);
  }
  override memberFromRow(r: unknown): Membership { return this.memberFromDto(r as PatientMembershipDto); }

  load(params?: ListQueryParams): Promise<void> {
    return this.loader.load(params);
  }

  private async fetchPage(params?: ListQueryParams) {
    if (!this.api.can('memberships.read', 'billing.create', 'pharmacy.dispense', 'admissions.charges.add')) {
      this.planList = []; this.memberList = []; this.totalCount = 0; return;
    }
    await this.patients.ready;
    const page = params?.page ?? this.page;
    const pageSize = params?.pageSize ?? this.pageSize;
    try {
      const [plansRaw, membersRaw] = await Promise.all([
        this.api.request<unknown>('GET', '/memberships/plans'),
        this.api.request<unknown>('GET', buildQueryPath('/memberships', { page, pageSize, ...params })),
      ]);
      const plansRes = unwrapListResponse<MembershipPlanDto>(plansRaw, 1, 200);
      const membersRes = unwrapListResponse<PatientMembershipDto>(membersRaw, page, pageSize);
      this.planList = plansRes.items.map(d => {
        const known = this.planList.find(p => p.apiId === d.id);
        return known ? Object.assign(known, this.planFromDto(d, known.id)) : this.planFromDto(d, d.id);
      });
      this.memberList = membersRes.items.map(d => this.memberFromDto(d));
      this.totalCount = membersRes.totalCount;
      this.page = membersRes.page;
      this.pageSize = membersRes.pageSize;
    } catch (e) {
      ui.toast('Memberships could not be loaded: ' + errorMessage(e));
    }
    ui.redraw();
  }

  private planFromDto(d: MembershipPlanDto, id: string): Plan {
    return {
      apiId: d.id, id, name: d.name, months: d.months, discount: d.discountPercent, purchaseFee: d.purchaseFee, renewalFee: d.renewalFee,
      pharmacy: d.includesPharmacy, active: d.isActive, services: d.services.slice(),
    };
  }

  private memberFromDto(d: PatientMembershipDto): Membership {
    return {
      apiId: d.id, id: d.membershipNumber, planId: this.planList.find(p => p.apiId === d.membershipPlanId)?.id ?? d.membershipPlanId,
      planName: d.planName, discount: d.discountPercent, pharmacy: d.includesPharmacy, services: d.services.slice(),
      patientId: this.patients.visibleIdFor(d.patientId) || d.patientUhid, patientName: d.patientName,
      start: d.startDate, end: d.endDate, cancelled: d.isCancelled, fee: Math.round(d.fee * 100),
      purchaseType: d.purchaseType, renewedFrom: d.renewedFromNumber ?? '',
    };
  }

  private failed(what: string) {
    return (e: unknown) => { ui.toast(what + ' was not saved: ' + errorMessage(e)); void this.load(); this.changed.next(); };
  }

  override planSaved(p: Plan): void {
    const body = {
      name: p.name, months: p.months, discountPercent: p.discount, purchaseFee: p.purchaseFee, renewalFee: p.renewalFee,
      includesPharmacy: p.pharmacy, isActive: p.active, services: p.services ?? [],
    };
    const call = p.apiId
      ? this.api.request<MembershipPlanDto>('PUT', '/memberships/plans/' + p.apiId, body)
      : this.api.request<MembershipPlanDto>('POST', '/memberships/plans', body);
    call.then(saved => Object.assign(p, this.planFromDto(saved, p.id))).catch(this.failed('The plan')).finally(() => { ui.redraw(); this.changed.next(); });
  }

  override enrolled(m: Membership): void {
    const plan = this.planList.find(p => p.id === m.planId);
    const from = m.renewedFrom ? this.memberList.find(x => x.id === m.renewedFrom)?.apiId : undefined;
    this.api.request<PatientMembershipDto>('POST', '/memberships', {
      patientId: this.patients.apiIdFor(m.patientId), membershipPlanId: plan?.apiId, startDate: m.start, renewedFromMembershipId: from ?? null,
      paymentMode: m.paymentMode === 'None' ? null : m.paymentMode ?? null, paymentReference: m.paymentReference || null,
    }).then(saved => Object.assign(m, this.memberFromDto(saved))).catch(this.failed('The membership')).finally(() => { ui.redraw(); this.changed.next(); });
  }

  override cancelled(m: Membership): void {
    if (!m.apiId) return;
    this.api.request<PatientMembershipDto>('POST', '/memberships/' + m.apiId + '/cancel')
      .then(saved => Object.assign(m, this.memberFromDto(saved))).catch(this.failed('Cancelling ' + m.id)).finally(() => { ui.redraw(); this.changed.next(); });
  }
}
