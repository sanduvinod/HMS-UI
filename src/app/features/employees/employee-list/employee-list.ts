import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Dialog } from 'primeng/dialog';
import { Textarea } from 'primeng/textarea';
import { Column, DataTable, HmsCell, PageRequest } from '../../../shared/ui/data-table';
import { FilterBar } from '../../../shared/ui/filter-bar';
import { Kpi, KpiGrid } from '../../../shared/ui/kpi-grid';
import { StateBlock } from '../../../shared/ui/state-block';
import { StoredFile } from '../../../shared/stored-file';
import { confirmAsk } from '../../../shared/confirm';
import { issuedTemporaryPasswords } from '../employees-api';
import { selectEmployeeSaving, selectEmployeeSaveSuccess, selectIssuedLogin } from '../store/employee.selectors';
import { Store } from '@ngrx/store';
import { filter, timer } from 'rxjs';
import { Select } from 'primeng/select';
import { SelectButton } from 'primeng/selectbutton';
import { DatePicker } from 'primeng/datepicker';
import { FloatLabel } from 'primeng/floatlabel';
import { ApiSession } from '../../../core/services/api-session';
import { exportToCsv } from '../../../shared/export-csv';
import { dateText } from '../../patients/patient-fields';
import { periodRange } from '../../patients/patient-list/patient-list';
import { EmployeePeriod, EmployeeRow } from '../models/employee.model';
import { EMPLOYEE_LABELS } from '../employee-view/employee-view';
import { EmployeeActions } from '../store/employee.actions';
import {
  selectEmployeeFilters, selectEmployeePeriodCount, selectEmployeeStatusCounts, selectEmployeeTotal, selectEmployeeTotalAll,
  selectEmployees, selectEmployeesError, selectEmployeesLoading, selectDepartments,
} from '../store/employee.selectors';

@Component({
  selector: 'app-employee-list',
  standalone: true,
  imports: [DataTable, HmsCell, FilterBar, KpiGrid, StateBlock, FormsModule, DecimalPipe, Select, SelectButton, DatePicker, FloatLabel, Dialog, Textarea, StoredFile],
  templateUrl: './employee-list.html',
  styleUrls: ['./employee-list.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmployeeList implements OnInit {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly api = inject(ApiSession);

  readonly L = EMPLOYEE_LABELS;
  readonly dateText = (v: string) => dateText(v?.slice(0, 10));

  readonly employees = this.store.selectSignal(selectEmployees);
  readonly totalRecords = this.store.selectSignal(selectEmployeeTotal);
  readonly totalAll = this.store.selectSignal(selectEmployeeTotalAll);
  readonly periodCount = this.store.selectSignal(selectEmployeePeriodCount);
  readonly statusCounts = this.store.selectSignal(selectEmployeeStatusCounts);
  readonly departments = this.store.selectSignal(selectDepartments);
  readonly loading = this.store.selectSignal(selectEmployeesLoading);
  readonly error = this.store.selectSignal(selectEmployeesError);
  readonly filters = this.store.selectSignal(selectEmployeeFilters);
  readonly saving = this.store.selectSignal(selectEmployeeSaving);
  readonly saved = this.store.selectSignal(selectEmployeeSaveSuccess);
  readonly issued = this.store.selectSignal(selectIssuedLogin);
  readonly period = computed(() => this.filters()?.period ?? 'all');

  readonly pageSize = computed(() => this.filters()?.pageSize ?? 10);
  readonly page = computed(() => this.filters()?.page ?? 1);
  readonly firstRow = computed(() => (this.page() - 1) * this.pageSize());
  readonly active = computed(() => this.statusCounts()['Active'] ?? 0);
  readonly inactive = computed(() => this.statusCounts()['Inactive'] ?? 0);

  readonly departmentOptions = computed(() => [{ label: 'All departments', value: '' }, ...this.departments().map(s => ({ label: s, value: s }))]);
  readonly statusOptions = [{ label: 'All statuses', value: '' }, { label: 'Active', value: 'Active' }, { label: 'Inactive', value: 'Inactive' }];
  readonly pageSizeOptions = [10, 20, 50, 100];

  readonly columns: Column[] = [
    { field: 'name', header: this.L.name, sortable: true },
    { field: 'code', header: this.L.code, sortable: true },
    { field: 'department', header: `${this.L.department} / ${this.L.role}`, sortable: true },
    { field: 'username', header: this.L.username },
    { field: 'c4', header: 'Contact' },
    { field: 'joined', header: this.L.joined, sortable: true },
    { field: 'status', header: this.L.status, sortable: true },
  ];

  readonly kpis = computed<Kpi[]>(() => [
    { label: 'Employee Directory', value: this.totalAll(), caption: 'Total Employees', icon: 'pi-id-card', tone: 'teal' as const },
    { label: 'Joined', value: this.periodCount(), caption: `${this.periodText()}`, icon: 'pi-user-plus', tone: 'purple' as const },
    { label: 'Current View', value: this.totalRecords(), caption: 'Employees Matching', icon: 'pi-search', tone: 'blue' as const },
    { label: `${this.L.status} split`, value: null, icon: 'pi-heart', tone: 'coral' as const,
      parts: [{ label: 'Active', value: this.active(), tone: 'done' as const }, { label: 'Inactive', value: this.inactive(), tone: 'female' as const }] },
  ]);

  statusTarget: EmployeeRow | null = null;
  statusReason = '';
  statusSubmitted = false;
  certTarget: EmployeeRow | null = null;
  search = '';
  departmentFilter = '';
  statusFilter = '';
  customFrom: string | null = null;
  customTo: string | null = null;
  readonly todayDate = new Date();

  readonly periodOptions: { label: string; value: EmployeePeriod }[] = [
    { label: 'All', value: 'all' }, { label: 'Today', value: 'today' }, { label: 'This Week', value: 'week' },
    { label: 'This Month', value: 'month' }, { label: 'This Year', value: 'year' }, { label: 'Custom', value: 'custom' },
  ];

  readonly periodText = computed(() => {
    switch (this.period()) {
      case 'today': return 'Today';
      case 'week': return 'This Week';
      case 'month': return 'This Month';
      case 'year': return 'This Year';
      case 'custom': {
        const f = this.filters();
        return f?.from || f?.to ? `${dateText(f?.from)} to ${dateText(f?.to)}` : 'In The Chosen Dates';
      }
      default: return 'In Total';
    }
  });

  tempPassword(e: EmployeeRow): string {
    return (e.mustChangePassword && e.username && issuedTemporaryPasswords.get(e.username)) || '';
  }
  canResetLogin(e: EmployeeRow): boolean { return !!e.userId && this.api.can('users.manage'); }

  resetLogin(e: EmployeeRow): void {
    confirmAsk('Issue a new temporary password for ' + e.name + '? The current one stops working.').then(ok => {
      if (ok) this.store.dispatch(EmployeeActions.resetLogin({ employee: e }));
    });
  }

  askStatus(e: EmployeeRow): void { this.statusTarget = e; this.statusReason = ''; this.statusSubmitted = false; }
  closeStatus(): void { this.statusTarget = null; }
  confirmStatus(): void {
    this.statusSubmitted = true;
    if (!this.statusReason.trim() || !this.statusTarget) return;
    this.store.dispatch(EmployeeActions.changeStatus({ apiId: this.statusTarget.apiId, reason: this.statusReason.trim() }));
    this.statusTarget = null;
  }
  clearIssued(): void { this.store.dispatch(EmployeeActions.clearIssued()); }
  copyIssued(): void {
    const i = this.issued();
    if (i) void navigator.clipboard?.writeText(`Username: ${i.username}
Temporary password: ${i.temporaryPassword}`);
  }

  get canManage() { return this.api.can('employees.manage'); }

  ngOnInit(): void {
    const current = this.filters();
    this.search = current?.search ?? '';
    this.departmentFilter = current?.department ?? '';
    this.statusFilter = current?.status ?? '';
    this.customFrom = current?.period === 'custom' ? current.from || null : null;
    this.customTo = current?.period === 'custom' ? current.to || null : null;
    this.store.dispatch(EmployeeActions.loadEmployees({ filters: { page: 1 } }));

    timer(60000, 60000)
      .pipe(filter(() => !this.loading() && document.visibilityState === 'visible'), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.store.dispatch(EmployeeActions.refreshEmployees()));
  }

  onSearchInput(val: string): void {
    this.search = val;
    this.store.dispatch(EmployeeActions.searchChanged({ term: val }));
  }

  onDepartmentChange(val: string): void {
    this.departmentFilter = val ?? '';
    this.store.dispatch(EmployeeActions.loadEmployees({ filters: { department: this.departmentFilter, page: 1 } }));
  }

  onStatusChange(val: string): void {
    this.statusFilter = val ?? '';
    this.store.dispatch(EmployeeActions.loadEmployees({ filters: { status: this.statusFilter, page: 1 } }));
  }

  onPeriodChange(period: EmployeePeriod | null): void {
    if (!period) return;
    if (period === 'custom') { this.store.dispatch(EmployeeActions.loadEmployees({ filters: { period: 'custom' } })); return; }
    this.customFrom = this.customTo = null;
    const { from, to } = periodRange(period);
    this.store.dispatch(EmployeeActions.loadEmployees({ filters: { period, from, to, page: 1 } }));
  }

  onCustomDatesChange(): void {
    if (!this.customFrom && !this.customTo) return;
    this.store.dispatch(EmployeeActions.loadEmployees({ filters: { period: 'custom', from: this.customFrom ?? '', to: this.customTo ?? '', page: 1 } }));
  }

  onPage(event: PageRequest): void {
    const rows = event.rows;
    const page = Math.floor(event.first / rows) + 1;
    const field = event.sortField ?? undefined;
    this.store.dispatch(EmployeeActions.loadEmployees({ filters: { page, pageSize: rows, ...(field ? { sortField: field, sortOrder: event.sortOrder } : {}) } }));
  }

  get hasFilters(): boolean {
    const f = this.filters();
    return !!(this.search || this.departmentFilter || this.statusFilter || (f && f.period && f.period !== 'all'));
  }

  resetFilters(): void {
    this.search = this.departmentFilter = this.statusFilter = '';
    this.customFrom = this.customTo = null;
    this.store.dispatch(EmployeeActions.resetFilters());
    this.store.dispatch(EmployeeActions.loadEmployees({}));
  }

  refresh(): void {
    if (this.loading()) return;
    this.store.dispatch(EmployeeActions.refreshEmployees());
  }

  initials(name: string): string {
    return name.split(' ').filter(Boolean).slice(0, 2).map(s => s[0]).join('').toUpperCase();
  }

  trackEmployee = (_: number, d: EmployeeRow) => d.apiId;
  view(d: EmployeeRow): void { void this.router.navigate(['/employees', d.apiId, 'view']); }
  edit(d: EmployeeRow): void { void this.router.navigate(['/employees', d.apiId, 'edit']); }
  add(): void { void this.router.navigate(['/employees/new']); }

  exportCsv(): void {
    exportToCsv('employees.csv', this.employees().map((d, i) => ({
      '#': this.firstRow() + i + 1,
      [EMPLOYEE_LABELS.code]: d.code, [EMPLOYEE_LABELS.name]: d.name, [EMPLOYEE_LABELS.department]: d.department,
      [EMPLOYEE_LABELS.role]: d.role, [EMPLOYEE_LABELS.phone]: d.phone, [EMPLOYEE_LABELS.email]: d.email,
      [EMPLOYEE_LABELS.joined]: d.joined, [EMPLOYEE_LABELS.status]: d.active ? 'Active' : 'Inactive',
      'Certificates': d.licences.length,
    })));
  }
}
