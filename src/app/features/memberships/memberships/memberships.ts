import { Dialog } from 'primeng/dialog';
import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Store } from '@ngrx/store';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { DatePicker } from 'primeng/datepicker';
import { Select } from 'primeng/select';
import { FloatLabel } from 'primeng/floatlabel';
import { InputText } from 'primeng/inputtext';
import { Checkbox } from 'primeng/checkbox';
import { ProgressSpinner } from 'primeng/progressspinner';
import { activityCenter } from '../../../core/services/activity-center';
import { Toast } from '../../../shared/toast/toast';
import { ApiSession } from '../../../core/services/api-session';
import { MembershipsBoard } from '../memberships-board/memberships-board';
import { MembershipActions } from '../store/membership.actions';
import { MemberRow, PlanRow } from '../store/membership.model';
import { localDay } from '../../../core/services/hospital-config';
import { askThen } from '../../../shared/confirm';
import { PatientStore } from '../../patients/patient-store';
import { Membership, Plan, anniversary, membershipStatus, periodEnd } from '../membership-model';
import { MembershipStore } from '../membership-store';

import { PageHeader } from '../../../shared/ui/page-header';
import { twoDecimals } from '../../../shared/api-format';
const ALL_SERVICES = ['OP consultation', 'Pharmacy'];
const emptyPlan = (): Plan & { services: string[] } => ({ id: '', name: '', months: 12, discount: 10, purchaseFee: 0, renewalFee: 0, pharmacy: true, active: true, services: [...ALL_SERVICES] });

@Component({
  selector: 'app-memberships',
  imports: [PageHeader, Dialog, FormsModule, ReactiveFormsModule, Toast, DatePicker, Select, FloatLabel, InputText, Checkbox, ProgressSpinner, MembershipsBoard],
  templateUrl: './memberships.html',
  styleUrl: './memberships.css',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class Memberships {
  private readonly fb = inject(FormBuilder);
  private readonly store = inject(Store);
  private readonly session = inject(ApiSession);
  get canSell() { return this.session.can('memberships.sell'); }
  get canManagePlans() { return this.session.can('memberships.plans.manage'); }
  private readonly dataStore = inject(MembershipStore);
  private readonly patientStore = inject(PatientStore);

  constructor() {
    this.dataStore.changed.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe(() => {
      this.store.dispatch(MembershipActions.refreshMembers());
      this.store.dispatch(MembershipActions.refreshPlans());
    });
  }

  get activePlanOptions() { return this.dataStore.plans.filter(p => p.active); }

  editingPlan = '';
  showPlanForm = false;
  showPurchaseForm = false;
  planSubmitted = false;
  enrollSubmitted = false;

  readonly planForm = this.fb.nonNullable.group({
    id: [''],
    name: ['', Validators.required],
    months: [12, [Validators.required, Validators.min(1), Validators.max(60)]],
    discount: [10, [Validators.required, Validators.min(0), Validators.max(100)]],
    purchaseFee: [0, [Validators.required, Validators.min(0)]],
    renewalFee: [0, [Validators.required, Validators.min(0)]],
    pharmacy: [true],
    active: [true],
  });

  readonly enrollForm = this.fb.nonNullable.group({
    patientId: ['', Validators.required],
    planId: ['', Validators.required],
    start: [localDay(), Validators.required],
    payMode: ['Cash'],
    payReference: [''],
  });

  private planServices: string[] = [...ALL_SERVICES];

  private readonly planDraftBridge = (() => {
    const comp = this;
    return {
      get id(): string { return comp.planForm.controls.id.value; },
      set id(v: string) { comp.planForm.controls.id.setValue(v); },
      get name(): string { return comp.planForm.controls.name.value; },
      set name(v: string) { comp.planForm.controls.name.setValue(v); },
      get months(): number { return comp.planForm.controls.months.value; },
      set months(v: number) { comp.planForm.controls.months.setValue(v); },
      get discount(): number { return comp.planForm.controls.discount.value; },
      set discount(v: number) { comp.planForm.controls.discount.setValue(v); },
      get purchaseFee(): number { return comp.planForm.controls.purchaseFee.value; },
      set purchaseFee(v: number) { comp.planForm.controls.purchaseFee.setValue(v); },
      get renewalFee(): number { return comp.planForm.controls.renewalFee.value; },
      set renewalFee(v: number) { comp.planForm.controls.renewalFee.setValue(v); },
      get pharmacy(): boolean { return comp.planForm.controls.pharmacy.value; },
      set pharmacy(v: boolean) { comp.planForm.controls.pharmacy.setValue(v); },
      get active(): boolean { return comp.planForm.controls.active.value; },
      set active(v: boolean) { comp.planForm.controls.active.setValue(v); },
      get services(): string[] { return comp.planServices; },
      set services(v: string[]) { comp.planServices = v; },
    };
  })();

  get planDraft() { return this.planDraftBridge; }
  set planDraft(v: Plan & { services: string[] }) {
    this.planForm.patchValue({
      id: v.id ?? '',
      name: v.name ?? '',
      months: v.months ?? 12,
      discount: v.discount ?? 10,
      purchaseFee: v.purchaseFee ?? 0,
      renewalFee: v.renewalFee ?? 0,
      pharmacy: v.pharmacy ?? true,
      active: v.active ?? true,
    });
    this.planServices = [...(v.services ?? [])];
  }

  get patientId(): string { return this.enrollForm.controls.patientId.value; }
  set patientId(v: string) { this.enrollForm.controls.patientId.setValue(v); }
  get planId(): string { return this.enrollForm.controls.planId.value; }
  set planId(v: string) { this.enrollForm.controls.planId.setValue(v); }
  get start(): string { return this.enrollForm.controls.start.value; }
  set start(v: string) { this.enrollForm.controls.start.setValue(v); }
  get payMode(): string { return this.enrollForm.controls.payMode.value; }
  set payMode(v: string) { this.enrollForm.controls.payMode.setValue(v); }
  get payReference(): string { return this.enrollForm.controls.payReference.value; }
  set payReference(v: string) { this.enrollForm.controls.payReference.setValue(v); }

  includePharmacy = true;
  purchaseFee: number | null = null;
  renewalFee: number | null = null;
  renewedFrom = '';
  error = '';
  notice = '';
  saving = false;

  get patients() { return this.patientStore.list(); }
  get plans(): Plan[] { return this.dataStore.plans; }
  set plans(v: Plan[]) { this.dataStore.plans = v; }
  get memberships(): Membership[] { return this.dataStore.memberships; }
  set memberships(v: Membership[]) { this.dataStore.memberships = v; }
  get selectedPlan() { return this.plans.find(p => p.id === this.planId && p.active); }
  get today() { return localDay(); }
  get purchaseType(): 'Purchase' | 'Renewal' { return this.renewedFrom ? 'Renewal' : 'Purchase'; }
  get payable() { return this.purchaseType === 'Renewal' ? this.renewalFee : this.purchaseFee; }
  status(m: Membership) { return membershipStatus(m, this.today); }
  money(paise: number) { return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(paise / 100); }

  renewRow(row: MemberRow) { const m = this.dataStore.memberFromRow(row); if (m) this.renew(m); }
  cancelRow(row: MemberRow) { const m = this.dataStore.memberFromRow(row); if (m) this.cancel(m); }
  editPlanRow(row: PlanRow) { const p = this.dataStore.planFromRow(row); if (p) this.editPlan(p); }

  choosePlan() {
    const p = this.selectedPlan;
    if (p) { this.purchaseFee = p.purchaseFee; this.renewalFee = p.renewalFee; this.includePharmacy = p.pharmacy; }
  }

  toggleService(service: string, event: Event) {
    const checked = (event.target as HTMLInputElement).checked;
    const current = this.planServices || [];
    this.planServices = checked ? [...new Set([...current, service])] : current.filter(x => x !== service);
  }

  openPlanForm() {
    this.editingPlan = '';
    this.planDraft = emptyPlan();
    this.planSubmitted = false;
    this.error = '';
    this.showPlanForm = true;
  }

  closePlanForm() {
    this.showPlanForm = false;
    this.editingPlan = '';
    this.planDraft = emptyPlan();
    this.planSubmitted = false;
    this.error = '';
  }

  openPurchaseForm() {
    this.newPurchase();
    this.showPurchaseForm = true;
  }

  closePurchaseForm() {
    this.newPurchase();
    this.enrollSubmitted = false;
    this.showPurchaseForm = false;
  }

  editPlan(p: Plan) {
    this.showPlanForm = true;
    this.editingPlan = p.id;
    this.planDraft = { ...p, services: [...(p.services || [])] };
  }

  savePlan() {
    if (this.saving) return;
    this.planSubmitted = true;
    this.planForm.markAllAsTouched();
    this.saving = true;
    try {
      this.error = '';
      const raw = this.planForm.getRawValue();
      const d = { ...raw, services: [...this.planServices] };
      if (!d.name.trim() || !Number.isInteger(Number(d.months)) || d.months < 1 || d.months > 60 || !Number.isFinite(Number(d.discount)) || d.discount < 0 || d.discount > 100
        || [d.purchaseFee, d.renewalFee].some(v => !Number.isFinite(Number(v)) || v < 0 || !twoDecimals(Number(v)))) {
        this.error = 'Enter name, 1–60 months, discount 0–100%, and valid fees.';
        return;
      }
      if (this.plans.some(p => p.id !== this.editingPlan && p.name.toLowerCase() === d.name.trim().toLowerCase())) { this.error = 'Plan name already exists.'; return; }
      const existing = this.editingPlan ? this.plans.find(p => p.id === this.editingPlan) : undefined;
      const plan = { ...d, name: d.name.trim(), id: this.editingPlan || 'PLAN-' + (this.plans.length + 1), apiId: existing?.apiId };
      this.plans = this.editingPlan ? this.plans.map(p => (p.id === plan.id ? plan : p)) : [plan, ...this.plans];
      this.dataStore.planSaved(plan);
      this.planId = plan.id;
      this.choosePlan();
      this.editingPlan = '';
      this.showPlanForm = false;
      this.planDraft = emptyPlan();
      this.planSubmitted = false;
      this.notice = 'Plan saved. Existing memberships keep their purchased benefits.';
      activityCenter.push('Memberships', this.notice);
    } finally {
      this.saving = false;
    }
  }

  newPurchase() {
    this.enrollForm.controls.patientId.enable();
    Object.assign(this, { renewedFrom: '', patientId: '', start: this.today, error: '', notice: '' });
  }

  enroll() {
    if (this.saving) return;
    this.enrollSubmitted = true;
    this.enrollForm.markAllAsTouched();
    this.saving = true;
    this.error = '';
    try {
      const patient = this.patients.find(p => p.id === this.patientId);
      if (!patient) throw new Error('Choose a patient.');
      const plan = this.selectedPlan;
      if ((this.plans.length || this.dataStore.serverManaged) && !plan) throw new Error('Select an active membership plan.');
      const fee = plan ? (this.purchaseType === 'Renewal' ? plan.renewalFee : plan.purchaseFee) : this.payable;
      if (fee === null || !Number.isFinite(fee) || fee < 0 || !twoDecimals(fee)) throw new Error('Enter a valid ' + this.purchaseType.toLowerCase() + ' fee with up to two decimals.');
      if (this.renewedFrom && !this.memberships.some(m => m.id === this.renewedFrom && m.patientId === patient.id)) throw new Error('Select the correct membership to renew.');
      let end = anniversary(this.start);
      if (plan) end = periodEnd(this.start, plan.months);
      if (end <= this.today) throw new Error('This membership period has already ended.');
      if (fee > 0 && !['Cash', 'UPI', 'Card', 'Bank transfer'].includes(this.payMode)) throw new Error('Choose a payment mode.');
      if (fee > 0 && this.payMode !== 'Cash' && !this.payReference.trim()) throw new Error('Enter the transaction reference.');
      if (this.memberships.some(m => !m.cancelled && m.patientId === patient.id && m.planId === plan?.id && m.start < end && this.start < m.end)) {
        throw new Error('This patient already has this plan for the selected period. Different plans may coexist.');
      }
      const membership: Membership = {
        id: 'MEM-' + String(this.memberships.length + 1).padStart(4, '0'), planId: plan?.id, planName: plan?.name || 'Annual care',
        discount: plan?.discount ?? 10, pharmacy: plan?.pharmacy ?? this.includePharmacy, services: [...(plan?.services || [])],
        patientId: patient.id, patientName: patient.name, start: this.start, end, cancelled: false, fee: Math.round(fee * 100),
        purchaseType: this.purchaseType, renewedFrom: this.renewedFrom, paymentMode: fee > 0 ? this.payMode : 'None', paymentReference: fee > 0 ? this.payReference.trim() : '',
      };
      this.memberships = [membership, ...this.memberships];
      this.dataStore.enrolled(membership);
      this.notice = this.purchaseType + ' recorded: ' + this.money(Math.round(fee * 100)) + (fee > 0 ? ' paid by ' + this.payMode + '.' : '.');
      this.enrollSubmitted = false;
      this.showPurchaseForm = false;
      this.enrollForm.controls.patientId.enable();
      this.enrollForm.patchValue({ payMode: 'Cash', payReference: '' });
      activityCenter.push('Memberships', this.notice);
    } catch (e) {
      this.error = (e as Error).message;
    } finally {
      this.saving = false;
    }
  }

  cancel(m: Membership) {
    if (m.cancelled) return;
    askThen('Cancel this membership? Existing invoices will keep their original discount.', () => {
      m.cancelled = true;
      this.dataStore.cancelled(m);
      this.notice = 'Membership cancelled for future bills.';
      activityCenter.push('Memberships', this.notice);
    });
  }

  renew(m: Membership) {
    this.showPurchaseForm = true;
    this.renewedFrom = m.id;
    this.planId = m.planId || '';
    this.choosePlan();
    this.error = '';
    this.patientId = m.patientId;
    this.enrollForm.controls.patientId.disable();
    this.start = m.end > this.today ? m.end : this.today;
    this.notice = 'Review the renewal start date and create the next one-year period.';
  }
}