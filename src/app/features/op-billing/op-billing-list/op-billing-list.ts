import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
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
import { hasAction } from '../../../shared/row-actions';
import { BulkInvoiceButton } from '../../../shared/bulk-invoice/bulk-invoice-button';
import { Kpi, KpiGrid } from '../../../shared/ui/kpi-grid';
import { StateBlock } from '../../../shared/ui/state-block';
import { ApiSession } from '../../../core/services/api-session';
import { exportToCsv } from '../../../shared/export-csv';
import { dateText } from '../../patients/patient-fields';
import { periodRange } from '../../patients/patient-list/patient-list';
import { OpInvoiceRow, OpPeriod } from '../models/op-invoice.model';
import { OP_LABELS } from '../op-invoice-view/op-invoice-view';
import { OpInvoiceActions } from '../store/op-invoice.actions';
import {
  selectOpBilled, selectOpCollected, selectOpDue, selectOpError, selectOpFilters, selectOpInvoices, selectOpLoading, selectOpPeriodCount,
  selectOpStatusCounts, selectOpTotal, selectOpTotalAll,
} from '../store/op-invoice.selectors';

@Component({
  selector: 'app-op-billing-list',
  standalone: true,
  imports: [BulkInvoiceButton, DataTable, HmsCell, FilterBar, KpiGrid, StateBlock, FormsModule, DecimalPipe, Select, SelectButton, DatePicker, FloatLabel],
  templateUrl: './op-billing-list.html',
  styleUrls: ['./op-billing-list.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OpBillingList implements OnInit {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly api = inject(ApiSession);

  readonly L = OP_LABELS;
  readonly has = hasAction;
  /** Invoices ticked for the bulk Invoice button. */
  readonly picked = signal<string[]>([]);
  onIssued(): void { this.picked.set([]); this.refresh(); }
  readonly dateText = (v: string) => {
    const d = new Date(v && !v.endsWith('Z') ? v + 'Z' : v);
    return isNaN(d.getTime()) ? dateText(v?.slice(0, 10)) : dateText(d.toLocaleDateString('en-CA'));
  };

  readonly invoices = this.store.selectSignal(selectOpInvoices);
  readonly totalRecords = this.store.selectSignal(selectOpTotal);
  readonly totalAll = this.store.selectSignal(selectOpTotalAll);
  readonly periodCount = this.store.selectSignal(selectOpPeriodCount);
  readonly billed = this.store.selectSignal(selectOpBilled);
  readonly collected = this.store.selectSignal(selectOpCollected);
  readonly due = this.store.selectSignal(selectOpDue);
  readonly statusCounts = this.store.selectSignal(selectOpStatusCounts);
  readonly loading = this.store.selectSignal(selectOpLoading);
  readonly error = this.store.selectSignal(selectOpError);
  readonly filters = this.store.selectSignal(selectOpFilters);
  readonly period = computed(() => this.filters()?.period ?? 'all');

  readonly pageSize = computed(() => this.filters()?.pageSize ?? 10);
  readonly page = computed(() => this.filters()?.page ?? 1);
  readonly firstRow = computed(() => (this.page() - 1) * this.pageSize());
  readonly paid = computed(() => this.statusCounts()['Paid'] ?? 0);
  readonly part = computed(() => this.statusCounts()['Part paid'] ?? 0);
  readonly unpaid = computed(() => this.statusCounts()['Unpaid'] ?? 0);

  readonly statusOptions = [{ label: 'All statuses', value: '' }, { label: 'Paid', value: 'Paid' }, { label: 'Part paid', value: 'Part paid' }, { label: 'Unpaid', value: 'Unpaid' }];
  readonly pageSizeOptions = [10, 20, 50, 100];

  readonly columns: Column[] = [
    { field: 'number', header: this.L.number, sortable: true },
    { field: 'patient', header: this.L.patient, sortable: true },
    { field: 'doctor', header: this.L.doctor },
    { field: 'total', header: this.L.total, sortable: true },
    { field: 'paid', header: this.L.paid, sortable: true },
    { field: 'due', header: this.L.due, sortable: true },
    { field: 'status', header: this.L.status, sortable: true },
  ];

  readonly kpis = computed<Kpi[]>(() => {
    const billed = this.billed(), collected = this.collected();
    const pct = billed > 0 ? Math.min(100, Math.round((collected / billed) * 100)) : 0;
    return [
      { label: 'Billed', value: billed, money: true, caption: `${this.periodCount().toLocaleString('en-IN')} invoices`, icon: 'pi-file-edit', tone: 'purple' as const },
      { label: 'Collected', value: collected, money: true, caption: `${pct}% of billed`, icon: 'pi-wallet', tone: 'blue' as const },
      { label: 'Outstanding', value: this.due(), money: true, caption: 'To be collected', icon: 'pi-clock', tone: 'coral' as const },
      { label: `${this.L.status} split`, value: null, icon: 'pi-check-circle', tone: 'sand' as const,
        parts: [{ label: 'Paid', value: this.paid(), tone: 'done' as const }, { label: 'Part', value: this.part(), tone: 'part' as const }, { label: 'Unpaid', value: this.unpaid(), tone: 'unpaid' as const }] },
    ];
  });

  search = '';
  statusFilter = '';
  customFrom: string | null = null;
  customTo: string | null = null;
  readonly todayDate = new Date();

  readonly periodOptions: { label: string; value: OpPeriod }[] = [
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
      default: return 'All Time';
    }
  });

  get canCreate() { return this.api.can('billing.create'); }
  get canCollect() { return this.api.can('billing.collect'); }

  ngOnInit(): void {
    const current = this.filters();
    this.search = current?.search ?? '';
    this.statusFilter = current?.status ?? '';
    this.customFrom = current?.period === 'custom' ? current.from || null : null;
    this.customTo = current?.period === 'custom' ? current.to || null : null;
    this.store.dispatch(OpInvoiceActions.loadInvoices({ filters: { page: 1 } }));

    timer(60000, 60000)
      .pipe(filter(() => !this.loading() && document.visibilityState === 'visible'), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.store.dispatch(OpInvoiceActions.refreshInvoices()));
  }

  onSearchInput(val: string): void {
    this.search = val;
    this.store.dispatch(OpInvoiceActions.searchChanged({ term: val }));
  }

  onStatusChange(val: string): void {
    this.statusFilter = val ?? '';
    this.store.dispatch(OpInvoiceActions.loadInvoices({ filters: { status: this.statusFilter, page: 1 } }));
  }

  onPeriodChange(period: OpPeriod | null): void {
    if (!period) return;
    if (period === 'custom') { this.store.dispatch(OpInvoiceActions.loadInvoices({ filters: { period: 'custom' } })); return; }
    this.customFrom = this.customTo = null;
    const { from, to } = periodRange(period);
    this.store.dispatch(OpInvoiceActions.loadInvoices({ filters: { period, from, to, page: 1 } }));
  }

  onCustomDatesChange(): void {
    if (!this.customFrom && !this.customTo) return;
    this.store.dispatch(OpInvoiceActions.loadInvoices({ filters: { period: 'custom', from: this.customFrom ?? '', to: this.customTo ?? '', page: 1 } }));
  }

  onPage(event: PageRequest): void {
    const rows = event.rows;
    const page = Math.floor(event.first / rows) + 1;
    const field = event.sortField ?? undefined;
    this.store.dispatch(OpInvoiceActions.loadInvoices({ filters: { page, pageSize: rows, ...(field ? { sortField: field, sortOrder: event.sortOrder } : {}) } }));
  }

  get hasFilters(): boolean {
    const f = this.filters();
    return !!(this.search || this.statusFilter || (f && f.period && f.period !== 'all'));
  }

  resetFilters(): void {
    this.search = this.statusFilter = '';
    this.customFrom = this.customTo = null;
    this.store.dispatch(OpInvoiceActions.resetFilters());
    this.store.dispatch(OpInvoiceActions.loadInvoices({}));
  }

  refresh(): void {
    if (this.loading()) return;
    this.store.dispatch(OpInvoiceActions.refreshInvoices());
  }

  initials(name: string): string {
    return name.split(' ').filter(Boolean).slice(0, 2).map(s => s[0]).join('').toUpperCase();
  }

  trackInvoice = (_: number, i: OpInvoiceRow) => i.apiId;
  doctorName(v: string): string { return v.split(' · ')[0]; }
  doctorSpecialty(v: string): string { return v.split(' · ').slice(1).join(' · '); }

  view(i: OpInvoiceRow): void { void this.router.navigate(['/op-billing', i.apiId, 'view']); }
  get canAddServices(): boolean { return this.api.can('billing.create'); }
  collect(i: OpInvoiceRow): void { void this.router.navigate(['/op-billing', i.apiId, 'view'], { queryParams: { mode: 'collect' } }); }
  addServices(i: OpInvoiceRow): void { void this.router.navigate(['/op-billing', i.apiId, 'view'], { queryParams: { mode: 'services' } }); }
  invoice(i: OpInvoiceRow): void { void this.router.navigate(['/op-billing', i.apiId, 'invoice']); }
  add(): void { void this.router.navigate(['/op-billing/new']); }

  exportCsv(): void {
    exportToCsv('op-billing.csv', this.invoices().map((i, n) => ({
      '#': this.firstRow() + n + 1,
      [OP_LABELS.number]: i.number, [OP_LABELS.date]: i.date.slice(0, 10), [OP_LABELS.patient]: i.patientName, [OP_LABELS.doctor]: i.doctor,
      'Total (₹)': i.total.toFixed(2), 'Paid (₹)': i.paid.toFixed(2), 'Due (₹)': i.due.toFixed(2), [OP_LABELS.status]: i.status,
    })));
  }
}
