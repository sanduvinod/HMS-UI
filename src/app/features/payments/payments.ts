import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Select } from 'primeng/select';
import { SelectButton } from 'primeng/selectbutton';
import { DatePicker } from 'primeng/datepicker';
import { FloatLabel } from 'primeng/floatlabel';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { Column, DataTable, HmsCell, PageRequest } from '../../shared/ui/data-table';
import { FilterBar } from '../../shared/ui/filter-bar';
import { Kpi, KpiGrid } from '../../shared/ui/kpi-grid';
import { StateBlock } from '../../shared/ui/state-block';
import { ApiSession, errorMessage } from '../../core/services/api-session';
import { exportToCsv } from '../../shared/export-csv';
import {
  PaymentsApiService, PayoutBill, PayoutCategory, PayoutDetail, PayoutFilters, PayoutRecipient, PayoutSettlement, PayoutSummary, PayoutType, emptyFilters,
} from './payments-api.service';

type Period = 'all' | 'today' | 'week' | 'month' | 'year' | 'custom';
type View = 'pending' | 'history';

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function periodDates(p: Period): { from: string; to: string } {
  const now = new Date();
  const today = iso(now);
  if (p === 'today') return { from: today, to: today };
  if (p === 'week') { const m = new Date(now); m.setDate(now.getDate() - ((now.getDay() + 6) % 7)); return { from: iso(m), to: today }; }
  if (p === 'month') return { from: iso(new Date(now.getFullYear(), now.getMonth(), 1)), to: today };
  if (p === 'year') return { from: iso(new Date(now.getFullYear(), 0, 1)), to: today };
  return { from: '', to: '' };
}

@Component({
  selector: 'app-payments',
  standalone: true,
  imports: [DataTable, HmsCell, FilterBar, KpiGrid, StateBlock, FormsModule, DecimalPipe, Select, SelectButton, DatePicker, FloatLabel, Dialog, InputText],
  templateUrl: './payments.html',
  styleUrls: ['../doctors/doctor-list/doctor-list.css', './payments.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Payments implements OnInit {
  private readonly api = inject(PaymentsApiService);
  private readonly session = inject(ApiSession);

  readonly canSettle = this.session.can('doctor_payments.manage');
  readonly type = signal<PayoutType>('doctor');
  readonly view = signal<View>('pending');
  readonly noun = computed(() => (this.type() === 'doctor' ? 'Doctor' : 'Referral Doctor'));
  readonly recipientWord = computed(() => (this.type() === 'doctor' ? 'Doctor' : 'Referral'));

  readonly filters = signal<PayoutFilters>(emptyFilters());
  readonly period = signal<Period>('all');
  customFrom = '';
  customTo = '';

  readonly summary = signal<PayoutSummary | null>(null);
  readonly rows = signal<PayoutRecipient[]>([]);
  readonly total = signal(0);
  readonly history = signal<PayoutSettlement[]>([]);
  readonly historyTotal = signal(0);
  readonly loading = signal(false);
  readonly error = signal('');

  readonly periodOptions = [
    { label: 'All', value: 'all' }, { label: 'Today', value: 'today' }, { label: 'This Week', value: 'week' },
    { label: 'This Month', value: 'month' }, { label: 'This Year', value: 'year' }, { label: 'Custom', value: 'custom' },
  ];
  readonly typeOptions = [{ label: 'All', value: '' }, { label: 'OP', value: 'OP' }, { label: 'IP', value: 'IP' }];
  readonly categoryOptions = [
    { label: 'All', value: '' }, ...['OP Consultation', 'IP Consultation', 'Services', 'Laboratory', 'Radiology', 'Pharmacy'].map(c => ({ label: c, value: c })),
  ];
  readonly statusOptions = [{ label: 'All', value: '' }, { label: 'Pending', value: 'Pending' }, { label: 'Settled', value: 'Settled' }];

  readonly columns: Column[] = [
    { field: 'recipientName', header: 'Name' },
    { field: 'patientCount', header: 'Patients', align: 'end' },
    { field: 'billCount', header: 'Bills', align: 'end' },
    { field: 'generatedAmount', header: 'Generated', align: 'end' },
    { field: 'receivedAmount', header: 'Received', align: 'end' },
    { field: 'recipientAmount', header: 'Earned', align: 'end' },
    { field: 'hospitalAmount', header: 'Hospital', align: 'end' },
    { field: 'settledAmount', header: 'Settled', align: 'end' },
    { field: 'outstandingAmount', header: 'Outstanding', align: 'end' },
    { field: 'status', header: 'Status' },
  ];
  readonly historyColumns: Column[] = [
    { field: 'settlementNumber', header: 'Settlement' }, { field: 'recipientName', header: 'Name' }, { field: 'settledAtUtc', header: 'Settled On' },
    { field: 'paymentMode', header: 'Mode' }, { field: 'amount', header: 'Amount', align: 'end' }, { field: 'entryCount', header: 'Items', align: 'end' },
    { field: 'settledByName', header: 'By' }, { field: 'remarks', header: 'Remarks' },
  ];

  readonly kpis = computed((): Kpi[] => {
    const s = this.summary();
    const w = this.recipientWord();
    return [
      { label: "Today", value: s?.today ?? 0, money: true, icon: 'pi-calendar', tone: 'blue', caption: ' earned' },
      { label: 'This Week', value: s?.week ?? 0, money: true, icon: 'pi-calendar', tone: 'teal' },
      { label: 'This Month', value: s?.month ?? 0, money: true, icon: 'pi-calendar', tone: 'amber' },
      { label: 'This Year', value: s?.year ?? 0, money: true, icon: 'pi-calendar', tone: 'purple' },
      { label: 'Settled', value: s?.settled ?? 0, money: true, icon: 'pi-check-circle', tone: 'green' },
      { label: 'Outstanding', value: s?.outstanding ?? 0, money: true, icon: 'pi-wallet', tone: 'rose' },
      { label: `${w === 'Doctor' ? 'Doctors' : 'Referral Doctors'}`, value: s?.recipientCount ?? 0, icon: 'pi-users', tone: 'blue' },
      { label: 'Patients', value: s?.patientCount ?? 0, icon: 'pi-user', tone: 'teal' },
      { label: 'Pending Settlements', value: s?.pendingSettlements ?? 0, icon: 'pi-clock', tone: 'amber' },
      { label: 'Hospital Retained', value: s?.hospitalRetained ?? 0, money: true, icon: 'pi-building', tone: 'purple' },
    ];
  });

  readonly hasFilters = computed(() => {
    const f = this.filters();
    return !!(f.recipient || f.patient || f.uhid || f.bill || f.patientType || f.category || f.status || f.from || f.to);
  });

  // dialogs
  readonly detail = signal<PayoutDetail | null>(null);
  readonly detailLoading = signal(false);
  readonly detailError = signal('');
  private detailFor: PayoutRecipient | null = null;
  readonly settleTarget = signal<PayoutRecipient | null>(null);
  settleMode = '';
  settleRemarks = '';
  readonly settleSubmitted = signal(false);
  readonly settling = signal(false);
  readonly settleError = signal('');
  readonly modeOptions = ['Cash', 'PhonePe', 'UPI', 'Card'].map(m => ({ label: m, value: m }));
  readonly toast = signal('');

  ngOnInit(): void { this.refresh(); }

  setType(t: PayoutType): void {
    if (this.type() === t) return;
    this.type.set(t);
    this.view.set('pending');
    this.resetFilters();
  }

  setView(v: View): void { this.view.set(v); this.patch({ page: 1 }); }

  private patch(p: Partial<PayoutFilters>): void {
    this.filters.update(f => ({ ...f, ...p }));
    this.load();
  }

  refresh(): void { this.loadSummary(); this.load(); }

  private loadSummary(): void {
    this.api.summary(this.type()).subscribe({ next: s => this.summary.set(s), error: e => this.error.set(errorMessage(e)) });
  }

  private load(): void {
    this.loading.set(true); this.error.set('');
    const t = this.type();
    if (this.view() === 'history') {
      this.api.settlements(t, this.filters()).subscribe({
        next: r => { this.history.set(r.items); this.historyTotal.set(r.totalCount); this.loading.set(false); },
        error: e => { this.error.set(errorMessage(e)); this.loading.set(false); },
      });
      return;
    }
    this.api.recipients(t, this.filters()).subscribe({
      next: r => { this.rows.set(r.items); this.total.set(r.totalCount); this.loading.set(false); },
      error: e => { this.error.set(errorMessage(e)); this.loading.set(false); },
    });
  }

  // filters
  onText(key: 'recipient' | 'patient' | 'uhid' | 'bill', v: string): void { this.patch({ [key]: (v ?? '').trim(), page: 1 }); }
  onSelect(key: 'patientType' | 'category' | 'status', v: string | null): void { this.patch({ [key]: v ?? '', page: 1 }); }

  onPeriod(p: Period): void {
    this.period.set(p);
    if (p === 'custom') return;
    const r = periodDates(p);
    this.customFrom = ''; this.customTo = '';
    this.patch({ from: r.from, to: r.to, page: 1 });
    this.loadSummary();
  }
  onCustom(): void {
    const from = this.customFrom, to = this.customTo;
    if (from && to && from > to) { this.error.set('The From date must be on or before the To date.'); return; }
    this.error.set('');
    this.patch({ from, to, page: 1 });
  }

  resetFilters(): void {
    this.period.set('all'); this.customFrom = ''; this.customTo = '';
    this.filters.set(emptyFilters());
    this.refresh();
  }

  onPage(e: PageRequest): void { this.patch({ page: Math.floor(e.first / e.rows) + 1, pageSize: e.rows }); }
  readonly firstRow = computed(() => (this.filters().page - 1) * this.filters().pageSize);

  // detail
  open(r: PayoutRecipient): void {
    this.detailFor = r; this.detail.set(null); this.detailError.set(''); this.detailLoading.set(true);
    this.loadDetail(1);
  }
  private loadDetail(page: number): void {
    const r = this.detailFor!;
    this.api.detail(this.type(), r.recipientId, { ...this.filters(), page, pageSize: 10 }).subscribe({
      next: d => {
        const prev = page > 1 ? this.detail() : null;
        this.detail.set(prev ? { ...d, bills: [...prev.bills, ...d.bills] } : d);
        this.detailLoading.set(false);
      },
      error: e => { this.detailError.set(errorMessage(e)); this.detailLoading.set(false); },
    });
  }
  moreBills(): void { const d = this.detail(); if (d) { this.detailLoading.set(true); this.loadDetail(Math.floor(d.bills.length / 10) + 1); } }
  closeDetail(): void { this.detail.set(null); this.detailFor = null; this.detailError.set(''); }
  get detailOpen(): boolean { return !!this.detailFor; }
  get detailMore(): boolean { const d = this.detail(); return !!d && d.bills.length < d.totalBills; }

  // settlement
  askSettle(r: PayoutRecipient): void {
    this.settleTarget.set(r); this.settleMode = ''; this.settleRemarks = ''; this.settleSubmitted.set(false); this.settleError.set('');
  }
  closeSettle(): void { if (!this.settling()) this.settleTarget.set(null); }
  get settleInvalid(): boolean { return !this.settleMode || !this.settleRemarks.trim(); }

  submitSettle(): void {
    const r = this.settleTarget();
    this.settleSubmitted.set(true);
    if (!r || this.settleInvalid || this.settling()) return;
    this.settling.set(true); this.settleError.set('');
    const f = this.filters();
    this.api.settle(this.type(), r.recipientId, { paymentMode: this.settleMode, remarks: this.settleRemarks.trim(), from: f.from || undefined, to: f.to || undefined }).subscribe({
      next: s => {
        this.settling.set(false); this.settleTarget.set(null);
        this.toast.set(`${s.settlementNumber}: ${this.money(s.amount)} settled to ${s.recipientName} by ${s.paymentMode}.`);
        setTimeout(() => this.toast.set(''), 6000);
        this.closeDetail();
        this.refresh();
      },
      error: e => { this.settling.set(false); this.settleError.set(errorMessage(e)); },
    });
  }

  money(n: number | null | undefined): string {
    return '₹ ' + (n ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  pct(n: number): string { return `${n}%`; }
  share(part: number, whole: number): number { return whole ? Math.round(part / whole * 10000) / 100 : 0; }
  when(utc: string | null): string {
    if (!utc) return '—';
    const d = new Date(utc.endsWith('Z') ? utc : utc + 'Z');
    return isNaN(d.getTime()) ? '—' : d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
  day(utc: string): string { return this.when(utc).split(',')[0] ?? ''; }
  outstandingOf(cats: PayoutCategory[]): number { return cats.reduce((s, c) => s + c.recipientAmount, 0); }

  exportCsv(): void {
    if (this.view() === 'history') {
      exportToCsv(`${this.type()}-settlements`, this.history().map(s => ({
        Settlement: s.settlementNumber, Name: s.recipientName, 'Settled On': this.when(s.settledAtUtc), Mode: s.paymentMode, Amount: s.amount, Items: s.entryCount, By: s.settledByName, Remarks: s.remarks,
      })));
      return;
    }
    exportToCsv(`${this.type()}-payments`, this.rows().map(r => ({
      Name: r.recipientName, Patients: r.patientCount, Bills: r.billCount, Generated: r.generatedAmount, Received: r.receivedAmount, Earned: r.recipientAmount, Hospital: r.hospitalAmount,
      Settled: r.settledAmount, Outstanding: r.outstandingAmount, Status: r.status,
    })));
  }

  trackBill = (_: number, b: PayoutBill) => b.billNumber + b.status;
}
