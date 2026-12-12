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
import { FloatLabel } from 'primeng/floatlabel';
import { InputText } from 'primeng/inputtext';
import { Textarea } from 'primeng/textarea';
import { Select } from 'primeng/select';
import { ProgressSpinner } from 'primeng/progressspinner';
import {
  SuperAdminService,
  SubscriptionPlanItem,
  CreateSubscriptionPlanPayload,
  UpdateSubscriptionPlanPayload,
} from '../../../core/services/super-admin.service';
import { errorMessage, ui } from '../../../core/services/api-session';
import { Toast } from '../../../shared/toast/toast';
import { askThen } from '../../../shared/confirm';
import { exportToCsv } from '../../../shared/export-csv';
import { Column, DataTable, HmsCell } from '../../../shared/ui/data-table';
import { FilterBar } from '../../../shared/ui/filter-bar';
import { Kpi, KpiGrid } from '../../../shared/ui/kpi-grid';
import { StateBlock } from '../../../shared/ui/state-block';

@Component({
  selector: 'app-subscription-plans',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    Toast,
    DataTable,
    HmsCell,
    FilterBar,
    KpiGrid,
    StateBlock,
    FloatLabel,
    InputText,
    Textarea,
    Select,
    ProgressSpinner,
  ],
  templateUrl: './subscription-plans.html',
  styleUrl: './subscription-plans.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SubscriptionPlans implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly superAdmin = inject(SuperAdminService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly route = inject(ActivatedRoute);

  readonly columns: Column[] = [
    { field: 'name', header: 'Plan', sortable: true },
    { field: 'price', header: 'Pricing & Cycle', sortable: true },
    { field: 'maxBeds', header: 'Capacity Quotas', sortable: true },
    { field: 'features', header: 'Included Features' },
    { field: 'activeHospitalsCount', header: 'Tenants', sortable: true },
    { field: 'isActive', header: 'Status', sortable: true },
  ];

  get kpis(): Kpi[] {
    return [
      { label: 'Catalog Plans', value: this.plans.length, caption: 'Configured tiers', icon: 'pi-credit-card', tone: 'teal' },
      { label: 'Active Offerings', value: this.activePlansCount, caption: 'Available to assign', icon: 'pi-check-circle', tone: 'blue' },
      { label: 'Subscribed Tenants', value: this.totalSubscribedHospitals, caption: 'Hospital deployments', icon: 'pi-building', tone: 'coral' },
    ];
  }

  loading = true;
  saving = false;
  submittedCreate = false;
  submittedEdit = false;
  togglingId: string | null = null;
  error = '';
  notice = '';

  searchQuery = '';
  cycleFilter = '';
  statusFilter = '';

  plans: SubscriptionPlanItem[] = [];

  private readonly baseBillingCycles: { label: string; value: string }[] = [
    { label: 'Demo / Trial', value: 'Demo' },
    { label: 'Monthly', value: 'Monthly' },
    { label: '3 Months (Quarterly)', value: 'Quarterly' },
    { label: '6 Months (Half-Yearly)', value: 'Half-Yearly' },
    { label: 'Annual (1 Year)', value: 'Annual' },
  ];

  billingCycleOptions: { label: string; value: string }[] = [...this.baseBillingCycles];
  billingCycleFilterOptions: { label: string; value: string }[] = [
    { label: 'All cycles', value: '' },
    ...this.baseBillingCycles,
  ];

  readonly statusFilterOptions = [
    { label: 'All statuses', value: '' },
    { label: 'Active', value: 'Active' },
    { label: 'Inactive', value: 'Inactive' },
  ];

  showCreateModal = false;
  modalError = '';
  readonly createPlanForm = this.fb.nonNullable.group({
    name: ['', Validators.required],
    code: [''],
    description: [''],
    price: [0, [Validators.required, Validators.min(0)]],
    billingCycle: ['', Validators.required],
    maxBeds: [1, [Validators.required, Validators.min(1)]],
    maxDoctors: [1, [Validators.required, Validators.min(1)]],
    maxUsers: [1, [Validators.required, Validators.min(1)]],
    featuresText: [''],
  });

  private readonly createFormBridge: CreateSubscriptionPlanPayload = (() => {
    const comp = this;
    return {
      get name() { return comp.createPlanForm.controls.name.value; },
      set name(v: string) { comp.createPlanForm.controls.name.setValue(v ?? ''); },
      get code() { return comp.createPlanForm.controls.code.value; },
      set code(v: string | undefined) { comp.createPlanForm.controls.code.setValue(v ?? ''); },
      get description() { return comp.createPlanForm.controls.description.value; },
      set description(v: string | undefined) { comp.createPlanForm.controls.description.setValue(v ?? ''); },
      get price() { return comp.createPlanForm.controls.price.value; },
      set price(v: number) { comp.createPlanForm.controls.price.setValue(Number(v ?? 0)); },
      get billingCycle() { return comp.createPlanForm.controls.billingCycle.value; },
      set billingCycle(v: string) { comp.createPlanForm.controls.billingCycle.setValue(v ?? 'Monthly'); },
      get maxBeds() { return comp.createPlanForm.controls.maxBeds.value; },
      set maxBeds(v: number) { comp.createPlanForm.controls.maxBeds.setValue(Number(v ?? 1)); },
      get maxDoctors() { return comp.createPlanForm.controls.maxDoctors.value; },
      set maxDoctors(v: number) { comp.createPlanForm.controls.maxDoctors.setValue(Number(v ?? 1)); },
      get maxUsers() { return comp.createPlanForm.controls.maxUsers.value; },
      set maxUsers(v: number) { comp.createPlanForm.controls.maxUsers.setValue(Number(v ?? 1)); },
      features: [] as string[],
    };
  })();

  get form(): CreateSubscriptionPlanPayload {
    return this.createFormBridge;
  }
  set form(v: CreateSubscriptionPlanPayload) {
    this.createPlanForm.patchValue({
      name: v?.name ?? '',
      code: v?.code ?? '',
      description: v?.description ?? '',
      price: Number(v?.price ?? 0),
      billingCycle: v?.billingCycle ?? 'Monthly',
      maxBeds: Number(v?.maxBeds ?? 25),
      maxDoctors: Number(v?.maxDoctors ?? 10),
      maxUsers: Number(v?.maxUsers ?? 25),
    });
  }

  get featuresText(): string {
    return this.createPlanForm.controls.featuresText.value;
  }
  set featuresText(v: string) {
    this.createPlanForm.controls.featuresText.setValue(v ?? '');
  }

  showEditModal = false;
  editModalError = '';
  editPlanId = '';
  editPlanCode = '';
  readonly editPlanForm = this.fb.nonNullable.group({
    name: ['', Validators.required],
    description: [''],
    price: [0, [Validators.required, Validators.min(0)]],
    billingCycle: ['Monthly', Validators.required],
    maxBeds: [10, [Validators.required, Validators.min(1)]],
    maxDoctors: [5, [Validators.required, Validators.min(1)]],
    maxUsers: [15, [Validators.required, Validators.min(1)]],
    featuresText: [''],
  });

  private readonly editFormBridge: UpdateSubscriptionPlanPayload = (() => {
    const comp = this;
    return {
      get name() { return comp.editPlanForm.controls.name.value; },
      set name(v: string) { comp.editPlanForm.controls.name.setValue(v ?? ''); },
      get description() { return comp.editPlanForm.controls.description.value; },
      set description(v: string | undefined) { comp.editPlanForm.controls.description.setValue(v ?? ''); },
      get price() { return comp.editPlanForm.controls.price.value; },
      set price(v: number) { comp.editPlanForm.controls.price.setValue(Number(v ?? 0)); },
      get billingCycle() { return comp.editPlanForm.controls.billingCycle.value; },
      set billingCycle(v: string) { comp.editPlanForm.controls.billingCycle.setValue(v ?? 'Monthly'); },
      get maxBeds() { return comp.editPlanForm.controls.maxBeds.value; },
      set maxBeds(v: number) { comp.editPlanForm.controls.maxBeds.setValue(Number(v ?? 1)); },
      get maxDoctors() { return comp.editPlanForm.controls.maxDoctors.value; },
      set maxDoctors(v: number) { comp.editPlanForm.controls.maxDoctors.setValue(Number(v ?? 1)); },
      get maxUsers() { return comp.editPlanForm.controls.maxUsers.value; },
      set maxUsers(v: number) { comp.editPlanForm.controls.maxUsers.setValue(Number(v ?? 1)); },
      features: [] as string[],
    };
  })();

  get editForm(): UpdateSubscriptionPlanPayload {
    return this.editFormBridge;
  }
  set editForm(v: UpdateSubscriptionPlanPayload) {
    this.editPlanForm.patchValue({
      name: v?.name ?? '',
      description: v?.description ?? '',
      price: Number(v?.price ?? 0),
      billingCycle: v?.billingCycle ?? 'Monthly',
      maxBeds: Number(v?.maxBeds ?? 10),
      maxDoctors: Number(v?.maxDoctors ?? 5),
      maxUsers: Number(v?.maxUsers ?? 15),
    });
  }

  get editFeaturesText(): string {
    return this.editPlanForm.controls.featuresText.value;
  }
  set editFeaturesText(v: string) {
    this.editPlanForm.controls.featuresText.setValue(v ?? '');
  }

  get filteredPlans(): SubscriptionPlanItem[] {
    let list = this.plans;
    if (this.cycleFilter) {
      list = list.filter((p) => p.billingCycle === this.cycleFilter);
    }
    if (this.statusFilter === 'Active') {
      list = list.filter((p) => p.isActive);
    } else if (this.statusFilter === 'Inactive') {
      list = list.filter((p) => !p.isActive);
    }
    const q = this.searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.code.toLowerCase().includes(q) ||
          p.billingCycle.toLowerCase().includes(q) ||
          (p.description && p.description.toLowerCase().includes(q)) ||
          (p.features || []).some((f) => f.toLowerCase().includes(q))
      );
    }
    return list;
  }

  get activePlansCount(): number {
    return this.plans.filter((p) => p.isActive).length;
  }

  get totalSubscribedHospitals(): number {
    return this.plans.reduce((sum, p) => sum + (p.activeHospitalsCount ?? 0), 0);
  }

  async ngOnInit(): Promise<void> {
    await this.loadPlans();
    this.route.queryParamMap.subscribe((params) => {
      if (params.get('action') === 'new') {
        this.openCreateModal();
      }
    });
  }

  async loadPlans(): Promise<void> {
    this.loading = true;
    this.error = '';
    this.cdr.markForCheck();
    ui.redraw();
    try {
      this.plans = (await this.superAdmin.getSubscriptionPlans()) || [];
      const knownValues = new Set(this.baseBillingCycles.map((c) => c.value));
      const extra = this.plans
        .map((p) => p.billingCycle)
        .filter((c): c is string => Boolean(c) && !knownValues.has(c))
        .map((c) => ({ label: c, value: c }));
      this.billingCycleOptions = [...this.baseBillingCycles, ...extra];
      this.billingCycleFilterOptions = [{ label: 'All cycles', value: '' }, ...this.billingCycleOptions];
    } catch (e) {
      this.error = errorMessage(e);
    } finally {
      this.loading = false;
      this.cdr.markForCheck();
      ui.redraw();
    }
  }

  resetFilters(): void {
    this.searchQuery = '';
    this.cycleFilter = '';
    this.statusFilter = '';
  }

  exportCsv(): void {
    exportToCsv(
      'subscription-plans',
      this.filteredPlans.map((p, idx) => ({
        '#': idx + 1,
        Name: p.name,
        Code: p.code,
        'Billing Cycle': p.billingCycle,
        Price: p.price,
        'Max Beds': p.maxBeds,
        'Max Doctors': p.maxDoctors,
        'Max Users': p.maxUsers,
        'Active Hospitals': p.activeHospitalsCount ?? 0,
        Status: p.isActive ? 'Active' : 'Inactive',
        Features: (p.features || []).join('; '),
      }))
    );
  }

  openCreateModal(): void {
    this.submittedCreate = false;
    this.createPlanForm.reset({
      name: '',
      code: '',
      description: '',
      price: 0,
      billingCycle: '',
      maxBeds: 1,
      maxDoctors: 1,
      maxUsers: 1,
      featuresText: '',
    });
    this.modalError = '';
    this.showCreateModal = true;
    this.cdr.markForCheck();
  }

  closeCreateModal(): void {
    this.showCreateModal = false;
    this.modalError = '';
    this.submittedCreate = false;
    this.cdr.markForCheck();
  }

  async submitPlan(): Promise<void> {
    this.submittedCreate = true;
    this.modalError = '';
    this.createPlanForm.markAllAsTouched();
    const v = this.createPlanForm.getRawValue();

    if (!v.name.trim()) {
      this.modalError = 'Plan name is required.';
      return;
    }
    if (v.price === null || v.price === undefined || Number(v.price) < 0) {
      this.modalError = 'Valid subscription price is required.';
      return;
    }
    if (!v.billingCycle) {
      this.modalError = 'Billing cycle is required.';
      return;
    }
    if (Number(v.maxBeds) <= 0) {
      this.modalError = 'Max beds must be greater than zero.';
      return;
    }
    if (Number(v.maxDoctors) <= 0) {
      this.modalError = 'Max doctors must be greater than zero.';
      return;
    }
    if (Number(v.maxUsers) <= 0) {
      this.modalError = 'Max users must be greater than zero.';
      return;
    }

    const featureList = v.featuresText
      .split(',')
      .map((f) => f.trim())
      .filter((f) => !!f);

    this.saving = true;
    this.cdr.markForCheck();
    try {
      const payload: CreateSubscriptionPlanPayload = {
        name: v.name.trim(),
        code: v.code?.trim() || undefined,
        description: v.description?.trim() || undefined,
        price: Number(v.price),
        billingCycle: v.billingCycle,
        maxBeds: Number(v.maxBeds),
        maxDoctors: Number(v.maxDoctors),
        maxUsers: Number(v.maxUsers),
        features: featureList,
      };

      const created = await this.superAdmin.createSubscriptionPlan(payload);
      this.notice = `Subscription plan "${created.name}" created successfully.`;
      this.closeCreateModal();
      await this.loadPlans();
    } catch (e) {
      this.modalError = errorMessage(e);
    } finally {
      this.saving = false;
      this.cdr.markForCheck();
    }
  }

  openEditModal(plan: SubscriptionPlanItem): void {
    this.submittedEdit = false;
    this.editPlanId = plan.id;
    this.editPlanCode = plan.code;
    this.editPlanForm.reset({
      name: plan.name,
      description: plan.description || '',
      price: plan.price,
      billingCycle: plan.billingCycle,
      maxBeds: plan.maxBeds,
      maxDoctors: plan.maxDoctors,
      maxUsers: plan.maxUsers,
      featuresText: (plan.features || []).join(', '),
    });
    this.editModalError = '';
    this.showEditModal = true;
    this.cdr.markForCheck();
  }

  closeEditModal(): void {
    this.showEditModal = false;
    this.editModalError = '';
    this.submittedEdit = false;
    this.cdr.markForCheck();
  }

  async submitEditPlan(): Promise<void> {
    this.submittedEdit = true;
    this.editModalError = '';
    this.editPlanForm.markAllAsTouched();
    const v = this.editPlanForm.getRawValue();

    if (!v.name.trim()) {
      this.editModalError = 'Plan name is required.';
      return;
    }
    if (v.price === null || v.price === undefined || Number(v.price) < 0) {
      this.editModalError = 'Valid subscription price is required.';
      return;
    }
    if (Number(v.maxBeds) <= 0) {
      this.editModalError = 'Max beds must be greater than zero.';
      return;
    }
    if (Number(v.maxDoctors) <= 0) {
      this.editModalError = 'Max doctors must be greater than zero.';
      return;
    }
    if (Number(v.maxUsers) <= 0) {
      this.editModalError = 'Max users must be greater than zero.';
      return;
    }

    const featureList = v.featuresText
      .split(',')
      .map((f) => f.trim())
      .filter((f) => !!f);

    this.saving = true;
    this.cdr.markForCheck();
    try {
      const payload: UpdateSubscriptionPlanPayload = {
        name: v.name.trim(),
        description: v.description?.trim() || undefined,
        price: Number(v.price),
        billingCycle: v.billingCycle,
        maxBeds: Number(v.maxBeds),
        maxDoctors: Number(v.maxDoctors),
        maxUsers: Number(v.maxUsers),
        features: featureList,
      };

      const updated = await this.superAdmin.updateSubscriptionPlan(
        this.editPlanId,
        payload
      );
      this.notice = `Subscription plan "${updated.name}" updated successfully.`;
      this.closeEditModal();
      await this.loadPlans();
    } catch (e) {
      this.editModalError = errorMessage(e);
    } finally {
      this.saving = false;
      this.cdr.markForCheck();
    }
  }

  async togglePlanStatus(plan: SubscriptionPlanItem): Promise<void> {
    const action = plan.isActive ? 'deactivate' : 'activate';
    askThen(
      `Are you sure you want to ${action} the "${plan.name}" plan?`,
      async () => {
        this.togglingId = plan.id;
        this.cdr.markForCheck();
        try {
          await this.superAdmin.toggleSubscriptionPlanStatus(plan.id);
          plan.isActive = !plan.isActive;
          this.notice = `Plan "${plan.name}" ${plan.isActive ? 'activated' : 'deactivated'}.`;
        } catch (e) {
          this.error = errorMessage(e);
        } finally {
          this.togglingId = null;
          this.cdr.markForCheck();
        }
      }
    );
  }

  formatCurrency(amount: number): string {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(amount);
  }
}
