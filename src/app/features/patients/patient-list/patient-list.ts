import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject } from '@angular/core';
import { titledName } from '../patient-titles';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { filter, timer } from 'rxjs';
import { Select } from 'primeng/select';
import { SelectButton } from 'primeng/selectbutton';
import { DatePicker } from 'primeng/datepicker';
import { Column, DataTable, HmsCell, PageRequest } from '../../../shared/ui/data-table';
import { StateBlock } from '../../../shared/ui/state-block';
import { FilterBar } from '../../../shared/ui/filter-bar';
import { Kpi, KpiGrid } from '../../../shared/ui/kpi-grid';
import { FloatLabel } from 'primeng/floatlabel';
import { Toast } from '../../../shared/toast/toast';
import { exportToCsv } from '../../../shared/export-csv';
import { ApiSession } from '../../../core/services/api-session';
import { PatientNotice } from '../patient-notice';
import { Patient } from '../patient-store';
import { PatientPeriod } from '../models/patient.model';
import { PATIENT_LABELS, ageText, ageYears, dateText } from '../patient-fields';
import { PatientActions } from '../store/patient.actions';
import {
  selectAutoRefreshEnabled,
  selectGenderCounts,
  selectPatientFilters,
  selectPatientPeriod,
  selectPatients,
  selectPatientsError,
  selectPatientsLoading,
  selectPatientsRefreshing,
  selectPeriodCount,
  selectTotalAll,
  selectTotalPatients,
} from '../store/patient.selectors';

function iso(d: Date): string {
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}

export function periodRange(period: PatientPeriod, now = new Date()): { from: string; to: string } {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  switch (period) {
    case 'today':
      return { from: iso(today), to: iso(today) };
    case 'week': {
      const monday = new Date(today);
      monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
      return { from: iso(monday), to: iso(today) };
    }
    case 'month':
      return { from: iso(new Date(today.getFullYear(), today.getMonth(), 1)), to: iso(today) };
    case 'year':
      return { from: iso(new Date(today.getFullYear(), 0, 1)), to: iso(today) };
    default:
      return { from: '', to: '' };
  }
}

@Component({
  selector: 'app-patient-list',
  standalone: true,
  imports: [FormsModule, DecimalPipe, Toast, DataTable, HmsCell, StateBlock, FilterBar, KpiGrid, Select, SelectButton, DatePicker, FloatLabel],
  templateUrl: './patient-list.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientList implements OnInit {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly noticeBoard = inject(PatientNotice, { optional: true });
  private readonly destroyRef = inject(DestroyRef);
  private readonly api = inject(ApiSession);

  readonly L = PATIENT_LABELS;
  readonly ageText = ageText;
  readonly ageYears = ageYears;
  readonly dateText = dateText;

  readonly patients = this.store.selectSignal(selectPatients);
  readonly totalRecords = this.store.selectSignal(selectTotalPatients);
  readonly totalAll = this.store.selectSignal(selectTotalAll);
  readonly periodCount = this.store.selectSignal(selectPeriodCount);
  readonly genderCounts = this.store.selectSignal(selectGenderCounts);
  readonly loading = this.store.selectSignal(selectPatientsLoading);
  readonly refreshing = this.store.selectSignal(selectPatientsRefreshing);
  readonly error = this.store.selectSignal(selectPatientsError);
  readonly filters = this.store.selectSignal(selectPatientFilters);
  readonly period = this.store.selectSignal(selectPatientPeriod);
  readonly autoRefresh = this.store.selectSignal(selectAutoRefreshEnabled);

  readonly pageSize = computed(() => this.filters()?.pageSize ?? 10);
  readonly page = computed(() => this.filters()?.page ?? 1);
  readonly firstRow = computed(() => (this.page() - 1) * this.pageSize());

  readonly female = computed(() => this.genderCounts()['Female'] ?? 0);
  readonly male = computed(() => this.genderCounts()['Male'] ?? 0);
  readonly otherGender = computed(() => {
    const c = this.genderCounts();
    return Object.entries(c).filter(([k]) => k !== 'Female' && k !== 'Male').reduce((n, [, v]) => n + v, 0);
  });

  search = '';
  sexFilter = '';
  customFrom: string | null = null;
  customTo: string | null = null;
  readonly todayDate = new Date();

  readonly periodOptions: { label: string; value: PatientPeriod }[] = [
    { label: 'All', value: 'all' },
    { label: 'Today', value: 'today' },
    { label: 'This Week', value: 'week' },
    { label: 'This Month', value: 'month' },
    { label: 'This Year', value: 'year' },
    { label: 'Custom', value: 'custom' },
  ];

  readonly sexOptions = [
    { label: 'All patients', value: '' },
    { label: 'Female', value: 'Female' },
    { label: 'Male', value: 'Male' },
    { label: 'Other', value: 'Other' },
  ];

  readonly pageSizeOptions = [10, 20, 50, 100];

  readonly kpis = computed<Kpi[]>(() => [
    { label: 'Patient Directory', value: this.totalAll(), caption: 'Total Records', icon: 'pi-id-card' },
    { label: 'Registered', value: this.periodCount(), caption: this.periodText(), icon: 'pi-user-plus' },
    { label: 'Current View', value: this.totalRecords(), caption: 'Patients Matching', icon: 'pi-search' },
    {
      label: 'Gender split', value: null, icon: 'pi-users',
      parts: [
        { label: 'Female', value: this.female(), tone: 'female' as const },
        { label: 'Male', value: this.male(), tone: 'male' as const },
        ...(this.otherGender() ? [{ label: 'Other', value: this.otherGender(), tone: 'other' as const }] : []),
      ],
    },
  ]);

  readonly columns: Column[] = [
    { field: 'name', header: PATIENT_LABELS.name, sortable: true },
    { field: 'id', header: PATIENT_LABELS.uhid, sortable: true },
    { field: 'age', header: PATIENT_LABELS.age },
    { field: 'phone', header: PATIENT_LABELS.phone, sortable: true, mono: true },
    { field: 'city', header: PATIENT_LABELS.city, sortable: true },
    { field: 'registered', header: PATIENT_LABELS.registered, sortable: true },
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

  notice = this.noticeBoard?.take() ?? '';

  get canRegister() { return this.api.can('patients.create'); }
  get canEditPatients() { return this.api.can('patients.update'); }

  ngOnInit(): void {
    const q = this.route.snapshot.queryParamMap.get('q') ?? '';
    const current = this.filters();
    this.search = q || current?.search || '';
    this.sexFilter = current?.gender ?? '';
    this.customFrom = current?.period === 'custom' ? current.from ?? null : null;
    this.customTo = current?.period === 'custom' ? current.to ?? null : null;

    this.store.dispatch(PatientActions.loadPatients({ filters: { search: this.search, page: 1 } }));

    timer(60000, 60000)
      .pipe(
        filter(() => this.autoRefresh() && !this.loading() && !this.refreshing() && document.visibilityState === 'visible'),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(() => this.store.dispatch(PatientActions.refreshPatients()));
  }

  onSearchInput(val: string): void {
    this.search = val;
    this.store.dispatch(PatientActions.searchChanged({ term: val }));
  }

  onSexFilterChange(val: string): void {
    this.sexFilter = val ?? '';
    this.store.dispatch(PatientActions.loadPatients({ filters: { gender: this.sexFilter, page: 1 } }));
  }

  onPeriodChange(period: PatientPeriod | null): void {
    if (!period) return;
    if (period === 'custom') {
      this.store.dispatch(PatientActions.setFilters({ filters: { period: 'custom' } }));
      return;
    }
    this.customFrom = this.customTo = null;
    const { from, to } = periodRange(period);
    this.store.dispatch(PatientActions.loadPatients({ filters: { period, from, to, page: 1 } }));
  }

  onCustomDatesChange(): void {
    if (!this.customFrom && !this.customTo) return;
    this.store.dispatch(
      PatientActions.loadPatients({
        filters: { period: 'custom', from: this.customFrom ?? '', to: this.customTo ?? '', page: 1 },
      })
    );
  }

  onPage(e: PageRequest): void {
    const page = Math.floor(e.first / e.rows) + 1;
    this.store.dispatch(
      PatientActions.loadPatients({
        filters: { page, pageSize: e.rows, ...(e.sortField ? { sortField: e.sortField, sortOrder: e.sortOrder } : {}) },
      })
    );
  }

  get hasFilters(): boolean {
    const f = this.filters();
    return !!(this.search || this.sexFilter || (f && f.period && f.period !== 'all'));
  }

  resetFilters(): void {
    this.search = '';
    this.sexFilter = '';
    this.customFrom = this.customTo = null;
    this.store.dispatch(PatientActions.resetFilters());
    this.store.dispatch(PatientActions.loadPatients({}));
  }

  refresh(): void {
    if (this.loading() || this.refreshing()) return;
    this.store.dispatch(PatientActions.refreshPatients());
  }

  readonly titledName = titledName;

  initials(name: string): string {
    return name.split(' ').filter(Boolean).slice(0, 2).map(s => s[0]).join('').toUpperCase();
  }

  trackPatient = (_: number, p: Patient) => p.apiId ?? p.id;

  view(p: Patient): void {
    if (p.apiId) void this.router.navigate(['/patients', p.apiId, 'view']);
  }

  editPatient(p: Patient): void {
    if (p.apiId) void this.router.navigate(['/patients', p.apiId, 'edit']);
  }

  openRegistration(): void {
    void this.router.navigate(['/patients/register']);
  }

  exportCsv(): void {
    exportToCsv(
      'patients.csv',
      this.patients().map((p, i) => ({
        '#': this.firstRow() + i + 1,
        [PATIENT_LABELS.uhid]: p.id,
        [PATIENT_LABELS.name]: titledName(p),
        [PATIENT_LABELS.age]: ageYears(p) ?? '',
        [PATIENT_LABELS.title]: p.title,
        [PATIENT_LABELS.sex]: p.sex,
        [PATIENT_LABELS.phone]: p.phone,
        [PATIENT_LABELS.city]: p.city || '—',
        [PATIENT_LABELS.registered]: p.registered,
      }))
    );
  }
}
