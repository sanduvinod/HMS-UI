import { hasAction } from '../../shared/row-actions';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { timer } from 'rxjs';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { Textarea } from 'primeng/textarea';
import { FloatLabel } from 'primeng/floatlabel';
import { Select } from 'primeng/select';
import { ApiSession, errorMessage, ui } from '../../core/services/api-session';
import { HospitalConfig } from '../../core/services/hospital-config';
import { Column, DataTable, HmsCell, PageRequest } from '../../shared/ui/data-table';
import { FilterBar } from '../../shared/ui/filter-bar';
import { PickOrAdd } from '../../shared/pick-or-add/pick-or-add';
import { exportToCsv } from '../../shared/export-csv';
import { DiagnosticsApi, DxDepartment, DxOrder, DxProvider, DxResultLine, DxTransition } from './diagnostics-api';
import { DiagnosticsDashboard } from './diagnostics-dashboard';
import { printDiagnosticReport } from './diagnostic-report';
import { BulkInvoiceButton } from '../../shared/bulk-invoice/bulk-invoice-button';
import { BulkInvoiceResult } from '../../shared/bulk-invoice/bulk-invoice';

type Tab = 'worklist' | 'external';
type Dlg = { kind: 'collect' | 'external' | 'cancel'; order: DxOrder } | null;

export function flagOf(l: DxResultLine): string {
  const v = (l.value ?? '').trim();
  if (!v) return '';
  const num = (s: string) => Number(s.replace(/,/g, ''));
  const range = (l.range ?? '').trim();
  let m = /^([\d.,]+)\s*-\s*([\d.,]+)$/.exec(range);
  const n = num(v);
  if (m && !Number.isNaN(n) && /^[\d.,]+$/.test(v)) return n < num(m[1]) ? 'Low' : n > num(m[2]) ? 'High' : 'Normal';
  m = /^<\s*([\d.,]+)$/.exec(range);
  if (m && /^[\d.,]+$/.test(v)) return n > num(m[1]) ? 'High' : 'Normal';
  m = /^>\s*([\d.,]+)$/.exec(range);
  if (m && /^[\d.,]+$/.test(v)) return n < num(m[1]) ? 'Low' : 'Normal';
  if (l.options?.length && range) return v.toLowerCase() === range.toLowerCase() ? 'Normal' : 'Abnormal';
  return '';
}

@Component({
  selector: 'app-diagnostics',
  standalone: true,
  imports: [FormsModule, DatePipe, Dialog, InputText, Textarea, FloatLabel, Select, DataTable, HmsCell, FilterBar, PickOrAdd, DiagnosticsDashboard, BulkInvoiceButton],
  templateUrl: './diagnostics.html',
  styleUrls: ['../patients/patient-view/patient-view.css', './diagnostics.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Diagnostics implements OnInit {
  private readonly api = inject(DiagnosticsApi);
  private readonly session = inject(ApiSession);
  private readonly config = inject(HospitalConfig);
  private readonly destroyRef = inject(DestroyRef);
  readonly department: DxDepartment = inject(ActivatedRoute).snapshot.data['key'] === 'radiology' ? 'Radiology' : 'Laboratory';

  readonly tab = signal<Tab>('worklist');
  /** Orders ticked for the bulk Invoice button. */
  readonly pickedOrders = signal<string[]>([]);
  readonly issueNote = signal('');
  /** The server issued these reports: print them as one job in the hospital's report format, then show what was skipped. */
  onIssued(r: BulkInvoiceResult): void {
    this.pickedOrders.set([]);
    this.issueNote.set(r.skipped.length ? `${r.issued.length} of ${r.requested} reports generated. Not generated: ${r.skipped.map(s => s.reason).join(' ')}` : `${r.issued.length} report${r.issued.length === 1 ? '' : 's'} generated.`);
    if (r.issued.length) printDiagnosticReport(r.issued as unknown as DxOrder[], this.config.hospital, this.session.profile?.username ?? '');
    this.load(true);
  }
  readonly items = signal<DxOrder[]>([]);
  readonly total = signal(0);
  readonly counts = signal<Record<string, number>>({});
  readonly urgent = signal(0);
  readonly completedToday = signal(0);
  readonly awaited = signal(0);
  readonly received = signal(0);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly page = signal(1);
  readonly pageSize = signal(10);
  readonly search = signal('');
  readonly status = signal('');
  readonly extFilter = signal('');
  readonly firstRow = computed(() => (this.page() - 1) * this.pageSize());

  readonly dialog = signal<Dlg>(null);
  readonly dlgError = signal('');
  readonly busy = signal(false);
  boxNumber = '';
  extLab = '';
  extContact = '';
  extPhone = '';
  extAddress = '';
  readonly providers = signal<DxProvider[]>([]);
  readonly providerNames = computed(() => this.providers().map(p => p.name));
  extExpected = '';
  extNote = '';
  reason = '';

  readonly open = signal<DxOrder | null>(null);
  readonly rows = signal<DxResultLine[]>([]);
  findings = '';
  impression = '';
  verifiedBy = '';
  verifiedByTitle = '';
  readonly entryError = signal('');
  readonly opening = signal(false);

  readonly unitWord = this.department === 'Radiology' ? 'Case / film number' : 'Box number';
  readonly extName = this.department === 'Radiology' ? 'External centre' : 'External laboratory';
  readonly title = this.department === 'Radiology' ? 'Radiology' : 'Laboratory';
  readonly worklistColumns: Column[] = [
    { field: 'order', header: 'Order' }, { field: 'patient', header: 'Patient' }, { field: 'test', header: 'Test' },
    { field: 'box', header: this.unitWord }, { field: 'status', header: 'Status' },
  ];
  readonly externalColumns: Column[] = [
    { field: 'order', header: 'Order' }, { field: 'patient', header: 'Patient' }, { field: 'test', header: 'Test' },
    { field: 'external', header: this.extName }, { field: 'status', header: 'Progress' },
  ];
  readonly columns = computed(() => (this.tab() === 'external' ? this.externalColumns : this.worklistColumns));
  readonly statusOptions = [
    { label: 'All statuses', value: '' }, { label: 'Awaiting payment', value: 'AwaitingPayment' }, { label: 'Awaiting sample', value: 'Ordered' }, { label: 'Sample collected', value: 'Collected' },
    { label: 'Report completed', value: 'Completed' }, { label: 'Cancelled', value: 'Cancelled' },
  ];
  readonly extOptions = [{ label: 'All', value: '' }, { label: 'Result pending', value: 'Awaited' }, { label: 'Result received', value: 'Received' }];
  readonly has = hasAction;
  readonly roleOk = computed(() => this.session.can(this.department === 'Radiology' ? 'radiology.report' : 'lab.collect'));
  readonly canEnter = computed(() => this.session.can(this.department === 'Radiology' ? 'radiology.report' : 'lab.results'));

  ngOnInit(): void {
    this.verifiedBy = localStorage.getItem('dx.verifiedBy.' + this.department) ?? '';
    this.verifiedByTitle = localStorage.getItem('dx.verifiedByTitle.' + this.department) ?? (this.department === 'Radiology' ? 'RADIOLOGIST' : 'PATHOLOGIST');
    this.load();
    timer(60000, 60000).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => { if (!this.loading() && !this.open() && !this.dialog() && document.visibilityState === 'visible') this.load(true); });
  }

  load(quiet = false): void {
    if (!quiet) this.loading.set(true);
    this.error.set('');
    const external = this.tab() === 'external';
    this.api.orders(this.department, { tab: this.tab(), status: external ? '' : this.status(), search: this.search(), priority: external ? this.extFilter() : '', page: this.page(), pageSize: this.pageSize() }).subscribe({
      next: r => {
        this.items.set(r.items); this.total.set(r.totalCount); this.counts.set(r.statusCounts); this.urgent.set(r.urgentOpen);
        this.completedToday.set(r.completedToday); this.awaited.set(r.externalAwaited); this.received.set(r.externalReceived);
        this.loading.set(false); ui.redraw();
      },
      error: e => { this.error.set(errorMessage(e)); this.loading.set(false); ui.redraw(); },
    });
  }
  setTab(t: Tab): void { if (this.tab() === t) return; this.tab.set(t); this.page.set(1); this.search.set(''); this.status.set(''); this.extFilter.set(''); this.load(); }
  onSearch(v: string): void { this.search.set(v); this.page.set(1); this.load(); }
  onStatus(v: string): void { this.status.set(v ?? ''); this.page.set(1); this.load(); }
  onExt(v: string): void { this.extFilter.set(v ?? ''); this.page.set(1); this.load(); }
  onPage(e: PageRequest): void { this.page.set(Math.floor(e.first / e.rows) + 1); this.pageSize.set(e.rows); this.load(); }
  reset(): void { this.search.set(''); this.status.set(''); this.extFilter.set(''); this.page.set(1); this.load(); }

  label(o: DxOrder): string {
    switch (o.status) {
      case 'AwaitingPayment': return 'Awaiting payment';
      case 'Ordered': return 'Awaiting ' + (this.department === 'Radiology' ? 'check-in' : 'sample');
      case 'Collected': return this.department === 'Radiology' ? 'Case registered' : 'Sample collected';
      case 'ExternalSent': return o.externalReceivedAtUtc ? 'External result received' : (this.department === 'Radiology' ? 'Sent to external centre' : 'Sent to external laboratory');
      case 'Completed': return 'Report completed';
      default: return o.status;
    }
  }
  statusClass(o: DxOrder): string { return o.status === 'ExternalSent' && o.externalReceivedAtUtc ? 'received' : o.status; }

  openDialog(kind: 'collect' | 'external' | 'cancel', o: DxOrder): void {
    this.boxNumber = ''; this.extLab = ''; this.extContact = ''; this.extPhone = ''; this.extAddress = ''; this.extExpected = ''; this.extNote = ''; this.reason = ''; this.dlgError.set('');
    this.dialog.set({ kind, order: o });
    if (kind === 'external') {
      this.providers.set([]);
      this.api.providers(this.department).subscribe({ next: r => { this.providers.set(r); ui.redraw(); }, error: e => { this.dlgError.set(errorMessage(e)); ui.redraw(); } });
    }
  }
  /** The registered provider whose name was chosen or typed; none means a new one is being added. */
  picked(): DxProvider | undefined {
    const n = this.extLab.trim().toLowerCase();
    return n ? this.providers().find(p => p.name.toLowerCase() === n) : undefined;
  }
  isNewProvider(): boolean { return !!this.extLab.trim() && !this.picked(); }
  closeDialog(): void { this.dialog.set(null); }

  private send(o: DxOrder, body: DxTransition, done: string, after?: (r: DxOrder) => void): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.api.transition(o.id, body).subscribe({
      next: r => { this.busy.set(false); this.dialog.set(null); ui.toast(done); after?.(r); this.load(true); ui.redraw(); },
      error: e => { this.busy.set(false); const m = errorMessage(e); if (this.dialog()) this.dlgError.set(m); else ui.error(m); ui.redraw(); },
    });
  }

  confirmDialog(): void {
    const d = this.dialog();
    if (!d) return;
    if (d.kind === 'collect') {
      if (!this.boxNumber.trim()) { this.dlgError.set(`Enter the ${this.unitWord.toLowerCase()} to continue.`); return; }
      this.send(d.order, { to: 'Collected', boxNumber: this.boxNumber.trim() }, this.department === 'Radiology' ? 'Case registered' : 'Sample collected');
    } else if (d.kind === 'external') {
      const name = this.extLab.trim();
      if (!name) { this.dlgError.set(`Select a registered ${this.extName.toLowerCase()}, or add a new one.`); return; }
      const phone = this.extPhone.trim();
      const existing = this.picked();
      if (!existing && phone && !/^\+?[\d\s()-]{6,20}$/.test(phone)) { this.dlgError.set('Enter a valid phone number.'); return; }
      const who: Partial<DxTransition> = existing
        ? { externalProviderId: existing.id }
        : { newProvider: { name, contactPerson: this.extContact.trim() || undefined, phone: phone || undefined, address: this.extAddress.trim() || undefined } };
      this.send(d.order, { to: 'ExternalSent', ...who, externalExpectedOn: this.extExpected || null, note: this.extNote.trim() || undefined }, 'Assigned to ' + (existing?.name ?? name));
    } else {
      if (!this.reason.trim()) { this.dlgError.set('Enter a reason.'); return; }
      this.send(d.order, { to: 'Cancelled', reason: this.reason.trim() }, 'Order cancelled');
    }
  }
  exportCsv(): void {
    const external = this.tab() === 'external';
    exportToCsv(`${this.department.toLowerCase()}-${external ? 'external' : 'worklist'}.csv`, this.items().map((o, i) => ({
      '#': this.firstRow() + i + 1, 'Order': o.orderNumber, 'Source': o.source, 'Priority': o.priority, 'Patient': o.patientName, 'UHID': o.uhid, 'Test': o.testName,
      [this.unitWord]: o.boxNumber ?? '', 'Status': this.label(o), 'Doctor': o.doctorName ?? '', 'Ordered': o.createdAtUtc,
      ...(external ? { [this.extName]: o.externalLabName ?? '', 'Sent': o.externalSentAtUtc ?? '', 'Expected': o.externalExpectedOn ?? '', 'Received': o.externalReceivedAtUtc ?? '' } : {}),
    })));
  }
  externalReceived(o: DxOrder): void { this.send(o, { to: 'ExternalReceived' }, 'External result marked received'); }
  recall(o: DxOrder): void { this.send(o, { to: 'Recall' }, 'Brought back in-house'); }

  view(o: DxOrder): void {
    if (this.opening()) return;
    this.opening.set(true);
    this.api.order(o.id).subscribe({
      next: full => { this.opening.set(false); this.show(full); },
      error: e => { this.opening.set(false); ui.error(errorMessage(e)); ui.redraw(); },
    });
  }
  private show(o: DxOrder): void {
    this.rows.set(o.results.map(r => ({ ...r })));
    this.findings = o.findings ?? ''; this.impression = o.impression ?? '';
    if (o.verifiedBy) { this.verifiedBy = o.verifiedBy; this.verifiedByTitle = o.verifiedByTitle ?? this.verifiedByTitle; }
    this.entryError.set('');
    this.open.set(o); ui.redraw();
  }
  closeEntry(): void { this.open.set(null); this.load(true); }
  get editable(): boolean {
    const o = this.open();
    return !!o && this.canEnter() && (o.status === 'Collected' || (o.status === 'ExternalSent' && !!o.externalReceivedAtUtc));
  }
  /** The usual values for a result; a value already saved that is not on the list stays selectable. */
  optionsFor(l: DxResultLine): string[] {
    const o = l.options ?? [];
    return l.value && !o.includes(l.value) ? [l.value, ...o] : o;
  }
  setValue(l: DxResultLine, v: string): void { l.value = v; this.rows.update(r => [...r]); }
  flag(l: DxResultLine): string { return flagOf(l); }
  flagText(f: string): string { return f === 'Low' ? '↓ Low' : f === 'High' ? '↑ High' : f === 'Normal' ? 'Normal' : f === 'Abnormal' ? '! Abnormal' : ''; }
  addRow(): void { this.rows.update(r => [...r, { name: '', unit: '', value: '', range: '', flag: '' }]); }
  removeRow(i: number): void { this.rows.update(r => r.filter((_, n) => n !== i)); }
  groupStart(i: number): string | null {
    const r = this.rows();
    const g = r[i]?.group ?? '';
    return g && (i === 0 || (r[i - 1].group ?? '') !== g) ? g : null;
  }

  private report() {
    return { results: this.rows(), findings: this.findings.trim() || undefined, impression: this.impression.trim() || undefined };
  }
  saveDraft(): void {
    const o = this.open();
    if (!o || this.busy()) return;
    this.busy.set(true); this.entryError.set('');
    this.api.saveResults(o.id, this.report()).subscribe({
      next: r => { this.busy.set(false); ui.toast('Values saved'); this.open.set(r); ui.redraw(); },
      error: e => { this.busy.set(false); this.entryError.set(errorMessage(e)); ui.redraw(); },
    });
  }
  submit(): void {
    const o = this.open();
    if (!o || this.busy()) return;
    if (!this.verifiedBy.trim()) { this.entryError.set(this.department === 'Radiology' ? 'Enter the radiologist who verified the report.' : 'Enter the pathologist who verified the report.'); return; }
    this.busy.set(true); this.entryError.set('');
    this.api.transition(o.id, { to: 'Completed', report: this.report(), verifiedBy: this.verifiedBy.trim(), verifiedByTitle: this.verifiedByTitle.trim() || undefined }).subscribe({
      next: r => {
        this.busy.set(false);
        localStorage.setItem('dx.verifiedBy.' + this.department, this.verifiedBy.trim()); localStorage.setItem('dx.verifiedByTitle.' + this.department, this.verifiedByTitle.trim());
        ui.toast('Report completed'); this.open.set(r); this.load(true); ui.redraw();
      },
      error: e => { this.busy.set(false); this.entryError.set(errorMessage(e)); ui.redraw(); },
    });
  }

  generateReport(o: DxOrder): void {
    const go = (full: DxOrder) => printDiagnosticReport(full, this.config.hospital, this.session.profile?.username ?? '');
    if (o.history.length) { go(o); return; }
    this.api.order(o.id).subscribe({ next: go, error: e => ui.error(errorMessage(e)) });
  }
}
