import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { filter, timer } from 'rxjs';
import { Select } from 'primeng/select';
import { SelectButton } from 'primeng/selectbutton';
import { DatePicker } from 'primeng/datepicker';
import { FloatLabel } from 'primeng/floatlabel';
import { Column, DataTable, HmsCell, PageRequest } from '../../../shared/ui/data-table';
import { FilterBar } from '../../../shared/ui/filter-bar';
import { Kpi, KpiGrid } from '../../../shared/ui/kpi-grid';
import { StateBlock } from '../../../shared/ui/state-block';
import { ApiSession } from '../../../core/services/api-session';
import { exportToCsv } from '../../../shared/export-csv';
import { dateText } from '../../patients/patient-fields';
import { periodRange } from '../../patients/patient-list/patient-list';
import { DoctorPeriod, DoctorRow } from '../models/doctor.model';
import { DOCTOR_LABELS } from '../doctor-view/doctor-view';
import { DoctorActions } from '../store/doctor.actions';
import {
  selectDoctorFilters, selectDoctorPeriodCount, selectDoctorStatusCounts, selectDoctorTotal, selectDoctorTotalAll,
  selectDoctors, selectDoctorsError, selectDoctorsLoading, selectSpecializations,
} from '../store/doctor.selectors';

@Component({
  selector: 'app-doctor-list',
  standalone: true,
  imports: [DataTable, HmsCell, FilterBar, KpiGrid, StateBlock, FormsModule, DecimalPipe, Select, SelectButton, DatePicker, FloatLabel],
  templateUrl: './doctor-list.html',
  styleUrls: ['./doctor-list.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DoctorList implements OnInit {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly api = inject(ApiSession);

  readonly L = DOCTOR_LABELS;
  readonly dateText = (v: string) => dateText(v?.slice(0, 10));

  readonly doctors = this.store.selectSignal(selectDoctors);
  readonly totalRecords = this.store.selectSignal(selectDoctorTotal);
  readonly totalAll = this.store.selectSignal(selectDoctorTotalAll);
  readonly periodCount = this.store.selectSignal(selectDoctorPeriodCount);
  readonly statusCounts = this.store.selectSignal(selectDoctorStatusCounts);
  readonly specializations = this.store.selectSignal(selectSpecializations);
  readonly loading = this.store.selectSignal(selectDoctorsLoading);
  readonly error = this.store.selectSignal(selectDoctorsError);
  readonly filters = this.store.selectSignal(selectDoctorFilters);
  readonly period = computed(() => this.filters()?.period ?? 'all');

  readonly pageSize = computed(() => this.filters()?.pageSize ?? 10);
  readonly page = computed(() => this.filters()?.page ?? 1);
  readonly firstRow = computed(() => (this.page() - 1) * this.pageSize());
  readonly active = computed(() => this.statusCounts()['Active'] ?? 0);
  readonly inactive = computed(() => this.statusCounts()['Inactive'] ?? 0);

  readonly specialtyOptions = computed(() => [{ label: 'All specialties', value: '' }, ...this.specializations().map(s => ({ label: s, value: s }))]);
  readonly statusOptions = [{ label: 'All statuses', value: '' }, { label: 'Active', value: 'Active' }, { label: 'Inactive', value: 'Inactive' }];
  readonly pageSizeOptions = [10, 20, 50, 100];

  readonly columns: Column[] = [
    { field: 'name', header: this.L.name, sortable: true },
    { field: 'code', header: this.L.code, sortable: true },
    { field: 'specialty', header: this.L.specialty, sortable: true },
    { field: 'opFee', header: this.L.opFee },
    { field: 'ipFee', header: this.L.ipFee },
    { field: 'status', header: this.L.status, sortable: true },
    { field: 'added', header: this.L.added, sortable: true },
  ];

  readonly kpis = computed<Kpi[]>(() => [
    { label: 'Doctor Directory', value: this.totalAll(), caption: 'Total Doctors', icon: 'pi-id-card', tone: 'teal' as const },
    { label: 'Added', value: this.periodCount(), caption: `${this.periodText()}`, icon: 'pi-user-plus', tone: 'purple' as const },
    { label: 'Current View', value: this.totalRecords(), caption: 'Doctors Matching', icon: 'pi-search', tone: 'blue' as const },
    { label: `${this.L.status} split`, value: null, icon: 'pi-heart', tone: 'coral' as const,
      parts: [{ label: 'Active', value: this.active(), tone: 'done' as const }, { label: 'Inactive', value: this.inactive(), tone: 'female' as const }] },
  ]);

  search = '';
  specialtyFilter = '';
  statusFilter = '';
  customFrom: string | null = null;
  customTo: string | null = null;
  readonly todayDate = new Date();

  readonly periodOptions: { label: string; value: DoctorPeriod }[] = [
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

  get canManage() { return this.api.can('doctors.manage'); }

  ngOnInit(): void {
    const current = this.filters();
    this.search = current?.search ?? '';
    this.specialtyFilter = current?.specialty ?? '';
    this.statusFilter = current?.status ?? '';
    this.customFrom = current?.period === 'custom' ? current.from || null : null;
    this.customTo = current?.period === 'custom' ? current.to || null : null;
    this.store.dispatch(DoctorActions.loadDoctors({ filters: { page: 1 } }));

    timer(60000, 60000)
      .pipe(filter(() => !this.loading() && document.visibilityState === 'visible'), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.store.dispatch(DoctorActions.refreshDoctors()));
  }

  onSearchInput(val: string): void {
    this.search = val;
    this.store.dispatch(DoctorActions.searchChanged({ term: val }));
  }

  onSpecialtyChange(val: string): void {
    this.specialtyFilter = val ?? '';
    this.store.dispatch(DoctorActions.loadDoctors({ filters: { specialty: this.specialtyFilter, page: 1 } }));
  }

  onStatusChange(val: string): void {
    this.statusFilter = val ?? '';
    this.store.dispatch(DoctorActions.loadDoctors({ filters: { status: this.statusFilter, page: 1 } }));
  }

  onPeriodChange(period: DoctorPeriod | null): void {
    if (!period) return;
    if (period === 'custom') { this.store.dispatch(DoctorActions.loadDoctors({ filters: { period: 'custom' } })); return; }
    this.customFrom = this.customTo = null;
    const { from, to } = periodRange(period);
    this.store.dispatch(DoctorActions.loadDoctors({ filters: { period, from, to, page: 1 } }));
  }

  onCustomDatesChange(): void {
    if (!this.customFrom && !this.customTo) return;
    this.store.dispatch(DoctorActions.loadDoctors({ filters: { period: 'custom', from: this.customFrom ?? '', to: this.customTo ?? '', page: 1 } }));
  }

  onPage(event: PageRequest): void {
    const rows = event.rows;
    const page = Math.floor(event.first / rows) + 1;
    const field = event.sortField ?? undefined;
    this.store.dispatch(DoctorActions.loadDoctors({ filters: { page, pageSize: rows, ...(field ? { sortField: field, sortOrder: event.sortOrder } : {}) } }));
  }

  get hasFilters(): boolean {
    const f = this.filters();
    return !!(this.search || this.specialtyFilter || this.statusFilter || (f && f.period && f.period !== 'all'));
  }

  resetFilters(): void {
    this.search = this.specialtyFilter = this.statusFilter = '';
    this.customFrom = this.customTo = null;
    this.store.dispatch(DoctorActions.resetFilters());
    this.store.dispatch(DoctorActions.loadDoctors({}));
  }

  refresh(): void {
    if (this.loading()) return;
    this.store.dispatch(DoctorActions.refreshDoctors());
  }

  initials(name: string): string {
    return name.split(' ').filter(Boolean).slice(0, 2).map(s => s[0]).join('').toUpperCase();
  }

  trackDoctor = (_: number, d: DoctorRow) => d.apiId;
  view(d: DoctorRow): void { void this.router.navigate(['/doctors', d.apiId, 'view']); }
  edit(d: DoctorRow): void { void this.router.navigate(['/doctors', d.apiId, 'edit']); }
  add(): void { void this.router.navigate(['/doctors/new']); }

  exportCsv(): void {
    exportToCsv('doctors.csv', this.doctors().map((d, i) => ({
      '#': this.firstRow() + i + 1,
      [DOCTOR_LABELS.code]: d.code, [DOCTOR_LABELS.name]: d.name, [DOCTOR_LABELS.specialty]: d.specialty,
      [DOCTOR_LABELS.opFee]: d.opFee, [DOCTOR_LABELS.ipFee]: d.ipFee, [DOCTOR_LABELS.status]: d.active ? 'Active' : 'Inactive',
      [DOCTOR_LABELS.added]: d.createdAtUtc.slice(0, 10),
    })));
  }
}
