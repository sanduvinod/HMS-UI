import { Dialog } from 'primeng/dialog';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Actions, ofType } from '@ngrx/effects';
import { Store } from '@ngrx/store';
import { DatePipe } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { DatePicker } from 'primeng/datepicker';
import { Select } from 'primeng/select';
import { FloatLabel } from 'primeng/floatlabel';
import { InputText } from 'primeng/inputtext';
import { Textarea } from 'primeng/textarea';
import { Checkbox } from 'primeng/checkbox';
import { ProgressSpinner } from 'primeng/progressspinner';
import { activityCenter } from '../../../core/services/activity-center';
import { Toast } from '../../../shared/toast/toast';
import { Column, DataTable, HmsCell, PageRequest } from '../../../shared/ui/data-table';
import { FilterBar } from '../../../shared/ui/filter-bar';
import { hasAction } from '../../../shared/row-actions';
import { BulkInvoiceButton } from '../../../shared/bulk-invoice/bulk-invoice-button';
import { StateBlock } from '../../../shared/ui/state-block';
import { PharmacyIndents } from '../indents/pharmacy-indents';
import { DxActions } from '../indents/store/dx.actions';
import { pharmSelectors } from '../indents/store/dx.selectors';
import { PharmacyMasters } from '../masters/pharmacy-masters';
import { HospitalConfig } from '../../../core/services/hospital-config';
import { MemberBenefit } from '../../../core/services/member-benefit';
import { LeaveCheck } from '../../../core/guards/unsaved-changes-guard';
import { confirmAsk } from '../../../shared/confirm';
import { PatientStore } from '../../patients/patient-store';
import { Batch, CartLine, saleTotal, validateReturn } from '../pharmacy-model';
import { LookupSelect } from '../../../shared/lookup-select/lookup-select';
import { StockActions } from '../stock/store/stock.actions';
import { StockRow, StockStatus } from '../stock/store/stock.model';
import { selectStock } from '../stock/store/stock.selectors';
import { PdActions } from '../sales-dash/store/pd.actions';
import { selectPd } from '../sales-dash/store/pd.selectors';
import { PharmacyDashboard } from '../sales-dash/pharmacy-dashboard';
import { PharmacyStore, Sale } from '../pharmacy-store';
import { exportToCsv } from '../../../shared/export-csv';

import { PageHeader } from '../../../shared/ui/page-header';
import { PrescriptionQueue, QueuedPrescription } from './prescription-queue';
type Tab = 'indents' | 'stock' | 'dispense' | 'walkin' | 'history' | 'catalogue';

@Component({
  selector: 'app-pharmacy',
  imports: [PageHeader, PrescriptionQueue, Dialog, DatePipe, FormsModule, ReactiveFormsModule, PharmacyIndents, PharmacyMasters, PharmacyDashboard, LookupSelect, Toast, DatePicker, Select, FloatLabel, InputText, Textarea, Checkbox, ProgressSpinner, DataTable, HmsCell, FilterBar, StateBlock, BulkInvoiceButton],
  templateUrl: './pharmacy.html',
  styleUrls: ['../../patients/patient-view/patient-view.css', './pharmacy.css'],
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class Pharmacy implements LeaveCheck {
  private readonly fb = inject(FormBuilder);
  readonly config = inject(HospitalConfig);
  private readonly dataStore = inject(PharmacyStore);
  private readonly patientStore = inject(PatientStore);
  private readonly memberBenefit = inject(MemberBenefit);

  /** Sales ticked for the bulk Invoice button. */
  readonly has = (row: unknown, action: string) => hasAction(row as { allowedActions?: string[] }, action);
  readonly pickedSales = signal<string[]>([]);
  onSalesIssued(): void { this.pickedSales.set([]); this.refreshSales(); }

  readonly salesColumns: Column[] = [
    { field: 'saleNumber', header: 'Invoice' }, { field: 'patientName', header: 'Patient' }, { field: 'saleType', header: 'Type' },
    { field: 'total', header: 'Total' }, { field: 'paymentMode', header: 'Payment' }, { field: 'returns', header: 'Returns' },
  ];
  readonly cartColumns: Column[] = [{ field: 'batch', header: 'Medicine / Batch' }, { field: 'quantity', header: 'Quantity', cls: 'text-center' }, { field: 'amount', header: 'Amount', align: 'end', mono: true }];
  readonly stockColumns: Column[] = [
    { field: 'batch', header: 'Medicine / Batch' }, { field: 'storageLabel', header: 'Kept at' }, { field: 'expiryDate', header: 'Expiry' },
    { field: 'quantity', header: 'Stock' }, { field: 'rate', header: 'Rate' }, { field: 'status', header: 'Status' },
  ];
  readonly todayDate = new Date();
  loading = false;

  pager = { index: 0, size: 10 };
  today = new Date().toLocaleDateString('en-CA');
  tab: Tab = 'indents';
  search = '';
  filter = '';
  salesSearch = '';

  readonly dispenseForm = this.fb.nonNullable.group({
    patientId: ['', Validators.required],
    saleType: ['', Validators.required],
    admissionId: [''],
    prescription: ['', Validators.required],
    discount: [0, [Validators.min(0)]],
    reason: [''],
    checked: [false],
    payMode: ['', Validators.required],
    payReference: [''],
    customerName: ['', Validators.maxLength(150)],
    customerPhone: ['', Validators.pattern(/^[0-9+()\-\s]{0,20}$/)],
  });

  readonly receiptForm = this.fb.nonNullable.group({
    medicine: [null as string | null, Validators.required],
    supplier: [null as string | null, Validators.required],
    invoice: ['', [Validators.maxLength(60)]],
    batch: ['', [Validators.required, Validators.maxLength(60)]],
    expiry: ['', Validators.required],
    quantity: [1, [Validators.required, Validators.min(1), Validators.max(1000000)]],
    rate: [0, [Validators.required, Validators.min(0.01), Validators.max(1000000)]],
  });

  readonly returnForm = this.fb.nonNullable.group({
    returnLine: ['', Validators.required],
    returnQty: [1, [Validators.required, Validators.min(1)]],
    returnReason: ['', Validators.required],
  });

  get patientId(): string { return this.dispenseForm.controls.patientId.value; }
  set patientId(v: string) { this.dispenseForm.controls.patientId.setValue(v); }
  get saleType(): string { return this.dispenseForm.controls.saleType.value; }
  set saleType(v: string) { this.dispenseForm.controls.saleType.setValue(v ?? ''); }
  get admissionId(): string { return this.dispenseForm.controls.admissionId.value; }
  set admissionId(v: string) { this.dispenseForm.controls.admissionId.setValue(v ?? ''); }
  get prescription(): string { return this.dispenseForm.controls.prescription.value; }
  set prescription(v: string) { this.dispenseForm.controls.prescription.setValue(v); }
  get discount(): number { return this.dispenseForm.controls.discount.value; }
  set discount(v: number) { this.dispenseForm.controls.discount.setValue(v); }
  get reason(): string { return this.dispenseForm.controls.reason.value; }
  set reason(v: string) { this.dispenseForm.controls.reason.setValue(v); }
  get checked(): boolean { return this.dispenseForm.controls.checked.value; }
  set checked(v: boolean) { this.dispenseForm.controls.checked.setValue(v); }
  get payMode(): string { return this.dispenseForm.controls.payMode.value; }
  set payMode(v: string) { this.dispenseForm.controls.payMode.setValue(v); }
  get payReference(): string { return this.dispenseForm.controls.payReference.value; }
  set payReference(v: string) { this.dispenseForm.controls.payReference.setValue(v); }

  get returnLine(): string { return this.returnForm.controls.returnLine.value; }
  set returnLine(v: string) { this.returnForm.controls.returnLine.setValue(v); }
  get returnQty(): number { return this.returnForm.controls.returnQty.value; }
  set returnQty(v: number) { this.returnForm.controls.returnQty.setValue(v); }
  get returnReason(): string { return this.returnForm.controls.returnReason.value; }
  set returnReason(v: string) { this.returnForm.controls.returnReason.setValue(v); }

  cart: CartLine[] = [];
  /** The doctor's prescription being dispensed, picked from the queue. */
  rx: QueuedPrescription | null = null;
  queueVersion = 0;
  error = '';
  notice = '';
  invoice: Sale | null = null;
  sequence = 1;
  saving = false;
  showReceipt = false;
  receiptSubmitted = false;
  returnSubmitted = false;

  private readonly store = inject(Store);
  private readonly actions$ = inject(Actions);
  private readonly destroyRef = inject(DestroyRef);
  readonly stockState = this.store.selectSignal(selectStock);
  private readonly snap = new Map<string, Batch & { location?: string }>();
  readonly saleTypes = ['OP', 'IP', 'Walk-in'];
  readonly dispenseSaleTypes = ['OP', 'IP'];
  get counter() { return this.tab === 'dispense' || this.tab === 'walkin'; }
  get isWalkIn() { return this.tab === 'walkin'; }
  get salesState() { return this.pdState; }
  rupees(v: number) { return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(v); }
  onSalesSearch(v: string) { this.salesSearch = v; this.store.dispatch(PdActions.salesSearchChanged({ term: v })); }
  onSalesType(v: string | null) { this.store.dispatch(PdActions.loadSales({ filters: { saleType: v ?? '', page: 1 } })); }
  resetSales() { this.salesSearch = ''; this.store.dispatch(PdActions.resetSalesFilters()); this.store.dispatch(PdActions.loadSales({})); }
  refreshSales() { this.store.dispatch(PdActions.refreshSales()); }
  openServerSale(dto: unknown) { const s = this.dataStore.saleFromServer(dto); if (s) this.open(s); }
  readonly pdState = this.store.selectSignal(selectPd);
  get patientAdmissions() {
    const apiId = this.patientApiId;
    return apiId ? this.pdState().admissions.filter(a => a.patientId === apiId) : [];
  }
  private get patientApiId(): string | null {
    const p = this.patients.find(x => x.id === this.patientId);
    return p ? ((p as { apiId?: string }).apiId ?? null) : null;
  }
  onSaleType(v: string | null) {
    this.saleType = v ?? ''; this.checked = false;
    this.admissionId = '';
    if (v === 'IP') this.store.dispatch(PdActions.loadAdmissions());
  }
  dispenseQueued(rx: QueuedPrescription) {
    const patient = this.patients.find(x => (x as { apiId?: string }).apiId === rx.patientId);
    if (!patient) { this.error = 'This patient is not in the list yet. Refresh the page and try again.'; return; }
    this.cart = []; this.snap.clear();
    Object.assign(this, { rx, invoice: null, error: '' });
    this.patientId = patient.id;
    this.prescription = rx.prescriptionNumber;
    this.onSaleType(rx.admissionId ? 'IP' : 'OP');
    this.admissionId = rx.admissionId ?? '';
  }
  onSalePatient() {
    this.rx = null;
    this.checked = false; this.admissionId = '';
    if (this.saleType === 'IP') { const only = this.patientAdmissions; if (only.length === 1) this.admissionId = only[0].id; }
  }
  readonly pageSizeOptions = [10, 25, 50, 100];
  readonly statusOptions: StockStatus[] = ['In stock', 'Low stock', 'Expiring soon', 'Expired', 'Out of stock'];

  constructor() {
    this.store.dispatch(PdActions.loadSales({}));
    this.store.dispatch(DxActions.loadIndents({ dept: 'Pharmacy', filters: { page: 1 } }));
    this.store.dispatch(StockActions.load({ filters: { page: 1 } }));
    this.store.dispatch(StockActions.loadRecent());
    this.actions$.pipe(ofType(StockActions.receiveSuccess), takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.showReceipt = false; this.receiptSubmitted = false; this.error = '';
      this.receiptForm.reset({ medicine: null, supplier: null, invoice: '', batch: '', expiry: '', quantity: 1, rate: 0 });
      this.notice = 'Batch received.';
      activityCenter.push('Pharmacy', this.notice);
    });
    this.actions$.pipe(ofType(StockActions.receiveFailure), takeUntilDestroyed(this.destroyRef)).subscribe(a => { this.error = a.error; });
  }

  get stockLoading() { return this.stockState().loading; }
  get receiving() { return this.stockState().receiving; }
  onStockSearch(v: string) { this.search = v; this.store.dispatch(StockActions.searchChanged({ term: v })); }
  onStockStatus(v: StockStatus | null) { this.filter = v ?? ''; this.store.dispatch(StockActions.load({ filters: { status: v ?? '', page: 1 } })); }
  resetStockFilters() { this.search = ''; this.filter = ''; this.store.dispatch(StockActions.resetFilters()); this.store.dispatch(StockActions.load({})); }
  get stockEmpty(): string {
    return this.stockState().totalAll ? 'No matching batches. Change your search or status filter.' : 'No stock received yet. Use Receive Stock to add the first batch.';
  }
  onSalesPage(e: PageRequest) { this.store.dispatch(PdActions.loadSales({ filters: { page: Math.floor(e.first / e.rows) + 1, pageSize: e.rows } })); }
  onStockPage(e: PageRequest) { this.store.dispatch(StockActions.load({ filters: { page: Math.floor(e.first / e.rows) + 1, pageSize: e.rows } })); }

  refreshList() { this.store.dispatch(StockActions.refresh()); this.store.dispatch(StockActions.loadRecent()); }

  exportCsv() {
    exportToCsv('pharmacy-stock', this.stockState().items.map((b, idx) => ({
      '#': (this.stockState().filters.page - 1) * this.stockState().filters.pageSize + idx + 1,
      'Medicine': b.medicineName, 'Code': b.medicineCode, 'Batch': b.batchNumber, 'Form': b.form, 'Category': b.majorCategoryName ?? '', 'Manufacturer': b.manufacturer ?? '',
      'Kept at': b.storageLabel, 'Expiry': b.expiryDate, 'Stock': `${b.quantity} ${b.unit}`, 'Rate (₹)': b.rate, 'Status': b.status,
    })));
  }

  exportSalesCsv() {
    const f = this.salesState().salesFilters;
    exportToCsv('pharmacy-sales', this.salesState().sales.map((x, idx) => ({
      '#': (f.page - 1) * f.pageSize + idx + 1,
      'Invoice': x.saleNumber, 'Patient': x.patientName, 'Sale type': x.saleType, 'Admission': x.admissionNumber ?? '', 'Prescription': x['prescriptionReference'] as string,
      'Total (₹)': Number(x.total).toFixed(2), 'Payment': x['paymentMode'] as string, 'Returns': x.returns.length,
    })));
  }

  get patients() { return this.patientStore.list(); }
  get sales(): Sale[] { return this.dataStore.sales; }
  set sales(v: Sale[]) { this.dataStore.sales = v; }
  get filteredSales() {
    const q = this.salesSearch.toLowerCase().trim();
    return this.sales.filter(s => !q || [s.id, s.patient.name, s.patient.id, s.prescription].join(' ').toLowerCase().includes(q));
  }
  count(status: string) { return this.stockState().statusCounts[status] ?? 0; }
  get cartBatches(): Batch[] { return this.cart.map(l => this.snap.get(l.batchId)).filter((b): b is Batch => !!b); }
  money(p: number) { return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(p / 100); }
  batch(id: string) { return this.snap.get(id)!; }

  private readonly indentState = this.store.selectSignal(pharmSelectors.indents);
  get openIndents() { const c = this.indentState().statusCounts; return (c['Requested'] ?? 0) + (c['Accepted'] ?? 0); }
  get stockSummary() { return { total: this.stockState().totalAll, low: this.count('Low stock'), expiring: this.count('Expiring soon'), expired: this.count('Expired') }; }

  switchTab(tab: Tab) {
    const f = this.stockState().filters;
    if (tab !== this.tab && (tab === 'walkin' || (tab === 'dispense' && this.tab === 'walkin'))) {
      this.cart = []; this.snap.clear(); this.rx = null;
      this.dispenseForm.reset({ patientId: '', saleType: tab === 'walkin' ? 'Walk-in' : '', admissionId: '', prescription: '', discount: 0, reason: '', checked: false, payMode: '', payReference: '', customerName: '', customerPhone: '' });
    }
    Object.assign(this, { tab, invoice: null, showReceipt: false, error: '', search: '', filter: '', salesSearch: '' });
    if (tab === 'history') this.store.dispatch(PdActions.refreshSales());
    if (f.search || f.status) { this.store.dispatch(StockActions.resetFilters()); this.store.dispatch(StockActions.load({})); }
  }

  get membership() {
    if (this.isWalkIn) return { amount: 0, membershipId: '' };
    const subtotal = this.cart.reduce((s, l) => s + Math.round((this.snap.get(l.batchId)?.rate || 0) * 100) * l.quantity, 0);
    return this.memberBenefit.benefit(this.patientId, [{ category: 'Pharmacy', amount: subtotal }]);
  }
  compute() {
    const base = saleTotal(this.cart, this.cartBatches, this.today, Number(this.discount));
    const m = this.membership;
    if (m.amount > 0 && Number(this.discount) > 0) throw new Error('Membership and manual discounts cannot be combined.');
    return { ...base, discount: base.discount + m.amount, total: base.total - m.amount, membershipId: m.membershipId };
  }
  get totals() { try { return this.compute(); } catch { return null; } }

  add(row: StockRow) {
    this.error = '';
    if (row.expiryDate < this.today || row.quantity < 1) { this.error = 'This batch is unavailable for dispensing.'; return; }
    const line = this.cart.find(l => l.batchId === row.id);
    if (line) {
      const known = this.snap.get(row.id);
      if (known) known.stock = row.quantity;
      if (line.quantity >= row.quantity) { this.error = 'Available stock reached.'; return; }
      line.quantity++;
    } else {
      this.snap.set(row.id, { id: row.id, medicineId: row.medicineId, medicine: row.medicineName, form: row.form, unit: row.unit, batch: row.batchNumber, expiry: row.expiryDate, stock: row.quantity, rate: row.rate, threshold: row.reorderLevel, category: row.category, location: row.storageLabel });
      this.cart = [...this.cart, { batchId: row.id, quantity: 1 }];
    }
    this.checked = false;
    this.notice = row.medicineName + ' added to dispensing draft.';
  }

  remove(id: string) { this.cart = this.cart.filter(l => l.batchId !== id); this.snap.delete(id); this.checked = false; }

  complete() {
    if (this.saving) return;
    this.dispenseForm.markAllAsTouched();
    this.saving = true;
    this.error = '';
    try {
      const walkIn = this.isWalkIn;
      if (walkIn && this.dispenseForm.controls.customerPhone.invalid) throw new Error('Enter a valid phone number, or leave it blank.');
      const patient = walkIn
        ? { id: '', name: this.dispenseForm.controls.customerName.value.trim() || 'Walk-in customer', dob: '', sex: '', title: '', phone: this.dispenseForm.controls.customerPhone.value.trim(), city: '', address: '', emergencyName: '', emergencyPhone: '', registered: '' }
        : this.patients.find(p => p.id === this.patientId);
      if (walkIn) this.saleType = 'Walk-in';
      if (!patient || (!walkIn && !this.prescription.trim())) throw new Error('Select patient and enter the prescription or reference.');
      if (!this.saleTypes.includes(this.saleType) || (!walkIn && this.saleType === 'Walk-in')) throw new Error('Choose the sale type: OP, IP or Walk-in.');
      const adm = this.saleType === 'IP' ? this.patientAdmissions.find(a => a.id === this.admissionId) : undefined;
      if (this.saleType === 'IP' && !adm) throw new Error(this.patientAdmissions.length ? 'Choose the admission for this IP sale.' : 'This patient has no active admission, so the sale cannot be IP.');
      if (!this.checked) throw new Error('Confirm the patient, items and quantities.');
      if (Number(this.discount) > 0 && !this.reason.trim()) throw new Error('Enter a discount reason.');
      if (!['Cash', 'UPI', 'Card', 'Bank transfer'].includes(this.payMode)) throw new Error('Choose a payment mode.');
      if (this.payMode !== 'Cash' && !this.payReference.trim()) throw new Error('Enter the transaction reference.');
      const t = this.compute();
      const lines = this.cart.map(l => ({ ...this.batch(l.batchId), quantity: l.quantity, returned: 0 }));
      const sale: Sale = {
        issuedDay: this.today, id: 'Saving… ' + String(this.sequence++), patient: { ...patient }, at: new Date().toLocaleString('en-IN'),
        prescription: this.prescription.trim() || 'Over the counter', lines, ...t, reason: this.reason.trim(), returns: [], paymentMode: this.payMode, paymentReference: this.payReference.trim(),
        saleType: this.saleType, admissionId: adm?.id, admissionNumber: adm?.admissionNumber, prescriptionId: walkIn ? undefined : this.rx?.id,
      };
      for (const l of this.cart) this.batch(l.batchId).stock -= l.quantity;
      this.sales.unshift(sale);
      this.dataStore.saleCompleted(sale);
      this.snap.clear();
      setTimeout(() => this.refreshList(), 900);
      this.notice = 'Sale recorded and stock reduced. Payment: ' + this.payMode + '.';
      Object.assign(this, { invoice: sale, cart: [], rx: null });
      this.dispenseForm.patchValue({ checked: false, discount: 0, reason: '', payMode: '', payReference: '', saleType: walkIn ? 'Walk-in' : '', admissionId: '', ...(walkIn ? { customerName: '', customerPhone: '', prescription: '' } : {}) });
      setTimeout(() => { this.store.dispatch(PdActions.refresh()); this.store.dispatch(PdActions.refreshSales()); this.queueVersion++; }, 900);
      this.returnLine = '';
      activityCenter.push('Pharmacy', this.notice);
    } catch (e) {
      this.error = (e as Error).message;
    } finally {
      this.saving = false;
    }
  }

  open(s: Sale) {
    this.returnSubmitted = false;
    this.returnForm.reset({ returnLine: '', returnQty: 1, returnReason: '' });
    Object.assign(this, { invoice: s, error: '' });
  }

  recordReturn() {
    if (this.saving) return;
    this.returnSubmitted = true;
    this.returnForm.markAllAsTouched();
    this.saving = true;
    this.error = '';
    try {
      const s = this.invoice;
      const line = s?.lines.find(l => l.id === this.returnLine);
      if (!s || !line || !this.returnReason.trim()) throw new Error('Select a sold batch and enter the return reason.');
      const quantity = Number(this.returnQty), reason = this.returnReason.trim();
      validateReturn(quantity, line.quantity, line.returned);
      line.returned += quantity;
      this.dataStore.returnRecorded(s, line.id, quantity, reason);
      setTimeout(() => { this.store.dispatch(PdActions.refresh()); this.store.dispatch(PdActions.refreshSales()); }, 900);
      s.returns.push({ name: line.medicine + ' · ' + line.batch, quantity, reason, at: new Date().toLocaleString('en-IN') });
      this.returnSubmitted = false;
      this.returnForm.patchValue({ returnQty: 1, returnReason: '' });
      this.notice = 'Return recorded in quarantine. Saleable stock is unchanged; refund review is pending.';
      activityCenter.push('Pharmacy', this.notice);
    } catch (e) {
      this.error = (e as Error).message;
    } finally {
      this.saving = false;
    }
  }

  receive() {
    if (this.receiving) return;
    this.receiptSubmitted = true;
    this.receiptForm.markAllAsTouched();
    this.error = '';
    const f = this.receiptForm.getRawValue();
    try {
      if (!f.medicine) throw new Error('Choose the medicine. Add it in Catalogue & masters first if it is not in the list.');
      if (!f.supplier) throw new Error('Choose the supplier. Add it in Catalogue & masters first if it is not in the list.');
      if (!f.batch.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(f.expiry) || f.expiry < this.today || !Number.isInteger(Number(f.quantity)) || Number(f.quantity) < 1 || !Number.isFinite(Number(f.rate)) || Number(f.rate) <= 0)
        throw new Error('Complete the batch, a valid expiry, a positive whole quantity and a selling rate above zero.');
      if (Number(f.quantity) > 1000000 || Number(f.rate) > 1000000) throw new Error('Quantity and rate can be at most 10,00,000.');
    } catch (e) {
      this.error = (e as Error).message;
      return;
    }
    this.store.dispatch(StockActions.receive({ request: {
      medicineId: f.medicine!, supplierId: f.supplier!, invoiceReference: f.invoice.trim() || null, batchNumber: f.batch.trim(), expiryDate: f.expiry, quantity: Number(f.quantity), rate: Number(f.rate),
    } }));
  }

  print() { window.print(); }

  canLeave() { return this.cart.length ? confirmAsk('Discard the dispensing draft?') : true; }
}