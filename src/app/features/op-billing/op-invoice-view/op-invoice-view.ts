import { toSignal } from '@angular/core/rxjs-interop';
import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, effect, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { Skeleton } from 'primeng/skeleton';
import { Select } from 'primeng/select';
import { DatePicker } from 'primeng/datepicker';
import { FloatLabel } from 'primeng/floatlabel';
import { InputText } from 'primeng/inputtext';
import { ProgressSpinner } from 'primeng/progressspinner';
import { ApiSession, errorMessage, ui } from '../../../core/services/api-session';
import { confirmAsk } from '../../../shared/confirm';
import { HospitalConfig, localDay } from '../../../core/services/hospital-config';
import { PickOrAdd } from '../../../shared/pick-or-add/pick-or-add';
import { dateText } from '../../patients/patient-fields';
import { OpInvoicesHttpService, BillableService } from '../services/op-invoices-http.service';
import { OpInvoiceRow } from '../models/op-invoice.model';
import { OpInvoiceActions } from '../store/op-invoice.actions';
import {
  selectCurrentOpError, selectCurrentOpInvoice, selectOpHistory, selectOpHistoryError, selectOpHistoryLoading, selectOpSaveSuccess, selectOpSaving,
} from '../store/op-invoice.selectors';

export const OP_LABELS = {
  number: 'Invoice Number',
  date: 'Invoice Date',
  patient: 'Patient',
  doctor: 'Consulting Doctor',
  total: 'Total',
  paid: 'Paid',
  due: 'Due',
  status: 'Payment Status',
  payDate: 'Payment Date',
  payAmount: 'Amount (₹)',
  payMode: 'Payment Mode',
  payReference: 'Transaction Reference',
} as const;

const MODES = ['Cash', 'UPI', 'Card', 'Bank transfer'];

@Component({
  selector: 'app-op-invoice-view',
  standalone: true,
  imports: [DecimalPipe, FormsModule, ReactiveFormsModule, Skeleton, Select, DatePicker, FloatLabel, InputText, ProgressSpinner, PickOrAdd],
  templateUrl: './op-invoice-view.html',
  styleUrls: ['../../patients/patient-view/patient-view.css', './op-invoice-view.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OpInvoiceView implements OnInit, OnDestroy {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ApiSession);
  private readonly fb = inject(FormBuilder);

  readonly apiId = this.route.snapshot.paramMap.get('id') ?? '';
  private readonly queryParams = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  get mode(): 'collect' | 'services' | null { const m = this.queryParams().get('mode'); return m === 'collect' || m === 'services' ? m : null; }
  readonly L = OP_LABELS;
  readonly dateText = dateText;
  readonly todayDate = new Date();
  readonly modes = MODES;

  readonly invoice = this.store.selectSignal(selectCurrentOpInvoice);
  readonly error = this.store.selectSignal(selectCurrentOpError);
  readonly history = this.store.selectSignal(selectOpHistory);
  readonly historyLoading = this.store.selectSignal(selectOpHistoryLoading);
  readonly historyError = this.store.selectSignal(selectOpHistoryError);
  readonly saving = this.store.selectSignal(selectOpSaving);
  readonly saveSuccess = this.store.selectSignal(selectOpSaveSuccess);
  readonly skeletonRows = [1, 2, 3];
  readonly paymentCount = computed(() => this.invoice()?.receipts.length ?? 0);

  readonly payForm = this.fb.nonNullable.group({
    date: [localDay(), Validators.required],
    amount: [null as number | null, [Validators.required, Validators.min(0.01)]],
    mode: ['Cash', Validators.required],
    reference: [''],
  });
  submitted = false;

  private readonly http = inject(OpInvoicesHttpService);
  readonly catalogue = signal<BillableService[]>([]);
  readonly catalogueLoaded = signal(false);
  readonly serviceOptions = computed(() => this.catalogue().map(s => ({ label: `${s.name} · ${s.category} · ₹${s.price}`, value: s.id })));
  readonly pickedService = signal<string | null>(null);
  readonly pickedQty = signal(1);
  readonly queued = signal<(BillableService & { quantity: number })[]>([]);

  readonly config = inject(HospitalConfig);
  readonly showNewService = signal(false);
  readonly newServiceError = signal('');
  newServiceSubmitted = false;
  readonly newServiceForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(120)]],
    category: ['', Validators.required],
    price: [null as number | null, [Validators.required, Validators.min(0)]],
    quantity: [1, [Validators.required, Validators.min(1), Validators.max(99)]],
  });
  get canCreateService(): boolean { return this.api.can('billing.services.manage'); }

  createNewService(): void {
    this.newServiceSubmitted = true;
    this.newServiceError.set('');
    const f = this.newServiceForm;
    f.markAllAsTouched();
    if (f.invalid) return;
    const d = f.getRawValue(), name = d.name.trim(), category = d.category.trim(), price = Number(d.price);
    if (!name) return;
    if (!Number.isFinite(price) || price < 0 || Math.round(price * 100) / 100 !== price) { this.newServiceError.set('Enter a non-negative price with up to two decimals.'); return; }
    const existing = this.catalogue().find(x => x.category.toLowerCase() === category.toLowerCase() && x.name.toLowerCase() === name.toLowerCase());
    const queue = (svc: BillableService) => {
      this.pickedService.set(svc.id);
      this.pickedQty.set(Math.min(99, Math.max(1, Math.floor(Number(d.quantity) || 1))));
      this.queueService();
      this.showNewService.set(false);
      this.newServiceSubmitted = false;
      f.reset({ name: '', category: '', price: null, quantity: 1 });
    };
    if (existing) { queue(existing); return; }
    this.http.createService({ name, category, price }).subscribe({
      next: saved => { this.catalogue.update(c => [...c, saved]); this.config.addCategory(saved.category); queue(saved); },
      error: e => this.newServiceError.set(errorMessage(e)),
    });
  }

  readonly patientBills = signal<OpInvoiceRow[] | null>(null);
  readonly patientBillsError = signal('');
  readonly otherBills = computed(() => (this.patientBills() ?? []).filter(b => b.apiId !== this.apiId).sort((a, b) => b.date.localeCompare(a.date)));
  private billsFor = '';
  openBill(id: string): void { void this.router.navigate(['/op-billing', id, 'view']); }

  get canAddServices(): boolean { return this.api.can('billing.create'); }

  queueService(): void {
    const s = this.catalogue().find(x => x.id === this.pickedService());
    if (!s) return;
    const qty = Math.min(99, Math.max(1, Math.floor(Number(this.pickedQty()) || 1)));
    this.queued.update(q => q.some(x => x.id === s.id) ? q.map(x => x.id === s.id ? { ...x, quantity: Math.min(99, x.quantity + qty) } : x) : [...q, { ...s, quantity: qty }]);
    this.pickedService.set(null);
    this.pickedQty.set(1);
  }

  unqueue(id: string): void { this.queued.update(q => q.filter(x => x.id !== id)); }

  addQueued(): void {
    if (!this.queued().length) return;
    this.store.dispatch(OpInvoiceActions.addLines({ apiId: this.apiId, lines: this.queued().map(q => ({ serviceId: q.id, quantity: q.quantity })) }));
  }

  refundAdvance(): void {
    void confirmAsk('Refund the advance held for this patient? Hand the cash back at the counter.').then(yes => {
      if (!yes) return;
      this.http.refundAdvance(this.apiId, 'Refunded to the patient at the counter').subscribe({
        next: () => { ui.toast('Advance refunded.', 'success'); this.store.dispatch(OpInvoiceActions.loadInvoice({ apiId: this.apiId })); },
        error: e => ui.toast('The refund failed: ' + errorMessage(e), 'error'),
      });
    });
  }

  get canCollect(): boolean { return this.api.can('billing.collect'); }


  constructor() {
    effect(() => {
      if (this.saveSuccess()) {
        this.store.dispatch(OpInvoiceActions.resetSaveStatus());
        this.store.dispatch(OpInvoiceActions.loadHistory({ apiId: this.apiId }));
        this.queued.set([]);
        const goCollect = this.mode === 'services' && this.canCollect && (this.invoice()?.due ?? 0) > 0;
        if (this.mode) void this.router.navigate(['/op-billing', this.apiId, 'view'], goCollect ? { queryParams: { mode: 'collect' } } : {});
        this.submitted = false;
        this.payForm.reset({ date: localDay(), amount: null, mode: 'Cash', reference: '' });
      }
    });
  }

  private readonly loadBills = effect(() => {
    const pid = this.invoice()?.patientApiId;
    if (!pid || pid === this.billsFor) return;
    this.billsFor = pid;
    this.http.getPatientInvoices(pid).subscribe({ next: l => this.patientBills.set(l), error: e => this.patientBillsError.set(errorMessage(e)) });
  });

  ngOnInit(): void {
    this.store.dispatch(OpInvoiceActions.resetSaveStatus());
    this.store.dispatch(OpInvoiceActions.loadInvoice({ apiId: this.apiId }));
    this.store.dispatch(OpInvoiceActions.loadHistory({ apiId: this.apiId }));
    if (this.mode === 'services' && this.canAddServices) {
      this.http.getServices().subscribe({ next: l => { this.catalogue.set(l); this.catalogueLoaded.set(true); }, error: () => this.catalogueLoaded.set(true) });
    }
  }

  ngOnDestroy(): void {
    this.store.dispatch(OpInvoiceActions.clearCurrent());
  }

  initials(name: string): string {
    return name.split(' ').filter(Boolean).slice(0, 2).map(s => s[0]).join('').toUpperCase();
  }

  when(utc: string): string {
    const d = new Date(utc.endsWith('Z') ? utc : utc + 'Z');
    return isNaN(d.getTime()) ? '—' : d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  private get due(): number { return this.invoice()?.due ?? 0; }

  err(name: 'date' | 'amount' | 'mode' | 'reference'): string {
    const c = this.payForm.controls;
    if (!this.submitted) return '';
    const L = this.L;
    switch (name) {
      case 'date': return c.date.value ? '' : `${L.payDate} is required.`;
      case 'amount': {
        const a = Number(c.amount.value);
        if (c.amount.value === null || (c.amount.value as unknown) === '' || !Number.isFinite(a) || a <= 0) return `${L.payAmount} is required.`;
        if (Math.abs(a * 100 - Math.round(a * 100)) > 1e-6) return `${L.payAmount} can have at most two decimals.`;
        if (a > this.due + 1e-9) return `${L.payAmount} cannot be more than the balance of ₹${this.due.toFixed(2)}.`;
        return '';
      }
      case 'mode': return c.mode.value ? '' : `${L.payMode} is required.`;
      case 'reference': return c.mode.value && c.mode.value !== 'Cash' && !c.reference.value.trim() ? `${L.payReference} is required for ${c.mode.value}.` : '';
    }
  }

  get hasPayErrors(): boolean { return !!(this.err('date') || this.err('amount') || this.err('mode') || this.err('reference')); }

  collect(): void {
    this.submitted = true;
    if (this.hasPayErrors) { this.goToFirstError(); return; }
    const v = this.payForm.getRawValue();
    this.store.dispatch(OpInvoiceActions.collectPayment({
      apiId: this.apiId,
      body: { amount: Number(v.amount), paymentMode: v.mode, paymentReference: v.reference.trim() || null, paymentDate: v.date },
    }));
  }

  collectAll(): void {
    this.payForm.controls.amount.setValue(Math.round(this.due * 100) / 100);
    this.collect();
  }

  private goToFirstError(): void {
    setTimeout(() => {
      const error = document.querySelector('form .field-error');
      const box = error?.closest('[class*="col-"]');
      const field = box?.querySelector<HTMLElement>('input:not([disabled]), .p-select-label, [tabindex="0"]');
      if (!field) return;
      field.scrollIntoView({ block: 'center', behavior: 'smooth' });
      field.focus({ preventScroll: true });
    }, 60);
  }

  print(): void { window.print(); }
  back(): void { void this.router.navigate(['/op-billing']); }
  openInvoice(): void { void this.router.navigate(['/op-billing', this.apiId, 'invoice'], { queryParams: { from: 'view' } }); }
}
