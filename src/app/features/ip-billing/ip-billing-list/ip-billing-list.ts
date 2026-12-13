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
import { IpBillRow, IpPeriod } from '../models/ip-bill.model';
import { IpBillActions } from '../store/ip-bill.actions';
import {
  selectIpBilled, selectIpCollected, selectIpDue, selectIpError, selectIpFilters, selectIpBills, selectIpLoading, selectIpPeriodCount,
  selectIpStatusCounts, selectIpTotal, selectIpTotalAll,
} from '../store/ip-bill.selectors';

export const IP_LABELS = {
  number: 'Admission No.', patient: 'Patient', doctor: 'Admitting Doctor', bed: 'Bed', total: 'Net Charges', paid: 'Paid', due: 'Outstanding',
  status: 'Payment Status', stay: 'Stay Status', admitted: 'Admitted On',
} as const;

@Component({
  selector: 'app-ip-billing-list',
  standalone: true,
  imports: [BulkInvoiceButton, DataTable, HmsCell, FilterBar, KpiGrid, StateBlock, FormsModule, DecimalPipe, Select, SelectButton, DatePicker, FloatLabel],
  templateUrl: './ip-billing-list.html',
  styleUrls: ['./ip-billing-list.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IpBillingList implements OnInit {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly api = inject(ApiSession);

  readonly L = IP_LABELS;
  readonly has = hasAction;
  /** Bills ticked for the bulk Invoice button. */
  readonly picked = signal<string[]>([]);
  onIssued(): void { this.picked.set([]); this.refresh(); }
  readonly dateText = (v: string) => {
    const d = new Date(v && !v.endsWith('Z') ? v + 'Z' : v);
    return isNaN(d.getTime()) ? dateText(v?.slice(0, 10)) : dateText(d.toLocaleDateString('en-CA'));
  };

  readonly bills = this.store.selectSignal(selectIpBills);
  readonly totalRecords = this.store.selectSignal(selectIpTotal);
  readonly totalAll = this.store.selectSignal(selectIpTotalAll);
  readonly periodCount = this.store.selectSignal(selectIpPeriodCount);
  readonly billed = this.store.selectSignal(selectIpBilled);
  readonly collected = this.store.selectSignal(selectIpCollected);
  readonly due = this.store.selectSignal(selectIpDue);
  readonly statusCounts = this.store.selectSignal(selectIpStatusCounts);
  readonly loading = this.store.selectSignal(selectIpLoading);
  readonly error = this.store.selectSignal(selectIpError);
  readonly filters = this.store.selectSignal(selectIpFilters);
  readonly period = computed(() => this.filters()?.period ?? 'all');

  readonly pageSize = computed(() => this.filters()?.pageSize ?? 10);
  readonly page = computed(() => this.filters()?.page ?? 1);
  readonly firstRow = computed(() => (this.page() - 1) * this.pageSize());
  readonly unpaid = computed(() => this.statusCounts()['Unpaid'] ?? 0);
  readonly part = computed(() => this.statusCounts()['Part paid'] ?? 0);
  readonly settled = computed(() => this.statusCounts()['Settled'] ?? 0);

  readonly statusOptions = [{ label: 'All statuses', value: '' }, { label: 'Unpaid', value: 'Unpaid' }, { label: 'Part paid', value: 'Part paid' }, { label: 'Settled', value: 'Settled' }, { label: 'Refund pending', value: 'Refund pending' }];
  readonly stayOptions = [{ label: 'All stays', value: '' }, { label: 'Admitted', value: 'Admitted' }, { label: 'Discharged', value: 'Discharged' }];
  readonly pageSizeOptions = [10, 20, 50, 100];

  readonly columns: Column[] = [
    { field: 'number', header: this.L.number, sortable: true },
    { field: 'patient', header: this.L.patient, sortable: true },
    { field: 'c2', header: this.L.doctor },
    { field: 'total', header: this.L.total, sortable: true },
    { field: 'paid', header: this.L.paid, sortable: true },
    { field: 'due', header: this.L.due, sortable: true },
    { field: 'c6', header: 'Status' },
  ];

  readonly kpis = computed<Kpi[]>(() => {
    const billed = this.billed(), collected = this.collected();
    const pct = billed > 0 ? Math.min(100, Math.round((collected / billed) * 100)) : 0;
    return [
      { label: 'Billed', value: billed, money: true, caption: `${this.periodCount().toLocaleString('en-IN')} bills`, icon: 'pi-file-edit', tone: 'purple' as const },
      { label: 'Collected', value: collected, money: true, caption: `${pct}% of billed`, icon: 'pi-wallet', tone: 'blue' as const },
      { label: 'Outstanding', value: this.due(), money: true, caption: 'To be collected', icon: 'pi-clock', tone: 'coral' as const },
      { label: `${this.L.status} split`, value: null, icon: 'pi-check-circle', tone: 'sand' as const,
        parts: [{ label: 'Settled', value: this.settled(), tone: 'done' as const }, { label: 'Part', value: this.part(), tone: 'part' as const }, { label: 'Unpaid', value: this.unpaid(), tone: 'unpaid' as const }] },
    ];
  });

  search = '';
  statusFilter = '';
  stayFilter = '';
  customFrom: string | null = null;
  customTo: string | null = null;
  readonly todayDate = new Date();

  readonly periodOptions: { label: string; value: IpPeriod }[] = [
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

  get canAdmit() { return this.api.can('admissions.create'); }
  get canAddServices() { return this.api.can('admissions.charges.add'); }
  get canCollect() { return this.api.can('billing.collect'); }
  get canDischarge() { return this.api.can('admissions.discharge'); }

  ngOnInit(): void {
    const current = this.filters();
    this.search = current?.search ?? '';
    this.statusFilter = current?.status ?? '';
    this.stayFilter = current?.stay ?? '';
    this.customFrom = current?.period === 'custom' ? current.from || null : null;
    this.customTo = current?.period === 'custom' ? current.to || null : null;
    this.store.dispatch(IpBillActions.loadBills({ filters: { page: 1 } }));

    timer(60000, 60000)
      .pipe(filter(() => !this.loading() && document.visibilityState === 'visible'), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.store.dispatch(IpBillActions.refreshBills()));
  }

  onSearchInput(val: string): void { this.search = val; this.store.dispatch(IpBillActions.searchChanged({ term: val })); }
  onStatusChange(val: string): void { this.statusFilter = val ?? ''; this.store.dispatch(IpBillActions.loadBills({ filters: { status: this.statusFilter, page: 1 } })); }
  onStayChange(val: string): void { this.stayFilter = val ?? ''; this.store.dispatch(IpBillActions.loadBills({ filters: { stay: this.stayFilter, page: 1 } })); }

  onPeriodChange(period: IpPeriod | null): void {
    if (!period) return;
    if (period === 'custom') { this.store.dispatch(IpBillActions.loadBills({ filters: { period: 'custom' } })); return; }
    this.customFrom = this.customTo = null;
    const { from, to } = periodRange(period);
    this.store.dispatch(IpBillActions.loadBills({ filters: { period, from, to, page: 1 } }));
  }

  onCustomDatesChange(): void {
    if (!this.customFrom && !this.customTo) return;
    this.store.dispatch(IpBillActions.loadBills({ filters: { period: 'custom', from: this.customFrom ?? '', to: this.customTo ?? '', page: 1 } }));
  }

  onPage(event: PageRequest): void {
    const rows = event.rows;
    const page = Math.floor(event.first / rows) + 1;
    const field = event.sortField ?? undefined;
    this.store.dispatch(IpBillActions.loadBills({ filters: { page, pageSize: rows, ...(field ? { sortField: field, sortOrder: event.sortOrder } : {}) } }));
  }

  get hasFilters(): boolean {
    const f = this.filters();
    return !!(this.search || this.statusFilter || this.stayFilter || (f && f.period && f.period !== 'all'));
  }

  resetFilters(): void {
    this.search = this.statusFilter = this.stayFilter = '';
    this.customFrom = this.customTo = null;
    this.store.dispatch(IpBillActions.resetFilters());
    this.store.dispatch(IpBillActions.loadBills({}));
  }

  refresh(): void { if (!this.loading()) this.store.dispatch(IpBillActions.refreshBills()); }

  trackBill = (_: number, b: IpBillRow) => b.apiId;
  doctorName(v: string): string { return v.split(' · ')[0]; }
  doctorSpecialty(v: string): string { return v.split(' · ').slice(1).join(' · '); }

  view(b: IpBillRow): void { void this.router.navigate(['/ip-billing', b.apiId, 'view']); }
  invoice(b: IpBillRow): void { void this.router.navigate(['/ip-billing', b.apiId, 'invoice']); }
  addServices(b: IpBillRow): void { void this.router.navigate(['/ip-billing', b.apiId, 'view'], { queryParams: { mode: 'services' } }); }
  collect(b: IpBillRow): void { void this.router.navigate(['/ip-billing', b.apiId, 'view'], { queryParams: { mode: 'collect' } }); }
  discharge(b: IpBillRow): void { void this.router.navigate(['/ip-billing', b.apiId, 'view'], { queryParams: { mode: 'discharge' } }); }
  newBill(): void { void this.router.navigate(['/ip-billing/new']); }

  exportCsv(): void {
    exportToCsv('ip-billing.csv', this.bills().map((b, n) => ({
      '#': this.firstRow() + n + 1,
      [IP_LABELS.number]: b.number, [IP_LABELS.patient]: b.patientName, [IP_LABELS.doctor]: b.doctor, [IP_LABELS.bed]: b.bed,
      [IP_LABELS.admitted]: b.admittedAt.slice(0, 10),
      'Net Charges (₹)': b.total.toFixed(2), 'Paid (₹)': b.paid.toFixed(2), 'Outstanding (₹)': b.due.toFixed(2),
      [IP_LABELS.status]: b.status, [IP_LABELS.stay]: b.stay,
    })));
  }
}
