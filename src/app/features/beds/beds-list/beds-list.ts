import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DecimalPipe } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { filter, timer } from 'rxjs';
import { Select } from 'primeng/select';
import { Dialog } from 'primeng/dialog';
import { Skeleton } from 'primeng/skeleton';
import { InputText } from 'primeng/inputtext';
import { FloatLabel } from 'primeng/floatlabel';
import { Column, DataTable, HmsCell, PageRequest } from '../../../shared/ui/data-table';
import { FilterBar } from '../../../shared/ui/filter-bar';
import { Kpi, KpiGrid } from '../../../shared/ui/kpi-grid';
import { StateBlock } from '../../../shared/ui/state-block';
import { ApiSession } from '../../../core/services/api-session';
import { askThen } from '../../../shared/confirm';
import { exportToCsv } from '../../../shared/export-csv';
import { BED_STATUSES, BedRow } from '../models/bed.model';
import { BedActions } from '../store/bed.actions';
import { PageHeader } from '../../../shared/ui/page-header';
import { twoDecimals } from '../../../shared/api-format';
import {
  selectAvailableBeds, selectBedError, selectBedFilters, selectBedHistory, selectBedHistoryError, selectBedHistoryLoading, selectBedLoading,
  selectBedSaving, selectBedStatusCounts, selectBedTotal, selectBedTotalAll, selectBeds, selectWards,
} from '../store/bed.selectors';

export const BED_LABELS = { bed: 'Bed', ward: 'Ward', room: 'Room', rate: 'Daily Rate', cleaning: 'Cleaning Charge', status: 'Status', patient: 'Current Patient' } as const;

@Component({
  selector: 'app-beds-list',
  standalone: true,
  imports: [DataTable, HmsCell, FilterBar, KpiGrid, StateBlock, PageHeader, FormsModule, ReactiveFormsModule, DecimalPipe, Select, Dialog, Skeleton, InputText, FloatLabel],
  templateUrl: './beds-list.html',
  styleUrls: ['../../patients/patient-view/patient-view.css', './beds-list.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BedsList implements OnInit {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly api = inject(ApiSession);
  private readonly fb = inject(FormBuilder);

  readonly L = BED_LABELS;

  readonly beds = this.store.selectSignal(selectBeds);
  readonly totalRecords = this.store.selectSignal(selectBedTotal);
  readonly totalAll = this.store.selectSignal(selectBedTotalAll);
  readonly counts = this.store.selectSignal(selectBedStatusCounts);
  readonly loading = this.store.selectSignal(selectBedLoading);
  readonly error = this.store.selectSignal(selectBedError);
  readonly filters = this.store.selectSignal(selectBedFilters);
  readonly wards = this.store.selectSignal(selectWards);
  readonly available = this.store.selectSignal(selectAvailableBeds);
  readonly saving = this.store.selectSignal(selectBedSaving);
  readonly history = this.store.selectSignal(selectBedHistory);
  readonly historyLoading = this.store.selectSignal(selectBedHistoryLoading);
  readonly historyError = this.store.selectSignal(selectBedHistoryError);

  readonly pageSize = computed(() => this.filters()?.pageSize ?? 10);
  readonly page = computed(() => this.filters()?.page ?? 1);
  readonly firstRow = computed(() => (this.page() - 1) * this.pageSize());
  readonly availableCount = computed(() => this.counts()['Available'] ?? 0);
  readonly occupiedCount = computed(() => this.counts()['Occupied'] ?? 0);
  readonly cleaningCount = computed(() => this.counts()['Cleaning required'] ?? 0);
  readonly outCount = computed(() => this.counts()['Out of service'] ?? 0);
  readonly occupancy = computed(() => (this.totalAll() ? Math.round((this.occupiedCount() / this.totalAll()) * 100) : 0));

  readonly wardOptions = computed(() => [{ label: 'All wards', value: '' }, ...this.wards().map(w => ({ label: w.name, value: w.id }))]);
  readonly wardNames = computed(() => this.wards().map(w => ({ label: w.name, value: w.name })));
  readonly statusOptions = [{ label: 'All statuses', value: '' }, ...BED_STATUSES.map(s => ({ label: s, value: s }))];
  readonly pageSizeOptions = [10, 20, 50, 100];

  readonly columns: Column[] = [
    { field: 'number', header: this.L.bed, sortable: true },
    { field: 'ward', header: this.L.ward, sortable: true },
    { field: 'rate', header: this.L.rate, sortable: true },
    { field: 'status', header: this.L.status, sortable: true },
    { field: 'c4', header: this.L.patient },
  ];

  readonly kpis = computed<Kpi[]>(() => [
    { label: 'Total Beds', value: this.totalAll(), caption: `${this.occupancy()}% occupied`, icon: 'pi-th-large', tone: 'teal' as const },
    { label: 'Available', value: this.availableCount(), caption: 'Ready for admission', icon: 'pi-check-circle', tone: 'blue' as const },
    { label: 'Occupied', value: this.occupiedCount(), caption: 'Patients admitted', icon: 'pi-user', tone: 'purple' as const },
    { label: 'Cleaning Required', value: this.cleaningCount(), caption: 'Waiting for housekeeping', icon: 'pi-sparkles', tone: 'coral' as const },
    { label: 'Out Of Service', value: this.outCount(), caption: 'Not usable', icon: 'pi-ban', tone: 'sand' as const },
  ]);
  readonly skeletonHistory = [1, 2, 3];

  search = '';
  statusFilter = '';
  wardFilter = '';

  readonly showCreate = signal(false);
  readonly createSubmitted = signal(false);
  readonly addingWard = signal(false);
  readonly bedForm = this.fb.nonNullable.group({
    bedNumber: ['', [Validators.required, Validators.maxLength(30)]],
    ward: ['', [Validators.required, Validators.maxLength(80)]],
    roomNumber: ['', Validators.maxLength(30)],
    dailyRate: [0, [Validators.required, Validators.min(0)]],
    cleaningCharge: [0, [Validators.min(0)]],
  });

  readonly transferFrom = signal<BedRow | null>(null);
  readonly transferTargetId = signal<string>('');
  readonly transferReason = signal('');
  readonly transferTargets = computed(() => this.available().map(b => ({ label: `${b.number} · ${b.ward} · ₹${b.rate}`, value: b.apiId })));

  readonly historyBed = signal<BedRow | null>(null);

  get canCreate() { return this.api.can('beds.manage'); }
  get canAdmit() { return this.api.can('admissions.create'); }
  get canChangeStatus() { return this.api.can('beds.update_status'); }
  get canTransfer() { return this.api.can('admissions.transfer'); }
  get canHousekeeping() { return this.api.can('housekeeping.read'); }
  get canOpenBill() { return this.api.can('admissions.read'); }

  ngOnInit(): void {
    const current = this.filters();
    this.search = current?.search ?? '';
    this.statusFilter = current?.status ?? '';
    this.wardFilter = current?.wardId ?? '';
    this.store.dispatch(BedActions.loadWards());
    this.store.dispatch(BedActions.loadBeds({ filters: { page: 1 } }));

    timer(60000, 60000)
      .pipe(filter(() => !this.loading() && document.visibilityState === 'visible'), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.store.dispatch(BedActions.refreshBeds()));
  }

  onSearchInput(val: string): void { this.search = val; this.store.dispatch(BedActions.searchChanged({ term: val })); }
  onStatusChange(val: string): void { this.statusFilter = val ?? ''; this.store.dispatch(BedActions.loadBeds({ filters: { status: this.statusFilter, page: 1 } })); }
  onWardChange(val: string): void { this.wardFilter = val ?? ''; this.store.dispatch(BedActions.loadBeds({ filters: { wardId: this.wardFilter, page: 1 } })); }

  onPage(event: PageRequest): void {
    const rows = event.rows;
    const page = Math.floor(event.first / rows) + 1;
    const field = event.sortField ?? undefined;
    this.store.dispatch(BedActions.loadBeds({ filters: { page, pageSize: rows, ...(field ? { sortField: field, sortOrder: event.sortOrder } : {}) } }));
  }

  get hasFilters(): boolean { return !!(this.search || this.statusFilter || this.wardFilter); }

  resetFilters(): void {
    this.search = this.statusFilter = this.wardFilter = '';
    this.store.dispatch(BedActions.resetFilters());
    this.store.dispatch(BedActions.loadBeds({}));
  }

  refresh(): void { if (!this.loading()) this.store.dispatch(BedActions.refreshBeds()); }
  trackBed = (_: number, b: BedRow) => b.apiId;

  admit(bed?: BedRow): void { void this.router.navigate(['/ip-billing/new'], bed ? { queryParams: { bed: bed.number } } : {}); }
  viewAdmission(b: BedRow): void { if (b.admissionId) void this.router.navigate(['/ip-billing', b.admissionId, 'view']); }
  housekeeping(b: BedRow): void { void this.router.navigate(['/housekeeping'], { queryParams: { bed: b.number } }); }

  openCreate(): void {
    this.bedForm.reset({ bedNumber: '', ward: '', roomNumber: '', dailyRate: 0, cleaningCharge: 0 });
    this.createSubmitted.set(false);
    this.addingWard.set(false);
    this.showCreate.set(true);
  }

  startNewWard(): void { this.bedForm.controls.ward.setValue(''); this.addingWard.set(true); setTimeout(() => document.getElementById('bedNewWard')?.focus(), 50); }
  pickExistingWard(): void { this.bedForm.controls.ward.setValue(''); this.addingWard.set(false); }

  err(name: 'bedNumber' | 'ward' | 'dailyRate' | 'cleaningCharge'): string {
    if (!this.createSubmitted()) return '';
    const c = this.bedForm.controls[name];
    if (name === 'bedNumber') return String(c.value).trim() ? '' : 'Enter the bed ID.';
    if (name === 'ward') return String(c.value).trim() ? '' : this.addingWard() ? 'Enter the new ward name.' : 'Choose a ward.';
    const v = Number(c.value);
    return Number.isFinite(v) && v >= 0 && twoDecimals(v) ? '' : 'Enter an amount of 0 or more with up to two decimals.';
  }

  saveBed(): void {
    this.createSubmitted.set(true);
    const v = this.bedForm.getRawValue();
    if (this.err('bedNumber') || this.err('ward') || this.err('dailyRate') || this.err('cleaningCharge')) return;
    this.store.dispatch(BedActions.createBed({ form: { bedNumber: v.bedNumber.trim(), ward: v.ward.trim(), roomNumber: v.roomNumber.trim(), dailyRate: Number(v.dailyRate), cleaningCharge: Number(v.cleaningCharge) } }));
    this.showCreate.set(false);
  }

  outOfService(b: BedRow): void {
    askThen(`Take bed ${b.number} out of service? It cannot be used for admissions until it is returned.`, () =>
      this.store.dispatch(BedActions.changeStatus({ id: b.apiId, status: 'Out of service', bed: b.number })));
  }
  returnToService(b: BedRow): void {
    askThen(`Return bed ${b.number} to service as Available?`, () =>
      this.store.dispatch(BedActions.changeStatus({ id: b.apiId, status: 'Available', bed: b.number })));
  }

  openTransfer(b: BedRow): void {
    this.transferFrom.set(b);
    this.transferTargetId.set('');
    this.transferReason.set('');
    this.store.dispatch(BedActions.loadAvailable());
  }
  confirmTransfer(): void {
    const from = this.transferFrom();
    const target = this.available().find(b => b.apiId === this.transferTargetId());
    if (!from?.admissionId || !target) return;
    this.store.dispatch(BedActions.transfer({ admissionId: from.admissionId, newBedId: target.apiId, reason: this.transferReason().trim(), from: from.number, to: target.number }));
    this.transferFrom.set(null);
  }

  openHistory(b: BedRow): void {
    this.historyBed.set(b);
    this.store.dispatch(BedActions.loadHistory({ apiId: b.apiId }));
  }
  closeHistory(): void { this.historyBed.set(null); this.store.dispatch(BedActions.clearHistory()); }

  when(utc: string): string {
    const d = new Date(utc.endsWith('Z') ? utc : utc + 'Z');
    return isNaN(d.getTime()) ? '—' : d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  exportCsv(): void {
    exportToCsv('beds.csv', this.beds().map((b, n) => ({
      '#': this.firstRow() + n + 1,
      [BED_LABELS.bed]: b.number, [BED_LABELS.ward]: b.ward, [BED_LABELS.room]: b.room, 'Daily Rate (₹)': b.rate.toFixed(2),
      'Cleaning Charge (₹)': b.cleaningCharge.toFixed(2), [BED_LABELS.status]: b.status, [BED_LABELS.patient]: b.patientName, 'Admission No.': b.admissionNumber,
    })));
  }
}
