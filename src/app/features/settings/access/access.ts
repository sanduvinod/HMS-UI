import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DecimalPipe } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Store } from '@ngrx/store';
import { Select } from 'primeng/select';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { FloatLabel } from 'primeng/floatlabel';
import { Checkbox } from 'primeng/checkbox';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { ApiSession, errorMessage } from '../../../core/services/api-session';
import { HospitalConfig } from '../../../core/services/hospital-config';
import { PickOrAdd } from '../../../shared/pick-or-add/pick-or-add';
import { askThen } from '../../../shared/confirm';
import { exportToCsv } from '../../../shared/export-csv';
import { Column, DataTable, HmsCell, PageRequest } from '../../../shared/ui/data-table';
import { FilterBar } from '../../../shared/ui/filter-bar';
import { Kpi, KpiGrid } from '../../../shared/ui/kpi-grid';
import { StateBlock } from '../../../shared/ui/state-block';
import { SettingsActions } from '../store/settings.actions';
import { RoleRow } from '../store/settings.model';
import { selectPermissions, selectRoles, selectSettingsSaving } from '../store/settings.selectors';

interface AuditInfo { id: string; occurredAtUtc: string; actorUsername: string | null; action: string; entityType: string; entityId: string | null; detailsJson: string | null }

export const ROLE_LABELS = { role: 'Role', department: 'Department', module: 'Sidebar Module', coverage: 'Coverage', status: 'Status', description: 'Description' } as const;

@Component({
  selector: 'app-access',
  standalone: true,
  imports: [FormsModule, ReactiveFormsModule, DecimalPipe, Select, Dialog, InputText, FloatLabel, Checkbox, ToggleSwitch, PickOrAdd, DataTable, HmsCell, FilterBar, KpiGrid, StateBlock],
  templateUrl: './access.html',
  styleUrls: ['../../patients/patient-view/patient-view.css', './access.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Access implements OnInit {
  private readonly store = inject(Store);
  private readonly fb = inject(FormBuilder);
  readonly config = inject(HospitalConfig);
  readonly api = inject(ApiSession);
  readonly L = ROLE_LABELS;

  readonly slice = this.store.selectSignal(selectRoles);
  readonly permissions = this.store.selectSignal(selectPermissions);
  readonly saving = this.store.selectSignal(selectSettingsSaving);
  readonly roles = computed(() => this.slice().items);
  readonly loading = computed(() => this.slice().loading);
  readonly error = computed(() => this.slice().error);
  readonly total = computed(() => this.slice().total);
  readonly totalAll = computed(() => this.slice().totalAll);
  readonly counts = computed(() => this.slice().counts);
  readonly pageSize = computed(() => this.slice().filters.pageSize);
  readonly firstRow = computed(() => (this.slice().filters.page - 1) * this.pageSize());
  readonly roleColumns: Column[] = [
    { field: 'name', header: ROLE_LABELS.role, sortable: true },
    { field: 'department', header: ROLE_LABELS.department },
    { field: 'permissions', header: ROLE_LABELS.coverage, sortable: true },
    { field: 'status', header: ROLE_LABELS.status, sortable: true },
  ];
  readonly auditColumns: Column[] = [
    { field: 'occurredAtUtc', header: 'Date / Time', sortable: true },
    { field: 'action', header: 'Action', sortable: true },
    { field: 'actor', header: 'Performed By' },
    { field: 'entityType', header: 'Entity' },
    { field: 'details', header: 'Details' },
  ];
  readonly kpis = computed<Kpi[]>(() => [
    { label: 'Total Roles', value: this.totalAll(), caption: `${this.counts()['usersAssigned'] || 0} user assignments`, icon: 'pi-lock', tone: 'teal' },
    { label: 'Active', value: this.counts()['activeCount'] || 0, caption: 'Can be given to users', icon: 'pi-check-circle', tone: 'blue' },
    { label: 'Inactive', value: this.counts()['inactiveCount'] || 0, caption: 'Switched off', icon: 'pi-ban', tone: 'coral' },
    { label: 'Departments', value: this.counts()['departmentCount'] || 0, caption: 'Roles are grouped by these', icon: 'pi-sitemap', tone: 'purple' },
  ]);
  readonly modules = computed(() => [...new Set(this.permissions().map(p => p.module))]);

  readonly pageSizeOptions = [10, 20, 50];
  readonly statusOptions = [{ label: 'All statuses', value: '' }, { label: 'Active', value: 'Active' }, { label: 'Inactive', value: 'Inactive' }];
  get departmentFilterOptions() {
    return [{ label: 'All departments', value: '' }, { label: 'No department', value: 'none' }, ...this.config.departments.map(d => ({ label: d, value: d }))];
  }
  get moduleOptions() { return this.config.navigationModules.map(m => ({ label: m, value: m })); }

  search = '';
  departmentFilter = '';
  statusFilter = '';

  readonly view = signal<'roles' | 'audit'>('roles');

  readonly showRole = signal(false);
  readonly editing = signal<RoleRow | null>(null);
  readonly submitted = signal(false);
  readonly draftPermissions = signal<ReadonlySet<string>>(new Set());
  readonly roleForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    description: ['', Validators.maxLength(300)],
    department: [''],
    module: [''],
    isActive: [true],
  });

  audit: AuditInfo[] = [];
  readonly auditLoading = signal(false);
  readonly auditError = signal('');
  auditSearch = '';

  get canManage() { return this.api.can('roles.manage'); }
  get canSeeAudit() { return this.api.can('audit.read'); }
  get departmentRequired() { const r = this.editing(); return !r || !!r.department; }

  constructor() {
    this.roleForm.controls.department.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.onDepartmentChange());
  }

  ngOnInit(): void {
    this.store.dispatch(SettingsActions.loadPage({ slice: 'roles', filters: { page: 1 } }));
    this.store.dispatch(SettingsActions.loadPermissions());
  }

  get hasFilters() { return !!(this.search || this.departmentFilter || this.statusFilter); }
  onSearchInput(v: string) { this.search = v; this.store.dispatch(SettingsActions.searchChanged({ slice: 'roles', term: v })); }
  onDepartment(v: string) { this.departmentFilter = v ?? ''; this.store.dispatch(SettingsActions.loadPage({ slice: 'roles', filters: { department: this.departmentFilter, page: 1 } })); }
  onStatus(v: string) { this.statusFilter = v ?? ''; this.store.dispatch(SettingsActions.loadPage({ slice: 'roles', filters: { status: this.statusFilter, page: 1 } })); }
  onPage(e: PageRequest) {
    const page = Math.floor(e.first / e.rows) + 1;
    this.store.dispatch(SettingsActions.loadPage({ slice: 'roles', filters: { page, pageSize: e.rows, ...(e.sortField ? { sortField: e.sortField, sortOrder: e.sortOrder } : {}) } }));
  }
  resetFilters() { this.search = this.departmentFilter = this.statusFilter = ''; this.store.dispatch(SettingsActions.resetFilters({ slice: 'roles' })); this.store.dispatch(SettingsActions.loadPage({ slice: 'roles' })); }
  refresh() { if (!this.loading()) this.store.dispatch(SettingsActions.refreshPage({ slice: 'roles' })); }
  trackRole = (_: number, r: RoleRow) => r.id;

  exportCsv() {
    exportToCsv('roles-and-access.csv', this.roles().map((r, i) => ({
      '#': this.firstRow() + i + 1, [ROLE_LABELS.role]: r.name, [ROLE_LABELS.department]: r.department || '—', [ROLE_LABELS.module]: r.module || '—',
      [ROLE_LABELS.description]: r.description || '', Permissions: r.permissionCount, Users: r.userCount, [ROLE_LABELS.status]: r.isActive ? 'Active' : 'Inactive',
    })));
  }

  openHistory(r: RoleRow) { this.store.dispatch(SettingsActions.openHistory({ target: { kind: 'role', id: r.id, title: r.name } })); }

  private defaultModule(dept: string): string { return this.config.departmentModules[dept]?.[0] || this.config.navigationModules[0] || 'Dashboard'; }

  openRole(r?: RoleRow) {
    this.editing.set(r ?? null);
    this.submitted.set(false);
    this.roleForm.reset({ name: r?.name ?? '', description: r?.description ?? '', department: r?.department ?? '', module: r?.module ?? '', isActive: r?.isActive ?? true });
    this.draftPermissions.set(new Set(r?.permissions ?? []));
    this.showRole.set(true);
  }
  closeRole() { this.showRole.set(false); this.editing.set(null); }

  onDepartmentChange() {
    const c = this.roleForm.controls;
    if (c.department.value && !c.module.value) c.module.setValue(this.defaultModule(c.department.value.trim()));
  }

  togglePermission(code: string, on: boolean) {
    const s = new Set(this.draftPermissions());
    if (on) s.add(code); else s.delete(code);
    this.draftPermissions.set(s);
  }
  toggleModule(module: string, on: boolean) {
    const s = new Set(this.draftPermissions());
    for (const p of this.permissions().filter(x => x.module === module)) { if (on) s.add(p.code); else s.delete(p.code); }
    this.draftPermissions.set(s);
  }
  inModule(module: string) { return this.permissions().filter(p => p.module === module); }
  moduleAll(module: string) { const codes = this.inModule(module); return codes.length > 0 && codes.every(p => this.draftPermissions().has(p.code)); }
  moduleSome(module: string) { const n = this.inModule(module).filter(p => this.draftPermissions().has(p.code)).length; return n > 0 && n < this.inModule(module).length; }

  fieldError(name: 'name' | 'department' | 'module'): string {
    if (!this.submitted()) return '';
    const c = this.roleForm.controls;
    if (name === 'name') return c.name.value.trim().length >= 2 ? '' : 'Enter a role name of at least 2 characters.';
    if (name === 'department') {
      const d = c.department.value.trim();
      if (!d) return this.departmentRequired ? 'Choose a department, or add a new one.' : '';
      return d.length < 2 || d.length > 80 ? 'Department must be 2 to 80 characters.' : '';
    }
    return c.department.value.trim() && !c.module.value ? 'Choose the sidebar module this role opens first.' : '';
  }

  saveRole() {
    this.submitted.set(true);
    if (this.fieldError('name') || this.fieldError('department') || this.fieldError('module')) return;
    const v = this.roleForm.getRawValue();
    const r = this.editing();
    const dept = v.department.trim();
    const existing = this.config.departments.find(d => d.toLowerCase() === dept.toLowerCase());
    this.store.dispatch(SettingsActions.saveRole({
      id: r?.id ?? null,
      form: {
        name: v.name.trim(), description: v.description.trim(), department: existing ?? dept, module: v.module, isActive: v.isActive,
        permissions: [...this.draftPermissions()], version: r?.version ?? null, newDepartment: !!dept && !existing,
      },
    }));
    this.closeRole();
  }

  retire() {
    const r = this.editing();
    if (!r) return;
    askThen(`Retire the role "${r.name}"? ${r.userCount ? r.userCount + ' user(s) will lose it.' : 'No users hold it.'}`, () => {
      this.store.dispatch(SettingsActions.retireRole({ id: r.id, name: r.name }));
      this.closeRole();
    });
  }

  async openAudit() {
    this.view.set('audit');
    this.auditLoading.set(true);
    this.auditError.set('');
    try { this.audit = await this.api.request<AuditInfo[]>('GET', '/access/audit?take=100'); }
    catch (e) { this.auditError.set(errorMessage(e)); }
    this.auditLoading.set(false);
  }
  private auditMemo: { src: AuditInfo[]; q: string; out: AuditInfo[] } | null = null;
  get filteredAudit() {
    const q = this.auditSearch.trim().toLowerCase();
    if (this.auditMemo && this.auditMemo.src === this.audit && this.auditMemo.q === q) return this.auditMemo.out;
    const out = this.computeAudit(q);
    this.auditMemo = { src: this.audit, q, out };
    return out;
  }
  private computeAudit(q: string) {
    return this.audit.filter(a => !q || [a.action, a.actorUsername || 'system', a.entityType, a.detailsJson || ''].join(' ').toLowerCase().includes(q));
  }
  exportAuditCsv() {
    exportToCsv('access-audit.csv', this.filteredAudit.map((a, i) => ({ '#': i + 1, Timestamp: this.when(a.occurredAtUtc), Action: a.action, 'Performed By': a.actorUsername || 'system', Entity: a.entityType, Details: this.details(a.detailsJson) })));
  }
  when(iso: string) { return new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
  details(json: string | null) {
    if (!json) return '';
    try {
      return Object.entries(JSON.parse(json)).map(([k, v]) => k + ': ' + (Array.isArray(v) ? v.length + ' item(s)' : typeof v === 'object' && v ? '…' : v)).join(' · ');
    } catch { return json; }
  }
}
