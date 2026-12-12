import { ChangeDetectionStrategy, Component, DestroyRef, HostListener, OnDestroy, OnInit, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { Subject, catchError, debounceTime, distinctUntilChanged, of, switchMap } from 'rxjs';
import { Select } from 'primeng/select';
import { FloatLabel } from 'primeng/floatlabel';
import { InputText } from 'primeng/inputtext';
import { Textarea } from 'primeng/textarea';
import { DatePicker } from 'primeng/datepicker';
import { IconField } from 'primeng/iconfield';
import { InputIcon } from 'primeng/inputicon';
import { ProgressSpinner } from 'primeng/progressspinner';
import { ApiSession, errorMessage, ui } from '../../../core/services/api-session';
import { HospitalConfig } from '../../../core/services/hospital-config';
import { PickOrAdd } from '../../../shared/pick-or-add/pick-or-add';
import { MemberBenefit } from '../../../core/services/member-benefit';
import { LeaveCheck } from '../../../core/guards/unsaved-changes-guard';
import { confirmAsk } from '../../../shared/confirm';
import { PatientsApiService } from '../../patients/services/patients-api.service';
import { OpInvoicesHttpService, BillableService } from '../services/op-invoices-http.service';
import { CreateOpInvoice } from '../models/op-invoice.model';
import { OpInvoiceActions } from '../store/op-invoice.actions';
import { DiscountAuthorityActions, selectAuthorities } from '../../settings/discount-authorities/discount-authority.store';
import { selectOpCreatedId, selectOpSaveError, selectOpSaving } from '../store/op-invoice.selectors';
import { paise, twoDecimals } from '../../../shared/api-format';

const MODES = ['Cash', 'UPI', 'Card', 'Bank transfer'];

interface BillLine { key: string; serviceId: string | null; consultationDoctorId: string | null; name: string; category: string; price: number; quantity: number;  locked?: boolean }
interface PatientOption { label: string; value: string; uhid: string }

@Component({
  selector: 'app-op-bill-form',
  standalone: true,
  imports: [FormsModule, ReactiveFormsModule, Select, FloatLabel, InputText, Textarea, DatePicker, IconField, InputIcon, ProgressSpinner, PickOrAdd],
  templateUrl: './op-bill-form.html',
  styleUrls: ['../op-billing/op-billing.css', '../../appointments/appointment-create/appointment-create.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OpBillForm implements LeaveCheck, OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ApiSession);
  private readonly http = inject(OpInvoicesHttpService);
  private readonly patientsApi = inject(PatientsApiService);
  private readonly memberBenefit = inject(MemberBenefit);
  private readonly destroyRef = inject(DestroyRef);
  readonly config = inject(HospitalConfig);

  readonly saving = this.store.selectSignal(selectOpSaving);
  readonly saveError = this.store.selectSignal(selectOpSaveError);
  readonly createdId = this.store.selectSignal(selectOpCreatedId);
  readonly modes = MODES;
  readonly now = new Date();

  readonly form = this.fb.nonNullable.group({
    patientId: ['', Validators.required],
    doctor: ['', Validators.required],
    invoiceDate: [new Date() as Date | null, Validators.required],
    discount: [0, [Validators.min(0)]],
    authorityId: [null as string | null],
    percent: [null as number | null],
    reason: [''],
    paid: [null as number | null, [Validators.required, Validators.min(0)]],
    mode: ['Cash'],
    reference: [''],
  });
  readonly serviceForm = this.fb.nonNullable.group({
    name: ['', Validators.required],
    category: ['', Validators.required],
    price: [null as number | null, [Validators.required, Validators.min(0)]],
  });

  readonly lines = signal<BillLine[]>([]);
  private readonly discountValue = signal(0);
  private readonly percentValue = signal<number | null>(null);
  private readonly authorityValue = signal<string | null>(null);
  readonly authorities = this.store.selectSignal(selectAuthorities);
  readonly authorityOptions = computed(() => this.authorities().filter(a => a.isActive).map(a => ({ label: `${a.name} · ${a.percentage}%`, value: a.id })));
  private readonly patientValue = signal('');
  readonly patientOptions = signal<PatientOption[]>([]);
  readonly svcCategory = signal('');
  readonly catalogue = signal<BillableService[]>([]);
  readonly catalogueLoaded = signal(false);
  readonly query = signal('');
  readonly category = signal('');
  private readonly patientSearch$ = new Subject<string>();

  readonly patient = computed(() => this.patientOptions().find(o => o.value === this.patientValue()) ?? null);
  readonly matches = computed(() => {
    const q = this.query().toLowerCase(), c = this.category();
    return this.catalogue().filter(s => !s.isRegistrationFee && (!c || s.category === c) && s.name.toLowerCase().includes(q));
  });
  readonly groups = computed(() => {
    const lines = this.lines();
    return [...new Set(lines.map(l => l.category))].map(category => {
      const items = lines.filter(l => l.category === category);
      return { category, lines: items, amount: items.reduce((s, l) => s + paise(l.price) * l.quantity, 0) };
    });
  });
  readonly doctors = computed(() => this.config.doctors.filter(d => d.active).map(d => d.name + ' · ' + d.specialty));

  readonly membership = computed(() => this.memberBenefit.benefit(this.patient()?.uhid ?? '', this.lines().map(l => ({ category: l.category, amount: paise(l.price) * l.quantity }))));
  /** Set when the bill starts from a booked appointment. */
  readonly appointment = signal<{ id: string; token: string; fee: number; collected: boolean; mode: string } | null>(null);
  /** The consultation fee already taken at booking, in paise: applied to this bill, never collected again. */
  readonly bookingCredit = computed(() => {
    const a = this.appointment();
    return a?.collected && a.fee > 0 ? Math.min(paise(a.fee), Math.max(this.totals().total, 0)) : 0;
  });
  /** Advance held on the patient's earlier OP invoices, in paise, and whether the user applies it. */
  readonly advanceAvailable = signal(0);
  readonly useAdvance = signal(true);
  readonly advanceCredit = computed(() => this.useAdvance() ? Math.min(this.advanceAvailable(), Math.max(this.totals().total - this.bookingCredit(), 0)) : 0);
  readonly credit = computed(() => this.bookingCredit() + this.advanceCredit());
  /** Collected at booking beyond this bill's total, in paise: kept on the invoice as an advance held for the patient. */
  readonly advance = computed(() => {
    const a = this.appointment();
    return a?.collected && a.fee > 0 ? Math.max(0, paise(a.fee) - this.bookingCredit()) : 0;
  });
  readonly totals = computed(() => {
    const lines = this.lines();
    const subtotal = lines.reduce((s, l) => s + paise(l.price) * l.quantity, 0);
    const manual = this.authorityValue() ? Math.round(subtotal * Math.min(Math.max(this.percentValue() || 0, 0), 100) / 100) : paise(this.discountValue() || 0);
    const m = this.membership().amount;
    const bad = lines.some(l => !Number.isInteger(l.quantity) || l.quantity < 1 || l.quantity > 99) || !Number.isFinite(this.discountValue()) || this.discountValue() < 0;
    const both = m > 0 && manual > 0;
    const discount = manual + m;
    return { subtotal, discount, total: subtotal - discount, bad: bad || both || discount > subtotal, both, over: discount > subtotal };
  });

  showServiceForm = false;
  serviceSubmitted = false;
  serviceError = signal('');
  submitted = false;
  private saved = false;
  private paidEdited = false;

  constructor() {
    effect(() => {
      const id = this.createdId();
      if (id) {
        this.saved = true;
        this.store.dispatch(OpInvoiceActions.resetSaveStatus());
        void this.router.navigate(['/op-billing', id, 'view']);
      }
    });
    effect(() => { this.totals().subtotal; this.syncDiscountFromPercent(); });
    effect(() => {
      const t = this.totals();
      if (!this.paidEdited) this.form.controls.paid.setValue(t.bad ? null : Math.max(0, t.total - this.credit()) / 100, { emitEvent: false });
    });

    this.serviceForm.controls.category.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(v => this.svcCategory.set((v ?? '').trim()));
    const c = this.form.controls;
    c.discount.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(v => this.discountValue.set(Number(v) || 0));
    c.percent.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(v => { this.percentValue.set(v === null || (v as unknown) === '' ? null : Number(v)); this.syncDiscountFromPercent(); });
    c.patientId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(v => { this.patientValue.set(v); this.checkRegistrationFee(v); this.loadAdvance(v); });
    c.paid.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => { this.paidEdited = true; });

    this.patientSearch$.pipe(
      debounceTime(300), distinctUntilChanged(),
      switchMap(term => this.patientsApi.getPatients({ search: term, gender: '', page: 1, pageSize: 20 }).pipe(catchError(() => of(null)))),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(res => {
      if (!res) return;
      const chosen = this.patientOptions().filter(o => o.value === this.form.controls.patientId.value);
      const found = res.items.map(p => ({ label: `${p.name} · ${p.phone} · ${p.id}`, value: p.apiId ?? '', uhid: p.id }));
      const seen = new Set<string>();
      this.patientOptions.set([...chosen, ...found].filter(o => o.value && !seen.has(o.value) && seen.add(o.value)));
    });
  }

  ngOnInit(): void {
    this.store.dispatch(OpInvoiceActions.resetSaveStatus());
    this.patientSearch$.next('');
    this.loadCatalogue();
    this.startFromQuery();
    this.store.dispatch(DiscountAuthorityActions.load());
  }

  ngOnDestroy(): void {
    this.store.dispatch(OpInvoiceActions.resetSaveStatus());
  }

  /** /op-billing/new?appointment=ID starts from a booked visit; ?patient=ID from a patient's record. */
  private startFromQuery(): void {
    const q = this.route.snapshot.queryParamMap;
    const apptId = q.get('appointment'), patientId = q.get('patient');
    if (apptId) {
      this.http.getAppointment(apptId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: a => {
          if (a.invoiceId) { ui.toast('This visit has already been billed.', 'error'); void this.router.navigate(['/op-billing', a.invoiceId, 'view']); return; }
          if (a.status === 'Cancelled' || a.status === 'No Show') { ui.toast('This appointment is ' + a.status.toLowerCase() + ' and cannot be billed.', 'error'); void this.router.navigate(['/appointments']); return; }
          this.patientOptions.set([{ label: `${a.patientName} · ${a.patientPhone}`, value: a.patientId, uhid: '' }]);
          this.form.controls.patientId.setValue(a.patientId);
          const doctor = this.config.doctors.find(d => d.apiId === a.doctorId);
          if (doctor) { this.form.controls.doctor.setValue(doctor.name + ' · ' + doctor.specialty); this.doctorSelected(); }
          this.appointment.set({ id: a.id, token: a.tokenNumber, fee: a.consultationFee, collected: a.paymentReceived, mode: a.paymentMode });
          ui.redraw();
        },
        error: e => ui.toast('The appointment could not be loaded: ' + errorMessage(e), 'error'),
      });
    } else if (patientId) {
      this.http.getPatientLabel(patientId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: p => { this.patientOptions.set([{ label: `${p.fullName} · ${p.phone} · ${p.uhid}`, value: p.id, uhid: p.uhid }]); this.form.controls.patientId.setValue(p.id); ui.redraw(); },
      });
    }
  }

  private loadCatalogue(): void {
    this.http.getServices().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => { this.catalogue.set(list); this.catalogueLoaded.set(true); },
      error: e => { this.catalogueLoaded.set(true); ui.toast('The service list could not be loaded: ' + errorMessage(e), 'error'); },
    });
  }

  private loadAdvance(patientId: string): void {
    this.advanceAvailable.set(0);
    if (!patientId) return;
    this.http.advanceFor(patientId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => { if (patientId === this.form.controls.patientId.value) { this.advanceAvailable.set(paise(r.available)); ui.redraw(); } },
      error: () => {},
    });
  }

  private checkRegistrationFee(patientId: string): void {
    this.lines.update(all => all.filter(l => !l.locked));
    if (!patientId) return;
    this.http.registrationFeeDue(patientId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        if (patientId !== this.form.controls.patientId.value) return;
        this.lines.update(all => all.filter(l => !l.locked));
        if (r.due && r.serviceId) this.lines.update(all => [{ key: 'REGISTRATION-FEE', serviceId: r.serviceId, consultationDoctorId: null, name: r.name ?? 'Registration Fee', category: 'Registration', price: r.price, quantity: 1, locked: true }, ...all]);
      },
      error: () => {  },
    });
  }

  onPatientFilter(term: string): void { this.patientSearch$.next((term || '').trim()); }

  get canCreateService(): boolean { return this.api.can('billing.services.manage'); }

  doctorSelected(): void {
    const label = this.form.controls.doctor.value;
    const doctor = this.config.doctors.find(d => d.active && d.name + ' · ' + d.specialty === label);
    const rest = this.lines().filter(l => !l.consultationDoctorId);
    const fee = Number(doctor?.opConsultationFee ?? doctor?.consultationFee);
    if (doctor?.apiId && fee > 0) {
      this.lines.set([{ key: 'DOCTOR-CONSULTATION', serviceId: null, consultationDoctorId: doctor.apiId, name: 'Consultation fee — ' + doctor.name, category: 'Consultation', price: fee, quantity: 1 }, ...rest]);
    } else this.lines.set(rest);
  }

  add(s: BillableService): void {
    const found = this.lines().find(l => l.serviceId === s.id && !l.locked);
    if (found) {
      if (found.quantity >= 99) { ui.toast(s.name + ' was not added. A bill allows at most 99 of one service.', 'warning'); return; }
      this.setQty(found, found.quantity + 1);
      ui.toast(s.name + ' is already on the bill. Quantity is now ' + (found.quantity + 1) + '.', 'info');
    } else {
      this.lines.update(l => [...l, { key: s.id, serviceId: s.id, consultationDoctorId: null, name: s.name, category: s.category, price: s.price, quantity: 1 }]);
      ui.toast(s.name + ' added to the bill.', 'success');
    }
  }

  setQty(l: BillLine, qty: number): void {
    this.lines.update(all => all.map(x => (x === l ? { ...x, quantity: Number(qty) } : x)));
  }

  remove(l: BillLine): void { this.lines.update(all => all.filter(x => x !== l)); }

  createService(): void {
    this.serviceSubmitted = true;
    this.serviceForm.markAllAsTouched();
    this.serviceError.set('');
    const d = this.serviceForm.getRawValue(), name = d.name.trim(), category = d.category.trim();
    if (!name || !category || d.price === null || (d.price as unknown) === '') return;
    const price = Number(d.price);
    if (!Number.isFinite(price) || price < 0 || !twoDecimals(price)) { this.serviceError.set('Enter a non-negative price with up to two decimals.'); return; }
    if (this.catalogue().some(s => s.category.toLowerCase() === category.toLowerCase() && s.name.toLowerCase() === name.toLowerCase())) {
      this.serviceError.set('This service already exists in ' + category + '.');
      return;
    }
    this.http.createService({ name, category, price }).subscribe({
      next: saved => {
        this.catalogue.update(c => [...c, saved]);
        this.config.addCategory(saved.category);
        this.showServiceForm = false;
        this.serviceSubmitted = false;
        this.serviceForm.reset({ name: '', category: '', price: null });
        this.add(saved);
      },
      error: e => { const m = errorMessage(e); this.serviceError.set(m); ui.error('The service was not created: ' + m); },
    });
  }

  get authorityPicked(): boolean { return !!this.authorityValue(); }
  get percentInvalid(): boolean { const p = this.percentValue(); return this.authorityPicked && (p === null || !Number.isFinite(p) || p < 0 || p > 100 || !twoDecimals(p)); }

  authorityChanged(): void {
    const id = this.form.controls.authorityId.value;
    this.authorityValue.set(id);
    const authority = this.authorities().find(a => a.id === id);
    if (authority) this.form.controls.percent.setValue(authority.percentage);
    else { this.form.controls.percent.setValue(null, { emitEvent: false }); this.percentValue.set(null); this.form.controls.discount.setValue(0); }
    this.syncDiscountFromPercent();
  }

  private syncDiscountFromPercent(): void {
    if (!this.authorityValue()) return;
    const subtotal = this.totals().subtotal;
    this.form.controls.discount.setValue(Math.round(subtotal * Math.min(Math.max(this.percentValue() || 0, 0), 100) / 100) / 100, { emitEvent: false });
  }

  get dateInvalid(): boolean { const d = this.form.controls.invoiceDate.value; return !d || d.getTime() > Date.now() + 60000; }
  get discountReasonMissing(): boolean { return !this.authorityPicked && this.discountValue() > 0 && !this.form.controls.reason.value.trim(); }
  get paidMissing(): boolean { const v = this.form.controls.paid.value; return v === null || (v as unknown) === ''; }
  get paidNumber(): number { return Number(this.form.controls.paid.value ?? 0); }
  get paidInvalid(): boolean {
    if (this.paidMissing) return true;
    const p = this.paidNumber, t = this.totals();
    return !Number.isFinite(p) || p < 0 || !twoDecimals(p) || paise(p) > t.total - this.credit();
  }
  get modeMissing(): boolean { return (this.paidMissing || this.paidNumber > 0) && !this.form.controls.mode.value; }
  get referenceMissing(): boolean { const m = this.form.controls.mode.value; return !this.paidMissing && this.paidNumber > 0 && !!m && m !== 'Cash' && !this.form.controls.reference.value.trim(); }
  get outstanding(): number { return this.totals().bad || this.paidMissing ? 0 : Math.max(0, this.totals().total - this.credit() - paise(this.paidNumber)); }

  paidError(): string {
    if (!this.submitted) return '';
    if (this.paidMissing) return 'Amount Received is required (use 0 if unpaid).';
    if (this.paidInvalid) return 'Amount Received must be between 0 and the amount still to pay, with at most two decimals.';
    return '';
  }

  get hasChosenItems(): boolean { return this.lines().some(l => !l.locked); }

  get hasErrors(): boolean {
    return !this.form.controls.patientId.value || this.dateInvalid || !this.form.controls.doctor.value || !this.lines().some(l => !l.locked) || this.totals().bad
      || this.discountReasonMissing || this.percentInvalid || this.paidInvalid || this.modeMissing || this.referenceMissing;
  }

  get dirty(): boolean { return !this.saved && (this.lines().some(l => !l.locked) || this.form.dirty); }

  async canLeave(): Promise<boolean> { return !this.dirty || confirmAsk('Discard the bill being prepared?'); }

  @HostListener('window:beforeunload', ['$event']) unload(e: BeforeUnloadEvent) { if (this.dirty) e.preventDefault(); }

  money(rupees: number): string { return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(rupees); }
  paiseMoney(p: number): string { return this.money(p / 100); }

  cancel(): void { void this.router.navigate(['/op-billing']); }

  save(): void {
    this.submitted = true;
    this.form.markAllAsTouched();
    if (this.hasErrors) { this.goToFirstError(); return; }
    const v = this.form.getRawValue();
    const t = this.totals();
    const paid = this.paidNumber;
    const reasonText = v.reason.trim() || (this.membership().membershipId ? 'Membership benefit ' + this.membership().membershipId : '');
    const picked = v.invoiceDate;
    const body: CreateOpInvoice = {
      appointmentId: this.appointment()?.id ?? null, applyAdvance: this.advanceCredit() > 0,
      invoiceDate: picked && Math.abs(picked.getTime() - this.now.getTime()) > 60000 ? picked.toISOString() : null,
      patientId: v.patientId, patientName: this.patient()?.label.split(' · ')[0] ?? '', doctorName: v.doctor,
      discountAmount: t.discount / 100, discountReason: reasonText || null, discountAuthorityId: v.authorityId, discountPercent: v.authorityId ? Number(v.percent) : null, totalPaid: paid,
      paymentMode: paid > 0 ? v.mode : 'Cash', paymentReference: paid > 0 ? v.reference.trim() || null : null,
      lines: this.lines().filter(l => !l.locked).map(l => l.consultationDoctorId
        ? { consultationDoctorId: l.consultationDoctorId, quantity: l.quantity }
        : { serviceId: l.serviceId, quantity: l.quantity }),
    };
    this.store.dispatch(OpInvoiceActions.createInvoice({ body }));
  }

  private goToFirstError(): void {
    setTimeout(() => {
      const error = document.querySelector('form .field-error, .field-error');
      const box = error?.closest('[class*="col-"]') ?? error?.parentElement;
      const field = box?.querySelector<HTMLElement>('input:not([disabled]), .p-select-label, textarea, [tabindex="0"]');
      if (!field) { error?.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
      field.scrollIntoView({ block: 'center', behavior: 'smooth' });
      field.focus({ preventScroll: true });
    }, 60);
  }
}
