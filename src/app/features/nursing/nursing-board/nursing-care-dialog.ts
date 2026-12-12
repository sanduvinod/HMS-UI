import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormBuilder, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormsModule } from '@angular/forms';
import { Dialog } from 'primeng/dialog';
import { FloatLabel } from 'primeng/floatlabel';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import { Textarea } from 'primeng/textarea';
import { ApiError, errorMessage, ui } from '../../../core/services/api-session';
import { confirmAsk } from '../../../shared/confirm';
import { NurseOption, NursingCare, NursingPatient, ServiceGroup, ServiceOption, ServiceRequest, Vital } from '../nursing-care.service';

type Tab = 'vitals' | 'services' | 'activity';
interface CartLine { service: ServiceOption; quantity: number }

const n = () => new FormControl<number | null>(null);

@Component({
  selector: 'app-nursing-care-dialog',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule, Dialog, FloatLabel, InputText, Select, Textarea, DatePipe, DecimalPipe],
  templateUrl: './nursing-care-dialog.html',
  styleUrl: './nursing-board.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NursingCareDialog implements OnInit {
  private readonly care = inject(NursingCare);
  private readonly fb = inject(FormBuilder);

  readonly patient = input.required<NursingPatient>();
  readonly nurses = input<NurseOption[]>([]);
  readonly restricted = input(false);
  readonly canWrite = input(true);
  readonly startTab = input<Tab>('vitals');
  readonly closed = output<void>();
  readonly changed = output<void>();

  readonly tab = signal<Tab>('vitals');
  readonly nurseOptions = computed(() => this.nurses().map(x => ({ label: x.onDutyFloor ? `${x.name} · ${x.onDutyFloor}` : x.name, value: x.employeeId })));

  readonly vitalsForm = this.fb.group({
    nurse: new FormControl<string | null>(null),
    temperatureC: new FormControl<number | null>(null, [Validators.min(30), Validators.max(45)]),
    pulseRate: new FormControl<number | null>(null, [Validators.min(20), Validators.max(250)]),
    respiratoryRate: new FormControl<number | null>(null, [Validators.min(4), Validators.max(80)]),
    systolicBp: new FormControl<number | null>(null, [Validators.min(40), Validators.max(300)]),
    diastolicBp: new FormControl<number | null>(null, [Validators.min(20), Validators.max(200)]),
    spo2: new FormControl<number | null>(null, [Validators.min(30), Validators.max(100)]),
    weightKg: new FormControl<number | null>(null, [Validators.min(0.3), Validators.max(500)]),
    heightCm: new FormControl<number | null>(null, [Validators.min(20), Validators.max(260)]),
    bloodSugar: new FormControl<number | null>(null, [Validators.min(10), Validators.max(1500)]),
    notes: new FormControl<string>('', [Validators.maxLength(1000)]),
  });
  readonly vitalsFields = [
    { key: 'temperatureC', label: 'Temperature (°C)', step: '0.1' }, { key: 'pulseRate', label: 'Pulse (/min)', step: '1' },
    { key: 'respiratoryRate', label: 'Respiration (/min)', step: '1' }, { key: 'systolicBp', label: 'Systolic BP (mmHg)', step: '1' },
    { key: 'diastolicBp', label: 'Diastolic BP (mmHg)', step: '1' }, { key: 'spo2', label: 'SpO₂ (%)', step: '1' },
    { key: 'weightKg', label: 'Weight (kg)', step: '0.1' }, { key: 'heightCm', label: 'Height (cm)', step: '0.1' }, { key: 'bloodSugar', label: 'Blood sugar (mg/dL)', step: '0.1' },
  ] as const;
  readonly vitalsSubmitted = signal(false);
  readonly vitalsError = signal('');
  readonly savingVitals = signal(false);
  assignNurse: string | null = null;
  assignNote = '';
  readonly assigning = signal(false);

  readonly catalog = signal<ServiceOption[]>([]);
  readonly catalogError = signal('');
  readonly group = signal<ServiceGroup | 'All'>('All');
  readonly groups: (ServiceGroup | 'All')[] = ['All', 'General', 'Laboratory', 'Radiology', 'Pharmacy'];
  readonly groupOptions = computed(() => {
    const list = this.catalog();
    const g = this.group();
    return list.filter(s => g === 'All' || s.group === g).map(s => ({ label: `${s.name} · ₹ ${s.price.toLocaleString('en-IN')}`, value: s.id }));
  });
  pick: string | null = null;
  pickQty = 1;
  readonly cart = signal<CartLine[]>([]);
  readonly cartTotal = computed(() => this.cart().reduce((s, l) => s + l.service.price * l.quantity, 0));
  serviceNote = '';
  readonly servicesError = signal('');
  readonly savingServices = signal(false);
  private requestKey = crypto.randomUUID();

  readonly vitals = signal<Vital[]>([]);
  readonly requests = signal<ServiceRequest[]>([]);
  readonly activityLoading = signal(false);
  readonly activityError = signal('');

  readonly billingTarget = computed(() => this.patient().type === 'IP'
    ? `IP bill of admission ${this.patient().reference}`
    : 'Today’s OP bill for this patient (a new bill is opened if there is none)');

  ngOnInit(): void {
    this.tab.set(this.startTab());
    const p = this.patient();
    this.vitalsForm.controls.nurse.setValue(this.restricted() ? null : p.nurseEmployeeId);
    this.assignNurse = p.nurseEmployeeId;
    void this.loadCatalog();
    void this.loadActivity();
  }

  setTab(t: Tab) { this.tab.set(t); if (t === 'activity') void this.loadActivity(); }

  private encounter() {
    const p = this.patient();
    return { patientType: p.type, admissionId: p.admissionId, appointmentId: p.appointmentId };
  }

  fieldError(key: string): string {
    const c = this.vitalsForm.get(key);
    if (!c || !c.invalid || !(this.vitalsSubmitted() || c.dirty)) return '';
    return c.hasError('min') || c.hasError('max') ? 'Out of the allowed range.' : 'Check this value.';
  }

  async saveVitals(): Promise<void> {
    this.vitalsSubmitted.set(true); this.vitalsError.set('');
    const v = this.vitalsForm.getRawValue();
    if (this.vitalsForm.invalid) { this.vitalsError.set('Check the highlighted readings.'); return; }
    if (![v.temperatureC, v.pulseRate, v.respiratoryRate, v.systolicBp, v.diastolicBp, v.spo2, v.weightKg, v.heightCm, v.bloodSugar].some(x => x !== null)) { this.vitalsError.set('Enter at least one reading.'); return; }
    if ((v.systolicBp === null) !== (v.diastolicBp === null)) { this.vitalsError.set('Enter both systolic and diastolic blood pressure.'); return; }
    if (v.systolicBp !== null && v.diastolicBp !== null && v.systolicBp <= v.diastolicBp) { this.vitalsError.set('Systolic pressure must be higher than diastolic.'); return; }
    if (!this.restricted() && !v.nurse) { this.vitalsError.set('Choose the nurse recording these vitals.'); return; }
    this.savingVitals.set(true);
    try {
      await this.care.recordVitals({
        ...this.encounter(), nurseEmployeeId: v.nurse, temperatureC: v.temperatureC, pulseRate: v.pulseRate, respiratoryRate: v.respiratoryRate, systolicBp: v.systolicBp,
        diastolicBp: v.diastolicBp, spo2: v.spo2, weightKg: v.weightKg, heightCm: v.heightCm, bloodSugar: v.bloodSugar, notes: (v.notes ?? '').trim() || null,
      });
      ui.toast(`Vitals recorded for ${this.patient().patientName}.`);
      this.vitalsForm.reset({ nurse: v.nurse }); this.vitalsSubmitted.set(false);
      this.changed.emit();
      await this.loadActivity();
    } catch (e) { this.vitalsError.set(errorMessage(e)); }
    finally { this.savingVitals.set(false); }
  }

  async assignVitals(): Promise<void> {
    this.vitalsError.set('');
    if (!this.assignNurse) { this.vitalsError.set('Choose the nurse to assign.'); return; }
    this.assigning.set(true);
    try {
      await this.care.assignVitals({ ...this.encounter(), nurseEmployeeId: this.assignNurse, note: this.assignNote.trim() || null });
      ui.toast('Nurse assigned to record the vitals.');
      this.changed.emit();
    } catch (e) { this.vitalsError.set(errorMessage(e)); }
    finally { this.assigning.set(false); }
  }

  private async loadCatalog(): Promise<void> {
    try { this.catalog.set(await this.care.catalog()); }
    catch (e) { this.catalogError.set(errorMessage(e)); }
  }

  setGroup(g: ServiceGroup | 'All') { this.group.set(g); this.pick = null; }

  addToCart() {
    const s = this.catalog().find(x => x.id === this.pick);
    if (!s) return;
    const qty = Math.min(99, Math.max(1, Math.floor(Number(this.pickQty) || 1)));
    this.cart.update(c => {
      const at = c.findIndex(l => l.service.id === s.id);
      return at >= 0 ? c.map((l, i) => (i === at ? { ...l, quantity: Math.min(99, l.quantity + qty) } : l)) : [...c, { service: s, quantity: qty }];
    });
    this.pick = null; this.pickQty = 1;
  }
  removeFromCart(id: string) { this.cart.update(c => c.filter(l => l.service.id !== id)); }

  async saveServices(allowRepeat = false): Promise<void> {
    this.servicesError.set('');
    if (!this.cart().length) { this.servicesError.set('Add at least one service.'); return; }
    this.savingServices.set(true);
    try {
      const done = await this.care.addServices({
        ...this.encounter(), requestKey: this.requestKey, nurseEmployeeId: this.restricted() ? null : (this.vitalsForm.controls.nurse.value ?? this.patient().nurseEmployeeId),
        note: this.serviceNote.trim() || null, allowRepeat, items: this.cart().map(l => ({ serviceId: l.service.id, quantity: l.quantity })),
      });
      const depts = [...new Set(done.flatMap(r => r.orders.map(o => o.department)))];
      ui.toast(`${done.length} service${done.length === 1 ? '' : 's'} added and billed.` + (depts.length ? ` ${depts.join(' and ')} notified.` : ''));
      this.cart.set([]); this.serviceNote = ''; this.requestKey = crypto.randomUUID();
      this.changed.emit();
      await this.loadActivity();
    } catch (e) {
      const err = e as ApiError;
      if (err?.code === 'DUPLICATE_SERVICE') {
        if (await confirmAsk(err.message + ' Add and bill again?')) { this.savingServices.set(false); return this.saveServices(true); }
      } else this.servicesError.set(errorMessage(e));
    } finally { this.savingServices.set(false); }
  }

  async loadActivity(): Promise<void> {
    this.activityLoading.set(true); this.activityError.set('');
    try {
      const id = this.patient().patientId;
      const [v, r] = await Promise.all([this.care.vitals({ patientId: id, pageSize: 10 }), this.care.serviceRequests({ patientId: id, pageSize: 20 })]);
      this.vitals.set(v.items); this.requests.set(r.items);
    } catch (e) { this.activityError.set(errorMessage(e)); }
    finally { this.activityLoading.set(false); }
  }

  bp(v: Vital): string { return v.systolicBp !== null && v.diastolicBp !== null ? `${v.systolicBp}/${v.diastolicBp}` : '—'; }
  val(x: number | null): string { return x === null || x === undefined ? '—' : String(x); }
  orderChip(status: string): string { return status === 'Completed' ? 'done' : status === 'Cancelled' ? 'unpaid' : 'part'; }
}
