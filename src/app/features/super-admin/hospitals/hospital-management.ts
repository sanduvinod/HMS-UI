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
import { ActivatedRoute, Router } from '@angular/router';
import { Select } from 'primeng/select';
import { FloatLabel } from 'primeng/floatlabel';
import { InputText } from 'primeng/inputtext';
import { ProgressSpinner } from 'primeng/progressspinner';
import {
  SuperAdminService,
  HospitalItem,
  HospitalDetail,
  SubscriptionPlanItem,
  CreateHospitalPayload,
  UpdateHospitalPayload,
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
  selector: 'app-hospital-management',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    Select,
    FloatLabel,
    InputText,
    ProgressSpinner,
    Toast,
    DataTable,
    HmsCell,
    FilterBar,
    KpiGrid,
    StateBlock,
  ],
  templateUrl: './hospital-management.html',
  styleUrl: './hospital-management.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HospitalManagement implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly superAdmin = inject(SuperAdminService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly columns: Column[] = [
    { field: 'name', header: 'Hospital', sortable: true },
    { field: 'city', header: 'Location', sortable: true },
    { field: 'contactEmail', header: 'Contact Details', sortable: true },
    { field: 'subscriptionEndDate', header: 'Subscription & Validity', sortable: true },
    { field: 'isActive', header: 'Status', sortable: true },
  ];

  get kpis(): Kpi[] {
    return [
      { label: 'Total Hospitals', value: this.hospitals.length, caption: 'Registered tenants', icon: 'pi-building', tone: 'teal' },
      { label: 'Active Tenants', value: this.activeHospitalsCount, caption: `${this.hospitals.length - this.activeHospitalsCount} disabled`, icon: 'pi-check-circle', tone: 'blue' },
      { label: 'Renewals Due (15d)', value: this.expiringSoonCount, caption: 'Expiring soon', icon: 'pi-clock', tone: 'coral' },
    ];
  }

  loading = true;
  saving = false;
  submittedOnboard = false;
  submittedEdit = false;
  togglingId: string | null = null;
  error = '';
  notice = '';

  hospitals: HospitalItem[] = [];
  plans: SubscriptionPlanItem[] = [];

  searchQuery = '';
  statusFilter: 'ALL' | 'ACTIVE' | 'INACTIVE' = 'ALL';
  planFilter = '';

  readonly statusOptions = [
    { label: 'All Statuses', value: 'ALL' },
    { label: 'Active', value: 'ACTIVE' },
    { label: 'Disabled', value: 'INACTIVE' },
  ];

  showOnboardModal = false;
  modalError = '';
  suggestedAdminUsername = 'admin_hospital';
  readonly onboardReactiveForm = this.fb.nonNullable.group({
    name: ['', Validators.required],
    code: ['', Validators.required],
    legalName: [''],
    registrationNumber: [''],
    gstin: [''],
    panNumber: [''],
    incorporationNumber: [''],
    dmHoDocumentUrl: [''],
    gstDocumentUrl: [''],
    panDocumentUrl: [''],
    incorporationDocumentUrl: [''],
    contactEmail: ['', [Validators.required, Validators.email]],
    contactPhone: ['', Validators.required],
    emergencyHelpline: [''],
    addressLine1: ['', Validators.required],
    addressLine2: [''],
    city: ['', Validators.required],
    state: ['', Validators.required],
    postalCode: ['', Validators.required],
    adminUsername: [''],
    adminEmail: ['', Validators.email],
    planId: [''],
    subscriptionStartDate: [''],
    subscriptionEndDate: [''],
  });

  private readonly onboardBridge: CreateHospitalPayload = (() => {
    const comp = this;
    const c = () => comp.onboardReactiveForm.controls;
    return {
      get name() { return c().name.value; },
      set name(v: string) { c().name.setValue(v ?? ''); },
      get code() { return c().code.value; },
      set code(v: string) { c().code.setValue(v ?? ''); },
      get legalName() { return c().legalName.value; },
      set legalName(v: string | undefined) { c().legalName.setValue(v ?? ''); },
      get registrationNumber() { return c().registrationNumber.value; },
      set registrationNumber(v: string | undefined) { c().registrationNumber.setValue(v ?? ''); },
      get gstin() { return c().gstin.value; },
      set gstin(v: string) { c().gstin.setValue(v ?? ''); },
      get panNumber() { return c().panNumber.value; },
      set panNumber(v: string) { c().panNumber.setValue(v ?? ''); },
      get incorporationNumber() { return c().incorporationNumber.value; },
      set incorporationNumber(v: string) { c().incorporationNumber.setValue(v ?? ''); },
      get dmHoDocumentUrl() { return c().dmHoDocumentUrl.value; },
      set dmHoDocumentUrl(v: string) { c().dmHoDocumentUrl.setValue(v ?? ''); },
      get gstDocumentUrl() { return c().gstDocumentUrl.value; },
      set gstDocumentUrl(v: string) { c().gstDocumentUrl.setValue(v ?? ''); },
      get panDocumentUrl() { return c().panDocumentUrl.value; },
      set panDocumentUrl(v: string) { c().panDocumentUrl.setValue(v ?? ''); },
      get incorporationDocumentUrl() { return c().incorporationDocumentUrl.value; },
      set incorporationDocumentUrl(v: string) { c().incorporationDocumentUrl.setValue(v ?? ''); },
      get contactEmail() { return c().contactEmail.value; },
      set contactEmail(v: string) { c().contactEmail.setValue(v ?? ''); },
      get contactPhone() { return c().contactPhone.value; },
      set contactPhone(v: string) { c().contactPhone.setValue(v ?? ''); },
      get emergencyHelpline() { return c().emergencyHelpline.value; },
      set emergencyHelpline(v: string | undefined) { c().emergencyHelpline.setValue(v ?? ''); },
      get addressLine1() { return c().addressLine1.value; },
      set addressLine1(v: string) { c().addressLine1.setValue(v ?? ''); },
      get addressLine2() { return c().addressLine2.value; },
      set addressLine2(v: string | undefined) { c().addressLine2.setValue(v ?? ''); },
      get city() { return c().city.value; },
      set city(v: string) { c().city.setValue(v ?? ''); },
      get state() { return c().state.value; },
      set state(v: string) { c().state.setValue(v ?? ''); },
      get postalCode() { return c().postalCode.value; },
      set postalCode(v: string) { c().postalCode.setValue(v ?? ''); },
      get adminUsername() { return c().adminUsername.value; },
      set adminUsername(v: string | undefined) { c().adminUsername.setValue(v ?? ''); },
      get adminEmail() { return c().adminEmail.value; },
      set adminEmail(v: string | undefined) { c().adminEmail.setValue(v ?? ''); },
      get planId() { return c().planId.value; },
      set planId(v: string | undefined) { c().planId.setValue(v ?? ''); },
      get subscriptionStartDate() { return c().subscriptionStartDate.value; },
      set subscriptionStartDate(v: string | undefined) { c().subscriptionStartDate.setValue(v ?? ''); },
      get subscriptionEndDate() { return c().subscriptionEndDate.value; },
      set subscriptionEndDate(v: string | undefined) { c().subscriptionEndDate.setValue(v ?? ''); },
    };
  })();

  get onboardForm(): CreateHospitalPayload {
    return this.onboardBridge;
  }
  set onboardForm(v: CreateHospitalPayload) {
    this.onboardReactiveForm.reset({
      name: v?.name ?? '',
      code: v?.code ?? '',
      legalName: v?.legalName ?? '',
      registrationNumber: v?.registrationNumber ?? '',
      contactEmail: v?.contactEmail ?? '',
      contactPhone: v?.contactPhone ?? '',
      emergencyHelpline: v?.emergencyHelpline ?? '',
      addressLine1: v?.addressLine1 ?? '',
      addressLine2: v?.addressLine2 ?? '',
      city: v?.city ?? '',
      state: v?.state ?? '',
      postalCode: v?.postalCode ?? '',
      adminUsername: v?.adminUsername ?? '',
      adminEmail: v?.adminEmail ?? '',
      planId: v?.planId ?? '',
      subscriptionStartDate: v?.subscriptionStartDate ?? '',
      subscriptionEndDate: v?.subscriptionEndDate ?? '',
    });
  }

  showEditModal = false;
  editModalError = '';
  editHospitalId = '';
  editHospitalCode = '';
  editHospitalName = '';
  readonly editReactiveForm = this.fb.nonNullable.group({
    name: ['', Validators.required],
    legalName: [''],
    registrationNumber: [''],
    gstin: [''],
    panNumber: [''],
    incorporationNumber: [''],
    dmHoDocumentUrl: [''],
    gstDocumentUrl: [''],
    panDocumentUrl: [''],
    incorporationDocumentUrl: [''],
    contactEmail: ['', [Validators.required, Validators.email]],
    contactPhone: ['', Validators.required],
    emergencyHelpline: [''],
    addressLine1: ['', Validators.required],
    addressLine2: [''],
    city: ['', Validators.required],
    state: ['', Validators.required],
    postalCode: ['', Validators.required],
  });

  private readonly editBridge: UpdateHospitalPayload = (() => {
    const comp = this;
    const c = () => comp.editReactiveForm.controls;
    return {
      get name() { return c().name.value; },
      set name(v: string) { c().name.setValue(v ?? ''); },
      get legalName() { return c().legalName.value; },
      set legalName(v: string | undefined) { c().legalName.setValue(v ?? ''); },
      get registrationNumber() { return c().registrationNumber.value; },
      set registrationNumber(v: string | undefined) { c().registrationNumber.setValue(v ?? ''); },
      get gstin() { return c().gstin.value; },
      set gstin(v: string) { c().gstin.setValue(v ?? ''); },
      get panNumber() { return c().panNumber.value; },
      set panNumber(v: string) { c().panNumber.setValue(v ?? ''); },
      get incorporationNumber() { return c().incorporationNumber.value; },
      set incorporationNumber(v: string) { c().incorporationNumber.setValue(v ?? ''); },
      get dmHoDocumentUrl() { return c().dmHoDocumentUrl.value; },
      set dmHoDocumentUrl(v: string) { c().dmHoDocumentUrl.setValue(v ?? ''); },
      get gstDocumentUrl() { return c().gstDocumentUrl.value; },
      set gstDocumentUrl(v: string) { c().gstDocumentUrl.setValue(v ?? ''); },
      get panDocumentUrl() { return c().panDocumentUrl.value; },
      set panDocumentUrl(v: string) { c().panDocumentUrl.setValue(v ?? ''); },
      get incorporationDocumentUrl() { return c().incorporationDocumentUrl.value; },
      set incorporationDocumentUrl(v: string) { c().incorporationDocumentUrl.setValue(v ?? ''); },
      get contactEmail() { return c().contactEmail.value; },
      set contactEmail(v: string) { c().contactEmail.setValue(v ?? ''); },
      get contactPhone() { return c().contactPhone.value; },
      set contactPhone(v: string) { c().contactPhone.setValue(v ?? ''); },
      get emergencyHelpline() { return c().emergencyHelpline.value; },
      set emergencyHelpline(v: string | undefined) { c().emergencyHelpline.setValue(v ?? ''); },
      get addressLine1() { return c().addressLine1.value; },
      set addressLine1(v: string) { c().addressLine1.setValue(v ?? ''); },
      get addressLine2() { return c().addressLine2.value; },
      set addressLine2(v: string | undefined) { c().addressLine2.setValue(v ?? ''); },
      get city() { return c().city.value; },
      set city(v: string) { c().city.setValue(v ?? ''); },
      get state() { return c().state.value; },
      set state(v: string) { c().state.setValue(v ?? ''); },
      get postalCode() { return c().postalCode.value; },
      set postalCode(v: string) { c().postalCode.setValue(v ?? ''); },
    };
  })();

  get editForm(): UpdateHospitalPayload {
    return this.editBridge;
  }
  set editForm(v: UpdateHospitalPayload) {
    this.editReactiveForm.reset({
      name: v?.name ?? '',
      legalName: v?.legalName ?? '',
      registrationNumber: v?.registrationNumber ?? '',
      contactEmail: v?.contactEmail ?? '',
      contactPhone: v?.contactPhone ?? '',
      emergencyHelpline: v?.emergencyHelpline ?? '',
      addressLine1: v?.addressLine1 ?? '',
      addressLine2: v?.addressLine2 ?? '',
      city: v?.city ?? '',
      state: v?.state ?? '',
      postalCode: v?.postalCode ?? '',
    });
  }

  newHospitalResult: HospitalDetail | null = null;

  get planOptions(): { label: string; value: string }[] {
    return [
      { label: 'No Initial Plan', value: '' },
      ...this.plans.map((p) => ({
        label: `${p.name} (${p.billingCycle})`,
        value: p.id,
      })),
    ];
  }

  get planFilterOptions(): { label: string; value: string }[] {
    const names = Array.from(
      new Set(this.hospitals.map((h) => h.subscriptionPlanName).filter((n): n is string => !!n))
    ).sort();
    return [{ label: 'All Plans', value: '' }, ...names.map((n) => ({ label: n, value: n }))];
  }

  get activeHospitalsCount(): number {
    return this.hospitals.filter((h) => h.isActive).length;
  }

  get expiringSoonCount(): number {
    return this.hospitals.filter(
      (h) =>
        h.isActive &&
        h.subscriptionDaysRemaining !== null &&
        h.subscriptionDaysRemaining !== undefined &&
        h.subscriptionDaysRemaining <= 15
    ).length;
  }

  get filteredHospitals(): HospitalItem[] {
    const q = this.searchQuery.trim().toLowerCase();
    return this.hospitals.filter((h) => {
      const matchesSearch =
        !q ||
        h.name.toLowerCase().includes(q) ||
        h.code.toLowerCase().includes(q) ||
        h.city.toLowerCase().includes(q) ||
        h.state.toLowerCase().includes(q) ||
        h.contactEmail.toLowerCase().includes(q) ||
        h.contactPhone.toLowerCase().includes(q);

      const matchesStatus =
        this.statusFilter === 'ALL' ||
        (this.statusFilter === 'ACTIVE' && h.isActive) ||
        (this.statusFilter === 'INACTIVE' && !h.isActive);

      const matchesPlan =
        !this.planFilter || h.subscriptionPlanName === this.planFilter;

      return matchesSearch && matchesStatus && matchesPlan;
    });
  }

  goToOnboard(): void {
    void this.router.navigate(['/superadmin/hospitals/onboard']);
  }

  updateSuggestedUsername(): void {
    const { name, code } = this.onboardReactiveForm.getRawValue();
    const namePart = (name || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 12);
    const codePart = (code || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 16);

    if (!namePart && !codePart) {
      this.suggestedAdminUsername = '';
      this.onboardReactiveForm.controls.adminUsername.setValue('');
      return;
    }

    const base = namePart && codePart
      ? `admin_${namePart}_${codePart}`
      : namePart
        ? `admin_${namePart}`
        : `admin_${codePart}`;

    const existingCodes = new Set(this.hospitals.map((h) => (h.code || '').trim().toLowerCase()));
    let candidate = base;
    if (codePart && existingCodes.has(codePart)) {
      candidate = `${base}_2`;
    }
    this.suggestedAdminUsername = candidate;
    this.onboardReactiveForm.controls.adminUsername.setValue(candidate);
  }

  onPlanSelectionChange(planId: string | null): void {
    if (!planId) {
      this.onboardReactiveForm.patchValue({ planId: '' });
      return;
    }
    const found = this.plans.find((p) => p.id === planId);
    if (found) {
      this.selectPlan(found);
    }
  }

  selectPlan(plan: SubscriptionPlanItem): void {
    const now = new Date();
    const isAnnual =
      (plan.billingCycle || '').toLowerCase().includes('year') ||
      (plan.billingCycle || '').toLowerCase().includes('annual');
    const end = new Date(now);
    if (isAnnual) {
      end.setFullYear(end.getFullYear() + 1);
    } else {
      end.setDate(end.getDate() + 30);
    }
    end.setDate(end.getDate() + 2);
    this.onboardReactiveForm.patchValue({
      planId: plan.id,
      subscriptionStartDate: now.toISOString().split('T')[0],
      subscriptionEndDate: end.toISOString().split('T')[0],
    });
  }

  async ngOnInit(): Promise<void> {
    await this.loadAll();
    this.route.queryParamMap.subscribe((params) => {
      if (params.get('action') === 'new') {
        void this.router.navigate(['/superadmin/hospitals/onboard']);
      }
    });
  }

  async loadAll(): Promise<void> {
    this.loading = true;
    this.error = '';
    this.cdr.markForCheck();
    ui.redraw();
    try {
      const [hospitalsData, plansData] = await Promise.all([
        this.superAdmin.getHospitals(),
        this.superAdmin.getSubscriptionPlans(),
      ]);
      this.hospitals = hospitalsData || [];
      this.plans = plansData || [];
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
    this.statusFilter = 'ALL';
    this.planFilter = '';
    this.cdr.markForCheck();
  }

  exportCsv(): void {
    exportToCsv(
      'hospital-tenants',
      this.filteredHospitals.map((h, idx) => ({
        '#': idx + 1,
        Name: h.name,
        Code: h.code,
        City: h.city,
        State: h.state,
        Email: h.contactEmail,
        Phone: h.contactPhone,
        Plan: h.subscriptionPlanName || 'Unassigned',
        'Subscription Status': h.subscriptionStatus || '—',
        'Days Remaining': h.subscriptionDaysRemaining ?? '—',
        Status: h.isActive ? 'Active' : 'Disabled',
      }))
    );
  }

  openOnboardModal(): void {
    this.submittedOnboard = false;
    this.onboardForm = this.emptyForm();
    if (this.plans.length > 0) {
      this.selectPlan(this.plans[0]);
    }
    this.updateSuggestedUsername();
    this.modalError = '';
    this.showOnboardModal = true;
    this.cdr.markForCheck();
  }

  closeOnboardModal(): void {
    this.showOnboardModal = false;
    this.modalError = '';
    this.submittedOnboard = false;
    this.cdr.markForCheck();
  }

  async submitOnboarding(): Promise<void> {
    this.submittedOnboard = true;
    this.modalError = '';
    this.onboardReactiveForm.markAllAsTouched();
    const v = this.onboardReactiveForm.getRawValue();

    if (!v.name.trim()) {
      this.modalError = 'Hospital name is required.';
      return;
    }
    if (!v.code.trim()) {
      this.modalError = 'Hospital code is required (e.g. HOSP-01).';
      return;
    }
    if (!v.contactEmail.trim() || this.onboardReactiveForm.controls.contactEmail.invalid) {
      this.modalError = 'Valid contact email is required.';
      return;
    }
    if (!v.contactPhone.trim()) {
      this.modalError = 'Contact phone number is required.';
      return;
    }
    if (!v.addressLine1.trim()) {
      this.modalError = 'Address Line 1 is required.';
      return;
    }
    if (!v.city.trim()) {
      this.modalError = 'City is required.';
      return;
    }
    if (!v.state.trim()) {
      this.modalError = 'State is required.';
      return;
    }
    if (!v.postalCode.trim()) {
      this.modalError = 'Postal code / PIN is required.';
      return;
    }

    this.saving = true;
    this.cdr.markForCheck();
    try {
      const payload: CreateHospitalPayload = {
        name: v.name.trim(),
        code: (v.code ?? '').trim(),
        legalName: v.legalName?.trim() || undefined,
        registrationNumber: v.registrationNumber?.trim() || undefined,
        gstin: (v.gstin ?? '').trim(),
        panNumber: (v.panNumber ?? '').trim(),
        incorporationNumber: (v.incorporationNumber ?? '').trim(),
        dmHoDocumentUrl: (v.dmHoDocumentUrl ?? '').trim(),
        gstDocumentUrl: (v.gstDocumentUrl ?? '').trim(),
        panDocumentUrl: (v.panDocumentUrl ?? '').trim(),
        incorporationDocumentUrl: (v.incorporationDocumentUrl ?? '').trim(),
        contactEmail: v.contactEmail.trim(),
        contactPhone: v.contactPhone.trim(),
        emergencyHelpline: v.emergencyHelpline?.trim() || undefined,
        addressLine1: v.addressLine1.trim(),
        addressLine2: v.addressLine2?.trim() || undefined,
        city: v.city.trim(),
        state: v.state.trim(),
        postalCode: v.postalCode.trim(),
        adminUsername: v.adminUsername?.trim() || undefined,
        adminEmail: v.adminEmail?.trim() || undefined,
        planId: v.planId || undefined,
        subscriptionStartDate: v.subscriptionStartDate || undefined,
        subscriptionEndDate: v.subscriptionEndDate || undefined,
      };

      const result = await this.superAdmin.createHospital(payload);
      this.closeOnboardModal();
      this.newHospitalResult = result;
      this.notice = `Hospital "${result.name}" onboarded successfully.`;
      await this.loadAll();
    } catch (e) {
      this.modalError = errorMessage(e);
    } finally {
      this.saving = false;
      this.cdr.markForCheck();
    }
  }

  async toggleStatus(hospital: HospitalItem): Promise<void> {
    const actionText = hospital.isActive ? 'deactivate' : 'activate';
    askThen(`Are you sure you want to ${actionText} ${hospital.name}?`, async () => {
      this.togglingId = hospital.id;
      this.cdr.markForCheck();
      try {
        await this.superAdmin.toggleHospitalStatus(hospital.id);
        hospital.isActive = !hospital.isActive;
        this.notice = `Hospital "${hospital.name}" ${hospital.isActive ? 'activated' : 'deactivated'}.`;
      } catch (e) {
        this.error = errorMessage(e);
      } finally {
        this.togglingId = null;
        this.cdr.markForCheck();
      }
    });
  }

  manageSubscription(hospital: HospitalItem): void {
    void this.router.navigate(['/superadmin/subscriptions'], {
      queryParams: { hospitalId: hospital.id },
    });
  }

  async openEditModal(h: HospitalItem): Promise<void> {
    this.submittedEdit = false;
    this.editHospitalId = h.id;
    this.editHospitalCode = h.code;
    this.editHospitalName = h.name;
    this.editModalError = '';
    this.showEditModal = true;
    this.cdr.markForCheck();
    try {
      const detail = await this.superAdmin.getHospital(h.id);
      this.editHospitalName = detail.name || h.name;
      this.editHospitalCode = detail.code || h.code;
      this.editForm = {
        name: detail.name || h.name,
        legalName: detail.legalName || '',
        registrationNumber: detail.registrationNumber || '',
        contactEmail: detail.contactEmail || h.contactEmail,
        contactPhone: detail.contactPhone || h.contactPhone,
        emergencyHelpline: detail.emergencyHelpline || '',
        addressLine1: detail.addressLine1 || '',
        addressLine2: detail.addressLine2 || '',
        city: detail.city || h.city,
        state: detail.state || h.state,
        postalCode: detail.postalCode || '',
      };
    } catch {
      this.editForm = {
        name: h.name,
        legalName: '',
        registrationNumber: '',
        contactEmail: h.contactEmail,
        contactPhone: h.contactPhone,
        emergencyHelpline: '',
        addressLine1: '',
        addressLine2: '',
        city: h.city,
        state: h.state,
        postalCode: '',
      };
    } finally {
      this.cdr.markForCheck();
    }
  }

  closeEditModal(): void {
    this.showEditModal = false;
    this.editModalError = '';
    this.submittedEdit = false;
    this.cdr.markForCheck();
  }

  async submitEdit(): Promise<void> {
    this.submittedEdit = true;
    this.editModalError = '';
    this.editReactiveForm.markAllAsTouched();
    const v = this.editReactiveForm.getRawValue();

    if (!v.name.trim()) {
      this.editModalError = 'Hospital name is required.';
      return;
    }
    if (!v.contactEmail.trim() || this.editReactiveForm.controls.contactEmail.invalid) {
      this.editModalError = 'Valid contact email is required.';
      return;
    }
    if (!v.contactPhone.trim()) {
      this.editModalError = 'Contact phone number is required.';
      return;
    }
    if (!v.addressLine1.trim()) {
      this.editModalError = 'Address Line 1 is required.';
      return;
    }
    if (!v.city.trim()) {
      this.editModalError = 'City is required.';
      return;
    }
    if (!v.state.trim()) {
      this.editModalError = 'State is required.';
      return;
    }
    if (!v.postalCode.trim()) {
      this.editModalError = 'Postal code / PIN is required.';
      return;
    }

    this.saving = true;
    this.cdr.markForCheck();
    try {
      const updated = await this.superAdmin.updateHospital(this.editHospitalId, {
        name: v.name.trim(),
        legalName: v.legalName?.trim() || undefined,
        registrationNumber: v.registrationNumber?.trim() || undefined,
        contactEmail: v.contactEmail.trim(),
        contactPhone: v.contactPhone.trim(),
        emergencyHelpline: v.emergencyHelpline?.trim() || undefined,
        addressLine1: v.addressLine1.trim(),
        addressLine2: v.addressLine2?.trim() || undefined,
        city: v.city.trim(),
        state: v.state.trim(),
        postalCode: v.postalCode.trim(),
      });
      this.notice = `Hospital "${updated.name}" updated successfully.`;
      this.closeEditModal();
      await this.loadAll();
    } catch (e) {
      this.editModalError = errorMessage(e);
    } finally {
      this.saving = false;
      this.cdr.markForCheck();
    }
  }

  async reissueCredentials(hospital: HospitalItem): Promise<void> {
    askThen(
      `Reissue new temporary credentials for ${hospital.name}? This will invalidate existing sessions and email the new credentials.`,
      async () => {
        this.saving = true;
        this.cdr.markForCheck();
        try {
          const res = await this.superAdmin.reissueCredentials(hospital.id);
          this.notice = res.message;
          this.newHospitalResult = {
            ...hospital,
            gstin: '',
            panNumber: '',
            incorporationNumber: '',
            dmHoDocumentUrl: '',
            gstDocumentUrl: '',
            panDocumentUrl: '',
            incorporationDocumentUrl: '',
            addressLine1: '',
            postalCode: '',
            adminUsername: res.adminUsername,
            generatedTemporaryPassword: res.generatedTemporaryPassword,
          };
        } catch (e) {
          this.error = errorMessage(e);
        } finally {
          this.saving = false;
          this.cdr.markForCheck();
        }
      }
    );
  }

  copyCredentials(username?: string | null, password?: string | null): void {
    if (!username || !password) return;
    const text = `Hospital Admin Login Credentials\nUsername: ${username}\nTemporary Password: ${password}\nURL: ${window.location.origin}/login`;
    void navigator.clipboard.writeText(text);
    this.notice = 'Credentials copied to clipboard.';
    this.cdr.markForCheck();
  }

  closeSuccessModal(): void {
    this.newHospitalResult = null;
    this.cdr.markForCheck();
  }

  formatDate(isoString?: string | null): string {
    if (!isoString) return '—';
    return new Date(isoString).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }

  private emptyForm(): CreateHospitalPayload {
    const now = new Date();
    const oneYearLater = new Date();
    oneYearLater.setFullYear(oneYearLater.getFullYear() + 1);

    return {
      name: '',
      code: '',
      legalName: '',
      registrationNumber: '',
      gstin: '',
      panNumber: '',
      incorporationNumber: '',
      dmHoDocumentUrl: '',
      gstDocumentUrl: '',
      panDocumentUrl: '',
      incorporationDocumentUrl: '',
      contactEmail: '',
      contactPhone: '',
      emergencyHelpline: '',
      addressLine1: '',
      addressLine2: '',
      city: '',
      state: '',
      postalCode: '',
      adminUsername: '',
      adminEmail: '',
      planId: '',
      subscriptionStartDate: now.toISOString().split('T')[0],
      subscriptionEndDate: oneYearLater.toISOString().split('T')[0],
    };
  }
}
