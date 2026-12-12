import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { DecimalPipe } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { catchError, of } from 'rxjs';
import { Dialog } from 'primeng/dialog';
import { BedsHttpService } from '../../beds/services/beds-http.service';
import { Skeleton } from 'primeng/skeleton';
import { Select } from 'primeng/select';
import { DatePicker } from 'primeng/datepicker';
import { FloatLabel } from 'primeng/floatlabel';
import { InputText } from 'primeng/inputtext';
import { Checkbox } from 'primeng/checkbox';
import { ProgressSpinner } from 'primeng/progressspinner';
import { ApiSession, ui } from '../../../core/services/api-session';
import { HospitalConfig } from '../../../core/services/hospital-config';
import { askThen } from '../../../shared/confirm';
import { dateText } from '../../patients/patient-fields';
import { BillableService, OpInvoicesHttpService } from '../../op-billing/services/op-invoices-http.service';
import { IpChargeRow } from '../models/ip-bill.model';
import { IpBillActions } from '../store/ip-bill.actions';
import { selectCurrentIpBill, selectCurrentIpError, selectCurrentIpLoading, selectIpSaving } from '../store/ip-bill.selectors';
import { IP_LABELS } from '../ip-billing-list/ip-billing-list';

const PAYMENT_MODES = ['Cash', 'UPI', 'Card', 'Bank Transfer'];
const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

@Component({
  selector: 'app-ip-bill-view',
  standalone: true,
  imports: [Dialog, DecimalPipe, FormsModule, ReactiveFormsModule, Skeleton, Select, DatePicker, FloatLabel, InputText, Checkbox, ProgressSpinner],
  templateUrl: './ip-bill-view.html',
  styleUrls: ['../../patients/patient-view/patient-view.css', '../../op-billing/op-invoice-view/op-invoice-view.css', './ip-bill-view.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IpBillView implements OnInit, OnDestroy {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ApiSession);
  private readonly fb = inject(FormBuilder);
  private readonly config = inject(HospitalConfig);
  private readonly opApi = inject(OpInvoicesHttpService);
  private readonly bedsApi = inject(BedsHttpService);

  readonly apiId = this.route.snapshot.paramMap.get('id') ?? '';
  readonly L = IP_LABELS;
  readonly modes = PAYMENT_MODES;
  readonly todayDate = new Date();
  readonly dateText = dateText;

  readonly bill = this.store.selectSignal(selectCurrentIpBill);
  readonly loading = this.store.selectSignal(selectCurrentIpLoading);
  readonly error = this.store.selectSignal(selectCurrentIpError);
  readonly saving = this.store.selectSignal(selectIpSaving);
  private readonly queryParams = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  get mode(): '' | 'services' | 'collect' | 'discharge' { const m = this.queryParams().get('mode'); return m === 'services' || m === 'collect' || m === 'discharge' ? m : ''; }

  readonly isOpen = computed(() => this.bill()?.stay === 'Admitted');
  readonly canAdd = computed(() => this.mode === 'services' && this.isOpen() && this.api.can('admissions.charges.add'));
  readonly canCollect = computed(() => this.mode === 'collect' && this.api.can('billing.collect'));
  readonly canDischarge = computed(() => this.mode === 'discharge' && this.isOpen() && this.api.can('admissions.discharge'));
  readonly skeletonRows = [1, 2, 3];

  readonly services = toSignal(this.opApi.getServices().pipe(catchError(() => of([] as BillableService[]))), { initialValue: [] as BillableService[] });
  readonly serviceOptions = computed(() => this.services().map(s => ({ ...s, label: s.category + ' · ' + s.name })));
  readonly doctorOptions = computed(() => this.config.doctors.filter(d => d.active && d.apiId).map(d => ({
    id: d.apiId!, label: d.name + (d.specialty ? ' · ' + d.specialty : ''), name: d.name, fee: d.ipConsultationFee ?? 0,
  })));

  readonly queued = signal<{ id: number; name: string; category: string; price: number; quantity: number; date: string; doctorId: string | null; doctorName: string | null }[]>([]);
  private nextId = 1;

  pickedService: (BillableService & { label: string }) | null = null;
  pickedDoctor: { id: string; label: string; name: string; fee: number } | null = null;
  confirmDischarge = false;
  submitted = false;
  paySubmitted = false;
  addError = '';

  readonly lineForm = this.fb.nonNullable.group({
    description: ['', [Validators.required, Validators.maxLength(200)]],
    price: [0, [Validators.required, Validators.min(0)]],
    quantity: [1, [Validators.required, Validators.min(1), Validators.max(99)]],
    date: [day(), Validators.required],
  });

  readonly payForm = this.fb.nonNullable.group({
    date: [day(), Validators.required],
    amount: [0, [Validators.required, Validators.min(0.01)]],
    mode: ['Cash', Validators.required],
    reference: [''],
  });

  readonly timeline = computed(() => (this.bill()?.history ?? []).slice().reverse());
  readonly sections = computed(() => {
    const defs: { key: string; title: string; icon: string; test: (c: IpChargeRow) => boolean }[] = [
      { key: 'room', title: 'Room', icon: 'pi-home', test: c => c.category === 'Room' },
      { key: 'visits', title: 'Doctor visits', icon: 'pi-user', test: c => c.category === 'DoctorVisit' || (!!c.doctorName && c.category !== 'Laboratory' && c.category !== 'Radiology') },
      { key: 'dx', title: 'Laboratory, scans & X-rays', icon: 'pi-image', test: c => c.category === 'Laboratory' || c.category === 'Radiology' },
      { key: 'other', title: 'Procedures & other services', icon: 'pi-list', test: () => true },
    ];
    const left = [...(this.bill()?.charges ?? [])];
    const out: { key: string; title: string; icon: string; rows: IpChargeRow[]; total: number }[] = [];
    for (const d of defs) {
      const rows = left.filter(c => d.test(c));
      for (const r of rows) left.splice(left.indexOf(r), 1);
      if (rows.length) out.push({ key: d.key, title: d.title, icon: d.icon, rows, total: rows.reduce((t, r) => t + r.total, 0) });
    }
    return out;
  });
  ordersFor(c: IpChargeRow): { orderNumber: string; label: string }[] {
    const labels: Record<string, string> = { Ordered: 'Awaiting sample', Collected: 'Sample collected', ExternalSent: 'With external lab', Completed: 'Report ready' };
    return (this.bill()?.diagnosticOrders ?? []).filter(o => o.testName === c.description.trim()).map(o => ({ orderNumber: o.orderNumber, label: labels[o.status] ?? o.status }));
  }
  readonly doctorTotals = computed(() => {
    const map = new Map<string, number>();
    for (const c of this.bill()?.charges ?? []) if (c.doctorName) map.set(c.doctorName, (map.get(c.doctorName) ?? 0) + c.total);
    return [...map.entries()].map(([name, total]) => ({ name, total }));
  });

  constructor() {
    effect(() => { if (!this.saving()) this.payForm.patchValue({ amount: 0, reference: '' }, { emitEvent: false }); });
  }

  ngOnInit(): void { this.store.dispatch(IpBillActions.loadBill({ apiId: this.apiId, calculate: true })); }
  ngOnDestroy(): void { this.store.dispatch(IpBillActions.clearCurrent()); }

  initials(name: string): string { return name.split(' ').filter(Boolean).slice(0, 2).map(s => s[0]).join('').toUpperCase(); }
  when(v: string | null): string {
    if (!v) return '—';
    const d = new Date(v.endsWith('Z') ? v : v + 'Z');
    return isNaN(d.getTime()) ? '—' : d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
  doctorName(v: string): string { return v.split(' · ')[0]; }

  pickService(s: (BillableService & { label: string }) | null): void {
    this.pickedService = s;
    if (s) this.lineForm.patchValue({ description: s.name, price: s.price });
  }

  pickDoctor(d: { id: string; label: string; name: string; fee: number } | null): void {
    this.pickedDoctor = d;
    if (d && !this.pickedService) this.lineForm.patchValue({ description: 'IP visit · ' + d.name, price: d.fee });
  }

  queueLine(): void {
    this.submitted = true;
    this.addError = '';
    this.lineForm.markAllAsTouched();
    if (this.lineForm.invalid) { this.addError = 'Enter the description, rate, quantity (1 to 99) and service date.'; ui.toast('Not added: ' + this.addError, 'error'); return; }
    const v = this.lineForm.getRawValue();
    const price = Math.round(v.price * 100) / 100;
    if (Math.abs(v.price * 100 - Math.round(v.price * 100)) > 1e-6) { this.addError = 'Use at most two decimal places in the rate.'; ui.toast('Not added: ' + this.addError, 'error'); return; }
    this.queued.update(q => [...q, {
      id: this.nextId++, name: v.description.trim(), category: this.pickedDoctor ? 'DoctorVisit' : (this.pickedService?.category ?? 'Other'),
      price, quantity: v.quantity, date: v.date, doctorId: this.pickedDoctor?.id ?? null, doctorName: this.pickedDoctor?.name ?? null,
    }]);
    ui.toast(`"${v.description.trim()}" × ${v.quantity} added to the list. Click "Add to bill" below to save it on the bill.`, 'info');
    this.submitted = false;
    this.pickedService = null;
    this.pickedDoctor = null;
    this.lineForm.patchValue({ description: '', price: 0, quantity: 1 });
  }

  unqueue(id: number): void { this.queued.update(q => q.filter(x => x.id !== id)); }

  addQueued(): void {
    const items = this.queued();
    if (!items.length || this.saving()) return;
    for (const q of items) {
      this.store.dispatch(IpBillActions.addCharge({ apiId: this.apiId, body: {
        category: q.category, description: q.name, unitPrice: q.price, quantity: q.quantity, chargeDate: q.date, doctorId: q.doctorId,
      } }));
    }
    this.queued.set([]);
  }

  changeQuantity(c: IpChargeRow, value: number): void {
    if (!Number.isInteger(value) || value < 1 || value > 99 || value === c.quantity) return;
    this.store.dispatch(IpBillActions.changeQuantity({ apiId: this.apiId, chargeId: c.id, quantity: value }));
  }

  readonly bedDialog = signal(false);
  readonly bedOptions = signal<{ label: string; value: string }[]>([]);
  readonly bedTarget = signal('');
  readonly bedReason = signal('');
  readonly bedBusy = signal(false);
  readonly bedError = signal('');
  get canChangeBed() { return this.api.can('admissions.transfer') && this.bill()?.stay === 'Admitted'; }
  openChangeBed(): void {
    this.bedTarget.set(''); this.bedReason.set(''); this.bedError.set(''); this.bedDialog.set(true);
    this.bedsApi.getBeds({ status: 'Available', page: 1, pageSize: 100, sortField: 'number', sortOrder: 1 }).subscribe({
      next: r => { this.bedOptions.set(r.items.map(b => ({ label: `${b.number} · ${b.ward} · ₹${b.rate}/day`, value: b.apiId }))); ui.redraw(); },
      error: () => { this.bedError.set('The available beds could not be loaded.'); ui.redraw(); },
    });
  }
  confirmChangeBed(): void {
    if (!this.bedTarget()) { this.bedError.set('Choose the bed to move the patient to.'); return; }
    this.bedBusy.set(true); this.bedError.set('');
    this.bedsApi.transfer(this.apiId, this.bedTarget(), this.bedReason().trim()).subscribe({
      next: () => { this.bedBusy.set(false); this.bedDialog.set(false); ui.toast('Patient moved to the new bed'); this.store.dispatch(IpBillActions.loadBill({ apiId: this.apiId, calculate: true })); ui.redraw(); },
      error: e => { this.bedBusy.set(false); this.bedError.set(e?.message ?? 'The patient could not be moved.'); ui.redraw(); },
    });
  }

  removeCharge(c: IpChargeRow): void {
    askThen(`Remove "${c.description}" from this bill?`, () => this.store.dispatch(IpBillActions.removeCharge({ apiId: this.apiId, chargeId: c.id })));
  }

  err(name: 'date' | 'amount' | 'mode' | 'reference'): string {
    const c = this.payForm.controls;
    if (!this.paySubmitted) return '';
    if (name === 'date' && c.date.invalid) return 'Choose the payment date.';
    if (name === 'amount') {
      const due = this.bill()?.due ?? 0;
      if (c.amount.invalid) return 'Enter an amount above zero.';
      if (c.amount.value > due + 1e-6) return 'The amount is more than the balance.';
      if (Math.abs(c.amount.value * 100 - Math.round(c.amount.value * 100)) > 1e-6) return 'Use at most two decimal places.';
    }
    if (name === 'mode' && c.mode.invalid) return 'Select a payment mode.';
    if (name === 'reference' && c.mode.value !== 'Cash' && !c.reference.value.trim()) return 'Enter the transaction reference.';
    return '';
  }
  get hasPayErrors(): boolean { return (['date', 'amount', 'mode', 'reference'] as const).some(n => !!this.err(n)); }

  collect(): void {
    this.paySubmitted = true;
    if (this.hasPayErrors || this.saving()) return;
    const v = this.payForm.getRawValue();
    this.store.dispatch(IpBillActions.addPayment({ apiId: this.apiId, body: { amount: v.amount, paymentMode: v.mode, transactionReference: v.reference.trim() || null, paymentDate: v.date } }));
    this.paySubmitted = false;
  }

  collectAll(): void {
    const b = this.bill();
    if (!b || b.due <= 0) return;
    this.payForm.patchValue({ amount: b.due });
    this.collect();
  }

  discharge(): void {
    if (!this.confirmDischarge || this.saving()) return;
    askThen('Discharge this patient? The bed will need cleaning and the bill is closed.', () => this.store.dispatch(IpBillActions.discharge({ apiId: this.apiId })));
  }

  back(): void { void this.router.navigate(['/ip-billing']); }
}
