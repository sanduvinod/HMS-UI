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
import { Select } from 'primeng/select';
import { FloatLabel } from 'primeng/floatlabel';
import { InputText } from 'primeng/inputtext';
import { ProgressSpinner } from 'primeng/progressspinner';
import {
  SuperAdminService,
  PlatformAdminItem,
  CreatePlatformAdminPayload,
  UpdatePlatformAdminPayload,
  ReissueCredentialsResult,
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
  selector: 'app-platform-users',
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
  templateUrl: './platform-users.html',
  styleUrl: './platform-users.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlatformUsers implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly superAdmin = inject(SuperAdminService);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly columns: Column[] = [
    { field: 'username', header: 'Administrator', sortable: true },
    { field: 'email', header: 'Email Address', sortable: true },
    { field: 'platformRole', header: 'Platform Role', sortable: true },
    { field: 'lastLoginAtUtc', header: 'Last Sign-In', sortable: true },
    { field: 'isActive', header: 'Status', sortable: true },
  ];

  get kpis(): Kpi[] {
    return [
      { label: 'Platform Operators', value: this.admins.length, caption: 'Accounts', icon: 'pi-users', tone: 'teal' },
      { label: 'Active Admins', value: this.activeAdminsCount, caption: `${this.admins.length - this.activeAdminsCount} disabled`, icon: 'pi-check-circle', tone: 'blue' },
      { label: 'Access Tiers', value: this.roles.length, caption: 'Platform roles', icon: 'pi-shield', tone: 'coral' },
    ];
  }

  loading = true;
  saving = false;
  submittedCreate = false;
  submittedEdit = false;
  togglingId: string | null = null;
  error = '';
  notice = '';

  admins: PlatformAdminItem[] = [];
  roles: { roleCode: string; roleName: string }[] = [{ roleCode: 'SuperAdmin', roleName: 'Super Admin' }];

  searchQuery = '';
  selectedRoleFilter = 'ALL';
  statusFilter: 'ALL' | 'ACTIVE' | 'INACTIVE' = 'ALL';

  readonly statusFilterOptions = [
    { label: 'All Statuses', value: 'ALL' },
    { label: 'Active', value: 'ACTIVE' },
    { label: 'Disabled', value: 'INACTIVE' },
  ];

  get roleFilterOptions(): { label: string; value: string }[] {
    return [
      { label: 'All Roles', value: 'ALL' },
      ...this.roles.map((r) => ({ label: r.roleName, value: r.roleCode })),
    ];
  }

  get roleSelectOptions(): { label: string; value: string }[] {
    return this.roles.length
      ? this.roles.map((r) => ({ label: r.roleName, value: r.roleCode }))
      : [{ label: 'Super Admin', value: 'SuperAdmin' }];
  }

  showCreateModal = false;
  createModalError = '';
  readonly createReactiveForm = this.fb.nonNullable.group({
    username: ['', [Validators.required, Validators.minLength(3)]],
    email: ['', [Validators.required, Validators.email]],
    fullName: [''],
    platformRole: ['SuperAdmin', Validators.required],
  });

  private readonly createBridge: CreatePlatformAdminPayload = (() => {
    const comp = this;
    const c = () => comp.createReactiveForm.controls;
    return {
      get username() { return c().username.value; },
      set username(v: string) { c().username.setValue(v ?? ''); },
      get email() { return c().email.value; },
      set email(v: string) { c().email.setValue(v ?? ''); },
      get fullName() { return c().fullName.value; },
      set fullName(v: string | undefined) { c().fullName.setValue(v ?? ''); },
      get platformRole() { return c().platformRole.value; },
      set platformRole(v: string) { c().platformRole.setValue(v ?? 'SuperAdmin'); },
    };
  })();

  get createForm(): CreatePlatformAdminPayload {
    return this.createBridge;
  }
  set createForm(v: CreatePlatformAdminPayload) {
    this.createReactiveForm.reset({
      username: v?.username ?? '',
      email: v?.email ?? '',
      fullName: v?.fullName ?? '',
      platformRole: v?.platformRole ?? 'SuperAdmin',
    });
  }

  showEditModal = false;
  editModalError = '';
  editAdminId = '';
  editAdminUsername = '';
  readonly editReactiveForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    fullName: [''],
    platformRole: ['SuperAdmin', Validators.required],
  });

  private readonly editBridge: UpdatePlatformAdminPayload = (() => {
    const comp = this;
    const c = () => comp.editReactiveForm.controls;
    return {
      get email() { return c().email.value; },
      set email(v: string) { c().email.setValue(v ?? ''); },
      get fullName() { return c().fullName.value; },
      set fullName(v: string | undefined) { c().fullName.setValue(v ?? ''); },
      get platformRole() { return c().platformRole.value; },
      set platformRole(v: string) { c().platformRole.setValue(v ?? 'SuperAdmin'); },
    };
  })();

  get editForm(): UpdatePlatformAdminPayload {
    return this.editBridge;
  }
  set editForm(v: UpdatePlatformAdminPayload) {
    this.editReactiveForm.reset({
      email: v?.email ?? '',
      fullName: v?.fullName ?? '',
      platformRole: v?.platformRole ?? 'SuperAdmin',
    });
  }

  credentialsResult: ReissueCredentialsResult | null = null;

  get windowOrigin(): string {
    return typeof window !== 'undefined' ? window.location.origin : '';
  }

  get activeAdminsCount(): number {
    return this.admins.filter((a) => a.isActive).length;
  }

  get filteredAdmins(): PlatformAdminItem[] {
    const q = this.searchQuery.trim().toLowerCase();
    return this.admins.filter((a) => {
      const matchSearch =
        !q ||
        a.username.toLowerCase().includes(q) ||
        (a.fullName && a.fullName.toLowerCase().includes(q)) ||
        a.email.toLowerCase().includes(q) ||
        a.platformRole.toLowerCase().includes(q);

      const matchRole =
        this.selectedRoleFilter === 'ALL' ||
        a.platformRole === this.selectedRoleFilter;

      const matchStatus =
        this.statusFilter === 'ALL' ||
        (this.statusFilter === 'ACTIVE' && a.isActive) ||
        (this.statusFilter === 'INACTIVE' && !a.isActive);

      return matchSearch && matchRole && matchStatus;
    });
  }

  async ngOnInit(): Promise<void> {
    await this.loadAll();
  }

  async loadAll(): Promise<void> {
    this.loading = true;
    this.error = '';
    this.cdr.markForCheck();
    ui.redraw();
    try {
      const adminsData = await this.superAdmin.getPlatformAdministrators();
      this.admins = adminsData || [];
      const uniqueRoles = Array.from(new Set(['SuperAdmin', ...this.admins.map((a) => a.platformRole).filter(Boolean)]));
      this.roles = uniqueRoles.map((code) => ({
        roleCode: code,
        roleName: code === 'SuperAdmin' ? 'Super Admin' : code,
      }));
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
    this.selectedRoleFilter = 'ALL';
    this.statusFilter = 'ALL';
    this.cdr.markForCheck();
  }

  exportCsv(): void {
    exportToCsv(
      'platform-administrators',
      this.filteredAdmins.map((a, idx) => ({
        '#': idx + 1,
        Username: a.username,
        'Full Name': a.fullName || '—',
        Email: a.email,
        'Platform Role': a.platformRole,
        Status: a.isActive ? 'Active' : 'Disabled',
        'Last Login': this.formatDate(a.lastLoginAtUtc),
      }))
    );
  }

  openCreateModal(): void {
    this.submittedCreate = false;
    this.createForm = {
      username: '',
      email: '',
      fullName: '',
      platformRole: this.roles[0]?.roleCode || 'SuperAdmin',
    };
    this.createModalError = '';
    this.showCreateModal = true;
    this.cdr.markForCheck();
  }

  closeCreateModal(): void {
    this.showCreateModal = false;
    this.createModalError = '';
    this.submittedCreate = false;
    this.cdr.markForCheck();
  }

  async submitCreate(): Promise<void> {
    this.submittedCreate = true;
    this.createModalError = '';
    this.createReactiveForm.markAllAsTouched();
    const v = this.createReactiveForm.getRawValue();

    if (!v.username.trim() || this.createReactiveForm.controls.username.invalid) {
      this.createModalError = 'Username must be at least 3 characters.';
      return;
    }
    if (!v.email.trim() || this.createReactiveForm.controls.email.invalid) {
      this.createModalError = 'Valid email address is required.';
      return;
    }
    if (!v.platformRole) {
      this.createModalError = 'Platform role is required.';
      return;
    }

    this.saving = true;
    this.cdr.markForCheck();
    try {
      await this.superAdmin.createPlatformAdmin({
        username: v.username.trim(),
        email: v.email.trim(),
        fullName: v.fullName?.trim() || undefined,
        platformRole: v.platformRole,
      });

      this.closeCreateModal();
      this.notice = `Platform administrator "${v.username}" created successfully.`;
      await this.loadAll();
    } catch (e) {
      this.createModalError = errorMessage(e);
    } finally {
      this.saving = false;
      this.cdr.markForCheck();
    }
  }

  openEditModal(admin: PlatformAdminItem): void {
    this.submittedEdit = false;
    this.editAdminId = admin.id;
    this.editAdminUsername = admin.username;
    this.editForm = {
      email: admin.email,
      fullName: admin.fullName || '',
      platformRole: admin.platformRole,
    };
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

  async submitEdit(): Promise<void> {
    this.submittedEdit = true;
    this.editModalError = '';
    this.editReactiveForm.markAllAsTouched();
    const v = this.editReactiveForm.getRawValue();

    if (!v.email.trim() || this.editReactiveForm.controls.email.invalid) {
      this.editModalError = 'Valid email address is required.';
      return;
    }
    if (!v.platformRole) {
      this.editModalError = 'Platform role is required.';
      return;
    }

    this.saving = true;
    this.cdr.markForCheck();
    try {
      await this.superAdmin.updatePlatformAdmin(this.editAdminId, {
        email: v.email.trim(),
        fullName: v.fullName?.trim() || undefined,
        platformRole: v.platformRole,
      });

      this.closeEditModal();
      this.notice = `Administrator "${this.editAdminUsername}" updated successfully.`;
      await this.loadAll();
    } catch (e) {
      this.editModalError = errorMessage(e);
    } finally {
      this.saving = false;
      this.cdr.markForCheck();
    }
  }

  toggleAdminStatus(admin: PlatformAdminItem): void {
    const action = admin.isActive ? 'deactivate' : 'activate';
    askThen(
      `Are you sure you want to ${action} administrator "${admin.username}"?`,
      async () => {
        this.togglingId = admin.id;
        this.cdr.markForCheck();
        try {
          await this.superAdmin.togglePlatformAdminStatus(admin.id);
          admin.isActive = !admin.isActive;
          this.notice = `Administrator "${admin.username}" ${admin.isActive ? 'activated' : 'deactivated'}.`;
        } catch (e) {
          this.error = errorMessage(e);
        } finally {
          this.togglingId = null;
          this.cdr.markForCheck();
        }
      }
    );
  }

  resetCredentials(admin: PlatformAdminItem): void {
    askThen(
      `Reset credentials for "${admin.username}"? This will invalidate current sessions and generate new temporary credentials.`,
      async () => {
        this.saving = true;
        this.cdr.markForCheck();
        try {
          const res = await this.superAdmin.resetPlatformAdminCredentials(
            admin.id
          );
          this.credentialsResult = res;
          this.notice = res.message;
        } catch (e) {
          this.error = errorMessage(e);
        } finally {
          this.saving = false;
          this.cdr.markForCheck();
        }
      }
    );
  }

  copyCredentials(username?: string, password?: string): void {
    if (!username || !password) return;
    const text = `Platform Administrator Credentials\nUsername: ${username}\nTemporary Password: ${password}\nURL: ${window.location.origin}/login`;
    void navigator.clipboard.writeText(text);
    this.notice = 'Credentials copied to clipboard.';
    this.cdr.markForCheck();
  }

  formatDate(isoString?: string | null): string {
    if (!isoString) return 'Never';
    return new Date(isoString).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
}
