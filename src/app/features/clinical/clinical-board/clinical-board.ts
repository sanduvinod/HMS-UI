import { ChangeDetectionStrategy, Component, DestroyRef, EventEmitter, OnInit, Output, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Store } from '@ngrx/store';
import { filter, timer } from 'rxjs';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { Select } from 'primeng/select';
import { SelectButton } from 'primeng/selectbutton';
import { DatePicker } from 'primeng/datepicker';
import { Dialog } from 'primeng/dialog';
import { Skeleton } from 'primeng/skeleton';
import { InputText } from 'primeng/inputtext';
import { FloatLabel } from 'primeng/floatlabel';
import { IconField } from 'primeng/iconfield';
import { InputIcon } from 'primeng/inputicon';
import { ApiSession } from '../../../core/services/api-session';
import { HospitalConfig } from '../../../core/services/hospital-config';
import { exportToCsv } from '../../../shared/export-csv';
import { dateText } from '../../patients/patient-fields';
import { periodRange } from '../../patients/patient-list/patient-list';
import { ClinicalActions } from '../store/clinical.actions';
import { ClinicalFilter, ClinicalPeriod, ClinicalRow } from '../store/clinical.model';
import { selectClinical } from '../store/clinical.selectors';

export interface OpenClinicalRecord { row: ClinicalRow; print: boolean }

/**
 * Doctor workspace list: a dashboard (period switch + cards) above a server-paged table.
 * NgRx holds the filters, the page and the counts; effects call the API (debounced search, a newer request cancels the older one);
 * paging, sorting, search, filters and the date range all run on the server.
 */
@Component({
  selector: 'app-clinical-board',
  standalone: true,
  imports: [FormsModule, DecimalPipe, TableModule, Select, SelectButton, DatePicker, Dialog, Skeleton, InputText, FloatLabel, IconField, InputIcon],
  templateUrl: './clinical-board.html',
  styleUrls: ['../../patients/patient-view/patient-view.css', './clinical-board.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ClinicalBoard implements OnInit {
  private readonly store = inject(Store);
  private readonly destroyRef = inject(DestroyRef);
  private readonly session = inject(ApiSession);
  private readonly config = inject(HospitalConfig);

  /** The user opened a record (to read, finish a draft or print it). */
  @Output() openRecord = new EventEmitter<OpenClinicalRecord>();

  readonly state = this.store.selectSignal(selectClinical);
  readonly todayDate = new Date();
  readonly pageSizeOptions = [10, 20, 50, 100];
  readonly dateText = dateText;

  search = '';
  customFrom: string | null = null;
  customTo: string | null = null;

  readonly periodOptions: { label: string; value: ClinicalPeriod }[] = [
    { label: 'All', value: 'all' }, { label: 'Today', value: 'today' }, { label: 'This Week', value: 'week' },
    { label: 'This Month', value: 'month' }, { label: 'This Year', value: 'year' }, { label: 'Custom', value: 'custom' },
  ];
  readonly kindOptions = [{ label: 'All types', value: '' }, { label: 'Consultation', value: 'Consultation' }, { label: 'Discharge summary', value: 'Discharge summary' }];
  readonly statusOptions = [{ label: 'All statuses', value: '' }, { label: 'Draft', value: 'Draft' }, { label: 'Finalized', value: 'Finalized' }];
  get doctorOptions() {
    return [{ label: 'All doctors', value: '' }, ...this.config.doctors.filter(d => d.active && d.apiId).map(d => ({ label: d.name, value: d.apiId! }))];
  }

  readonly filters = computed<ClinicalFilter>(() => this.state().filters);
  readonly period = computed(() => this.filters().period);
  readonly pageSize = computed(() => this.filters().pageSize);
  readonly firstRow = computed(() => (this.filters().page - 1) * this.pageSize());
  readonly skeletonRows = computed(() => Array.from({ length: Math.min(this.pageSize(), 10) }, (_, i) => i));
  readonly loading = computed(() => this.state().loading);
  readonly error = computed(() => this.state().error);

  readonly periodText = computed(() => {
    switch (this.period()) {
      case 'today': return 'Today';
      case 'week': return 'This Week';
      case 'month': return 'This Month';
      case 'year': return 'This Year';
      case 'custom': {
        const f = this.filters();
        return f.from || f.to ? `${dateText(f.from)} to ${dateText(f.to)}` : 'In The Chosen Dates';
      }
      default: return 'All Time';
    }
  });

  readonly drafts = computed(() => this.state().statusCounts['Draft'] ?? 0);
  readonly finalized = computed(() => this.state().statusCounts['Finalized'] ?? 0);
  readonly consultations = computed(() => this.state().kindCounts['Consultation'] ?? 0);
  readonly summaries = computed(() => this.state().kindCounts['Discharge summary'] ?? 0);

  readonly historyOf = signal<ClinicalRow | null>(null);

  get canWrite() { return this.session.can('consultations.write'); }

  ngOnInit(): void {
    const f = this.filters();
    this.search = f.search;
    this.customFrom = f.period === 'custom' ? f.from || null : null;
    this.customTo = f.period === 'custom' ? f.to || null : null;
    this.store.dispatch(ClinicalActions.loadRecords({ filters: { page: 1 } }));

    timer(60000, 60000)
      .pipe(filter(() => !this.loading() && document.visibilityState === 'visible'), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.refresh(true));
  }

  // ---- filters ----
  onSearchInput(v: string): void { this.search = v; this.store.dispatch(ClinicalActions.searchChanged({ term: v })); }
  onKindChange(v: string): void { this.load({ kind: v ?? '', page: 1 }); }
  onStatusChange(v: string): void { this.load({ status: v ?? '', page: 1 }); }
  onDoctorChange(v: string): void { this.load({ doctorId: v ?? '', page: 1 }); }

  onPeriodChange(period: ClinicalPeriod | null): void {
    if (!period) return;
    if (period === 'custom') { this.load({ period: 'custom' }); return; }
    this.customFrom = this.customTo = null;
    const { from, to } = periodRange(period);
    this.load({ period, from, to, page: 1 });
  }
  onCustomDatesChange(): void {
    if (!this.customFrom && !this.customTo) return;
    this.load({ period: 'custom', from: this.customFrom ?? '', to: this.customTo ?? '', page: 1 });
  }

  private load(filters: Partial<ClinicalFilter>): void { this.store.dispatch(ClinicalActions.loadRecords({ filters })); }

  onLazyLoad(event: TableLazyLoadEvent): void {
    const rows = event.rows ?? this.pageSize();
    const page = Math.floor((event.first ?? 0) / rows) + 1;
    const field = typeof event.sortField === 'string' ? event.sortField : undefined;
    this.load({ page, pageSize: rows, ...(field ? { sortField: field, sortOrder: event.sortOrder ?? 1 } : {}) });
  }

  get hasFilters(): boolean {
    const f = this.filters();
    return !!(this.search || f.kind || f.status || f.doctorId || (f.period && f.period !== 'all'));
  }

  resetFilters(): void {
    this.search = '';
    this.customFrom = this.customTo = null;
    this.store.dispatch(ClinicalActions.resetFilters());
    this.store.dispatch(ClinicalActions.loadRecords({}));
  }

  refresh(quiet = false): void {
    if (!quiet && this.loading()) return;
    this.store.dispatch(ClinicalActions.refreshRecords());
  }

  // ---- rows ----
  label(r: ClinicalRow): string { return (r.kind === 'Discharge summary' ? 'DS-' : 'CN-') + r.id.slice(0, 8).toUpperCase(); }

  /** Created, then finalized (with who), as a timeline. */
  timeline(r: ClinicalRow): { when: string; text: string }[] {
    const at = (iso?: string | null) => (iso ? new Date(iso.endsWith('Z') ? iso : iso + 'Z').toLocaleString('en-IN') : '');
    const rows = [{ when: at(r.createdAtUtc) || r.consultationDate, text: `${r.kind} started for ${r.patientName} (${r.doctorName})` }];
    if (r.status === 'Finalized') rows.unshift({ when: at(r.finalizedAtUtc), text: `Finalized and locked${r.finalizedBy ? ' by ' + r.finalizedBy : ''}` });
    return rows;
  }

  exportCsv(): void {
    exportToCsv('clinical-records.csv', this.state().items.map((r, n) => ({
      '#': this.firstRow() + n + 1, 'Record': this.label(r), 'Type': r.kind, 'Date': r.consultationDate, 'Patient': r.patientName,
      'Doctor': r.doctorName, 'Diagnosis': r.diagnosis, 'Status': r.status,
    })));
  }

  trackRow = (_: number, r: ClinicalRow) => r.id;
}
