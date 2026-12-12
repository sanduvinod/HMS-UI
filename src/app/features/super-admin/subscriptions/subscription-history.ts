import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnInit,
  inject,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  FormBuilder,
  FormsModule,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Select } from 'primeng/select';
import { FloatLabel } from 'primeng/floatlabel';
import { InputText } from 'primeng/inputtext';
import { Textarea } from 'primeng/textarea';
import { DatePicker } from 'primeng/datepicker';
import { ProgressSpinner } from 'primeng/progressspinner';
import {
  SuperAdminService,
  HospitalItem,
  SubscriptionPlanItem,
  SubscriptionHistoryItem,
  AssignSubscriptionPayload,
  ExtendSubscriptionPayload,
} from '../../../core/services/super-admin.service';
import { errorMessage, ui } from '../../../core/services/api-session';
import { Toast } from '../../../shared/toast/toast';
import { exportToCsv } from '../../../shared/export-csv';
import { Column, DataTable, HmsCell } from '../../../shared/ui/data-table';
import { FilterBar } from '../../../shared/ui/filter-bar';
import { Kpi, KpiGrid } from '../../../shared/ui/kpi-grid';
import { StateBlock } from '../../../shared/ui/state-block';

@Component({
  selector: 'app-subscription-history',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    Select,
    FloatLabel,
    InputText,
    Textarea,
    DatePicker,
    ProgressSpinner,
    Toast,
    DataTable,
    HmsCell,
    FilterBar,
    KpiGrid,
    StateBlock,
  ],
  templateUrl: './subscription-history.html',
  styleUrl: './subscription-history.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SubscriptionHistory implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly superAdmin = inject(SuperAdminService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly route = inject(ActivatedRoute);

  readonly columns: Column[] = [
    { field: 'createdAtUtc', header: 'Recorded', sortable: true },
    { field: 'hospitalId', header: 'Hospital', sortable: true },
    { field: 'planName', header: 'Plan & Action', sortable: true },
    { field: 'fromDate', header: 'Validity Period', sortable: true },
    { field: 'amountPaid', header: 'Payment & Method', sortable: true },
    { field: 'changedBy', header: 'Updated By & Notes', sortable: true },
  ];

  get kpis(): Kpi[] {
    return [
      { label: 'Ledger Transactions', value: this.filteredHistory.length, caption: `${this.hospitals.length} hospitals`, icon: 'pi-list', tone: 'teal' },
      { label: 'Filtered Revenue', value: this.totalCollectedAmount, caption: 'Recorded', prefix: '₹', icon: 'pi-wallet', tone: 'blue' },
      { label: 'Grace Extensions', value: this.extensionEntriesCount, caption: 'Audit trail entries', icon: 'pi-clock', tone: 'coral' },
    ];
  }

  private readonly standardPaymentMethods = [
    'Bank Transfer',
    'UPI',
    'Credit / Debit Card',
    'Cheque',
    'Cash',
    'Offline Adjustment',
  ];

  paymentMethodOptions: { label: string; value: string }[] = this.standardPaymentMethods.map((m) => ({
    label: m,
    value: m,
  }));

  actionFilterOptions: { label: string; value: string }[] = [{ label: 'All Actions', value: '' }];

  loading = true;
  saving = false;
  submittedAssign = false;
  submittedExtend = false;
  error = '';
  notice = '';

  hospitals: HospitalItem[] = [];
  plans: SubscriptionPlanItem[] = [];
  history: SubscriptionHistoryItem[] = [];

  selectedHospitalId = '';
  actionFilter = '';
  searchQuery = '';
  filteredHistory: SubscriptionHistoryItem[] = [];

  get selectedHospital(): HospitalItem | undefined {
    return this.hospitals.find((h) => h.id === this.selectedHospitalId);
  }

  hospitalFilterOptions: { label: string; value: string }[] = [{ label: 'All Hospitals', value: '' }];
  hospitalSelectOptions: { label: string; value: string }[] = [];
  planSelectOptions: { label: string; value: string }[] = [];

  get totalCollectedAmount(): number {
    return this.filteredHistory.reduce((sum, item) => sum + (item.amountPaid || 0), 0);
  }

  get extensionEntriesCount(): number {
    return this.filteredHistory.filter((item) =>
      item.actionType.toLowerCase().includes('extend')
    ).length;
  }

  showAssignModal = false;
  assignError = '';
  readonly assignReactiveForm = this.fb.nonNullable.group({
    hospitalId: ['', Validators.required],
    planId: ['', Validators.required],
    startDate: ['', Validators.required],
    endDate: ['', Validators.required],
    amountPaid: [0, [Validators.required, Validators.min(0)]],
    paymentMethod: ['Bank Transfer', Validators.required],
    paymentReference: [''],
    paymentReceiptUrl: [''],
    notes: [''],
  });

  get assignHospitalId(): string {
    return this.assignReactiveForm.controls.hospitalId.value;
  }
  set assignHospitalId(v: string) {
    this.assignReactiveForm.controls.hospitalId.setValue(v ?? '');
  }

  private readonly assignBridge: AssignSubscriptionPayload = (() => {
    const comp = this;
    const c = () => comp.assignReactiveForm.controls;
    return {
      get planId() { return c().planId.value; },
      set planId(v: string) { c().planId.setValue(v ?? ''); },
      get startDate() { return c().startDate.value; },
      set startDate(v: string) { c().startDate.setValue(v ?? ''); },
      get endDate() { return c().endDate.value; },
      set endDate(v: string) { c().endDate.setValue(v ?? ''); },
      get amountPaid() { return c().amountPaid.value; },
      set amountPaid(v: number) { c().amountPaid.setValue(Number(v ?? 0)); },
      get paymentMethod() { return c().paymentMethod.value; },
      set paymentMethod(v: string) { c().paymentMethod.setValue(v ?? 'Bank Transfer'); },
      get paymentReference() { return c().paymentReference.value; },
      set paymentReference(v: string | undefined) { c().paymentReference.setValue(v ?? ''); },
      get paymentReceiptUrl() { return c().paymentReceiptUrl.value; },
      set paymentReceiptUrl(v: string | undefined) { c().paymentReceiptUrl.setValue(v ?? ''); },
      get notes() { return c().notes.value; },
      set notes(v: string | undefined) { c().notes.setValue(v ?? ''); },
    };
  })();

  get assignForm(): AssignSubscriptionPayload {
    return this.assignBridge;
  }
  set assignForm(v: AssignSubscriptionPayload) {
    this.assignReactiveForm.patchValue({
      planId: v?.planId ?? '',
      startDate: v?.startDate ?? '',
      endDate: v?.endDate ?? '',
      amountPaid: Number(v?.amountPaid ?? 0),
      paymentMethod: v?.paymentMethod ?? 'Bank Transfer',
      paymentReference: v?.paymentReference ?? '',
      paymentReceiptUrl: v?.paymentReceiptUrl ?? '',
      notes: v?.notes ?? '',
    });
  }

  showExtendModal = false;
  extendError = '';
  readonly extendReactiveForm = this.fb.nonNullable.group({
    hospitalId: ['', Validators.required],
    newEndDate: ['', Validators.required],
    reason: ['', Validators.required],
    amountPaid: [0, Validators.min(0)],
    paymentMethod: ['Offline Adjustment'],
    paymentReference: [''],
    paymentReceiptUrl: [''],
  });

  get extendHospitalId(): string {
    return this.extendReactiveForm.controls.hospitalId.value;
  }
  set extendHospitalId(v: string) {
    this.extendReactiveForm.controls.hospitalId.setValue(v ?? '');
  }

  private readonly extendBridge: ExtendSubscriptionPayload = (() => {
    const comp = this;
    const c = () => comp.extendReactiveForm.controls;
    return {
      get newEndDate() { return c().newEndDate.value; },
      set newEndDate(v: string) { c().newEndDate.setValue(v ?? ''); },
      get reason() { return c().reason.value; },
      set reason(v: string) { c().reason.setValue(v ?? ''); },
      get amountPaid() { return c().amountPaid.value; },
      set amountPaid(v: number | undefined) { c().amountPaid.setValue(Number(v ?? 0)); },
      get paymentMethod() { return c().paymentMethod.value; },
      set paymentMethod(v: string | undefined) { c().paymentMethod.setValue(v ?? 'Offline Adjustment'); },
      get paymentReference() { return c().paymentReference.value; },
      set paymentReference(v: string | undefined) { c().paymentReference.setValue(v ?? ''); },
      get paymentReceiptUrl() { return c().paymentReceiptUrl.value; },
      set paymentReceiptUrl(v: string | undefined) { c().paymentReceiptUrl.setValue(v ?? ''); },
    };
  })();

  get extendForm(): ExtendSubscriptionPayload {
    return this.extendBridge;
  }
  set extendForm(v: ExtendSubscriptionPayload) {
    this.extendReactiveForm.patchValue({
      newEndDate: v?.newEndDate ?? '',
      reason: v?.reason ?? '',
      amountPaid: Number(v?.amountPaid ?? 0),
      paymentMethod: v?.paymentMethod ?? 'Offline Adjustment',
      paymentReference: v?.paymentReference ?? '',
      paymentReceiptUrl: v?.paymentReceiptUrl ?? '',
    });
  }

  applyFilters(): void {
    const q = this.searchQuery.trim().toLowerCase();
    const act = this.actionFilter.trim().toLowerCase();
    this.filteredHistory = this.history.filter((h) => {
      const matchHosp =
        !this.selectedHospitalId || h.hospitalId === this.selectedHospitalId;
      const matchAction =
        !act || h.actionType.toLowerCase().includes(act);
      const hospName = this.getHospitalName(h.hospitalId).toLowerCase();
      const matchSearch =
        !q ||
        hospName.includes(q) ||
        h.planName.toLowerCase().includes(q) ||
        h.actionType.toLowerCase().includes(q) ||
        h.changedBy.toLowerCase().includes(q) ||
        (h.paymentReference && h.paymentReference.toLowerCase().includes(q)) ||
        (h.notes && h.notes.toLowerCase().includes(q));
      return matchHosp && matchAction && matchSearch;
    });
    this.cdr.markForCheck();
  }

  resetFilters(): void {
    this.searchQuery = '';
    this.actionFilter = '';
    this.selectedHospitalId = '';
    void this.loadAll();
  }

  exportCsv(): void {
    exportToCsv(
      'subscription-ledger',
      this.filteredHistory.map((h, idx) => ({
        '#': idx + 1,
        'Recorded Date': this.formatDateTime(h.createdAtUtc),
        Hospital: this.getHospitalName(h.hospitalId),
        Plan: h.planName,
        Action: h.actionType,
        'From Date': this.formatDate(h.fromDate),
        'To Date': this.formatDate(h.toDate),
        'Amount Paid': h.amountPaid,
        'Payment Method': h.paymentMethod,
        Reference: h.paymentReference || '—',
        'Changed By': h.changedBy,
        Notes: h.notes || '—',
      }))
    );
  }

  openRenewModal(hospital: HospitalItem): void {
    this.openAssignModal(hospital.id);
  }

  openChangePlanModal(hospital: HospitalItem): void {
    this.openAssignModal(hospital.id);
  }

  openGracePeriodModal(hospital: HospitalItem): void {
    this.openExtendModal(hospital.id);
  }

  async ngOnInit(): Promise<void> {
    this.route.queryParamMap.subscribe((params) => {
      const qHospitalId = params.get('hospitalId');
      if (qHospitalId) {
        this.selectedHospitalId = qHospitalId;
      }
    });
    await this.loadAll();
  }

  async loadAll(): Promise<void> {
    this.loading = true;
    this.error = '';
    this.cdr.markForCheck();
    ui.redraw();
    try {
      const [hospitalsData, plansData, historyData] = await Promise.all([
        this.superAdmin.getHospitals(),
        this.superAdmin.getSubscriptionPlans(),
        this.superAdmin.getGlobalSubscriptionHistory(
          this.selectedHospitalId || undefined
        ),
      ]);
      this.hospitals = hospitalsData || [];
      this.plans = plansData || [];
      this.history = historyData || [];
      this.rebuildDropdownOptions();
      this.applyFilters();
    } catch (e) {
      this.error = errorMessage(e);
    } finally {
      this.loading = false;
      this.cdr.markForCheck();
      ui.redraw();
    }
  }

  private rebuildDropdownOptions(): void {
    this.hospitalSelectOptions = this.hospitals.map((h) => ({
      label: `${h.name} (${h.code})`,
      value: h.id,
    }));
    this.hospitalFilterOptions = [{ label: 'All Hospitals', value: '' }, ...this.hospitalSelectOptions];
    this.planSelectOptions = this.plans.map((p) => ({
      label: `${p.name} · ${this.formatCurrency(p.price)} / ${p.billingCycle}`,
      value: p.id,
    }));
    const methods = Array.from(
      new Set([...this.standardPaymentMethods, ...this.history.map((h) => h.paymentMethod).filter(Boolean)])
    );
    this.paymentMethodOptions = methods.map((m) => ({ label: m, value: m }));
    const actions = Array.from(new Set(this.history.map((h) => h.actionType).filter(Boolean)));
    this.actionFilterOptions = [{ label: 'All Actions', value: '' }, ...actions.map((a) => ({ label: a, value: a }))];
  }

  async onHospitalFilterChange(): Promise<void> {
    await this.loadAll();
  }

  openAssignModal(hospitalId?: string): void {
    this.submittedAssign = false;
    const targetHospital = hospitalId || this.selectedHospitalId || '';
    const defaults = this.emptyAssignForm();
    this.assignReactiveForm.reset({
      hospitalId: targetHospital,
      planId: defaults.planId,
      startDate: defaults.startDate,
      endDate: defaults.endDate,
      amountPaid: defaults.amountPaid,
      paymentMethod: defaults.paymentMethod,
      paymentReference: defaults.paymentReference ?? '',
      paymentReceiptUrl: defaults.paymentReceiptUrl ?? '',
      notes: defaults.notes ?? '',
    });
    this.assignError = '';
    this.showAssignModal = true;
    this.cdr.markForCheck();
  }

  closeAssignModal(): void {
    this.showAssignModal = false;
    this.assignError = '';
    this.submittedAssign = false;
    this.cdr.markForCheck();
  }

  onAssignPlanChange(): void {
    const planId = this.assignReactiveForm.controls.planId.value;
    const selected = this.plans.find((p) => p.id === planId);
    if (selected) {
      this.assignReactiveForm.controls.amountPaid.setValue(selected.price);
      const startStr = this.assignReactiveForm.controls.startDate.value;
      if (startStr) {
        const end = new Date(startStr);
        const cycle = (selected.billingCycle || '').toLowerCase();
        if (cycle.includes('demo') || cycle.includes('trial')) end.setDate(end.getDate() + 14);
        else if (cycle.includes('half') || cycle.includes('6')) end.setMonth(end.getMonth() + 6);
        else if (cycle.includes('quarter') || cycle.includes('3')) end.setMonth(end.getMonth() + 3);
        else if (cycle.includes('month')) end.setMonth(end.getMonth() + 1);
        else end.setFullYear(end.getFullYear() + 1);
        this.assignReactiveForm.controls.endDate.setValue(end.toISOString().split('T')[0]);
      }
    }
  }

  async submitAssign(): Promise<void> {
    this.submittedAssign = true;
    this.assignError = '';
    this.assignReactiveForm.markAllAsTouched();
    const v = this.assignReactiveForm.getRawValue();

    if (!v.hospitalId) {
      this.assignError = 'Please select a hospital.';
      return;
    }
    if (!v.planId) {
      this.assignError = 'Please select a subscription plan.';
      return;
    }
    if (!v.startDate || !v.endDate) {
      this.assignError = 'Start date and end date are required.';
      return;
    }
    if (new Date(v.endDate) <= new Date(v.startDate)) {
      this.assignError = 'End date must be after start date.';
      return;
    }
    if (Number(v.amountPaid) < 0) {
      this.assignError = 'Amount paid cannot be negative.';
      return;
    }
    if (!v.paymentMethod) {
      this.assignError = 'Payment method is required.';
      return;
    }

    this.saving = true;
    this.cdr.markForCheck();
    try {
      await this.superAdmin.assignSubscription(v.hospitalId, {
        planId: v.planId,
        startDate: v.startDate,
        endDate: v.endDate,
        amountPaid: Number(v.amountPaid),
        paymentMethod: v.paymentMethod,
        paymentReference: v.paymentReference?.trim() || undefined,
        paymentReceiptUrl: v.paymentReceiptUrl?.trim() || undefined,
        notes: v.notes?.trim() || undefined,
      });
      this.closeAssignModal();
      this.notice = 'Subscription plan assigned / renewed successfully.';
      await this.loadAll();
    } catch (e) {
      this.assignError = errorMessage(e);
    } finally {
      this.saving = false;
      this.cdr.markForCheck();
    }
  }

  openExtendModal(hospitalId?: string): void {
    this.submittedExtend = false;
    this.extendReactiveForm.reset({
      hospitalId: hospitalId || this.selectedHospitalId || '',
      newEndDate: '',
      reason: '',
      amountPaid: null as unknown as number,
      paymentMethod: '',
      paymentReference: '',
      paymentReceiptUrl: '',
    });
    this.extendError = '';
    this.showExtendModal = true;
    this.cdr.markForCheck();
  }

  closeExtendModal(): void {
    this.showExtendModal = false;
    this.extendError = '';
    this.submittedExtend = false;
    this.cdr.markForCheck();
  }

  async submitExtend(): Promise<void> {
    this.submittedExtend = true;
    this.extendError = '';
    this.extendReactiveForm.markAllAsTouched();
    const v = this.extendReactiveForm.getRawValue();

    if (!v.hospitalId) {
      this.extendError = 'Please select a hospital.';
      return;
    }
    if (!v.newEndDate) {
      this.extendError = 'New expiration date is required.';
      return;
    }
    if (!v.reason.trim()) {
      this.extendError =
        'Extension reason is mandatory for audit trail compliance.';
      return;
    }

    this.saving = true;
    this.cdr.markForCheck();
    try {
      await this.superAdmin.extendSubscriptionDate(v.hospitalId, {
        newEndDate: v.newEndDate,
        reason: v.reason.trim(),
        amountPaid: Number(v.amountPaid || 0),
        paymentMethod: v.paymentMethod || undefined,
        paymentReference: v.paymentReference?.trim() || undefined,
        paymentReceiptUrl: v.paymentReceiptUrl?.trim() || undefined,
      });
      this.closeExtendModal();
      this.notice = 'Subscription date extended successfully.';
      await this.loadAll();
    } catch (e) {
      this.extendError = errorMessage(e);
    } finally {
      this.saving = false;
      this.cdr.markForCheck();
    }
  }

  getHospitalName(hospitalId: string): string {
    const found = this.hospitals.find((h) => h.id === hospitalId);
    return found ? `${found.name} (${found.code})` : hospitalId;
  }

  getHospitalTitle(hospitalId: string): string {
    return this.hospitals.find((h) => h.id === hospitalId)?.name || hospitalId;
  }

  getHospitalCode(hospitalId: string): string {
    return this.hospitals.find((h) => h.id === hospitalId)?.code || '';
  }

  formatCurrency(amount: number): string {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(amount);
  }

  formatDate(isoString?: string | null): string {
    if (!isoString) return '—';
    return new Date(isoString).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }

  formatDateTime(isoString?: string | null): string {
    if (!isoString) return '—';
    return new Date(isoString).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  private emptyAssignForm(): AssignSubscriptionPayload {
    const now = new Date();
    const oneYearLater = new Date();
    oneYearLater.setFullYear(oneYearLater.getFullYear() + 1);

    return {
      planId: '',
      startDate: now.toISOString().split('T')[0],
      endDate: oneYearLater.toISOString().split('T')[0],
      amountPaid: 0,
      paymentMethod: '',
      paymentReference: '',
      paymentReceiptUrl: '',
      notes: '',
    };
  }
}
