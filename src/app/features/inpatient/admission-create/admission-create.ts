import { ChangeDetectionStrategy, Component, HostListener, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { Select } from 'primeng/select';
import { FloatLabel } from 'primeng/floatlabel';
import { InputText } from 'primeng/inputtext';
import { Textarea } from 'primeng/textarea';
import { ProgressSpinner } from 'primeng/progressspinner';
import { activityCenter } from '../../../core/services/activity-center';
import { HospitalConfig } from '../../../core/services/hospital-config';
import { LeaveCheck } from '../../../core/guards/unsaved-changes-guard';
import { confirmAsk } from '../../../shared/confirm';
import { Toast } from '../../../shared/toast/toast';
import { PatientStore } from '../../patients/patient-store';
import { Admission, InpatientStore } from '../inpatient-store';
import { Bed, assertAvailable } from '../inpatient-model';
import { twoDecimals } from '../../../shared/api-format';

@Component({
  selector: 'app-admission-create',
  imports: [ReactiveFormsModule, Select, FloatLabel, InputText, Textarea, Toast, ProgressSpinner],
  templateUrl: './admission-create.html',
  styleUrl: './admission-create.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdmissionCreate implements LeaveCheck {
  readonly config = inject(HospitalConfig);
  private readonly fb = inject(FormBuilder);
  private readonly dataStore = inject(InpatientStore);
  private readonly patientStore = inject(PatientStore);
  private readonly router = inject(Router);

  readonly paymentModes = ['Cash', 'UPI', 'Card', 'Bank transfer'];

  readonly admissionForm = this.fb.nonNullable.group({
    patientId: ['', Validators.required],
    doctor: ['', Validators.required],
    bedId: ['', Validators.required],
    reason: ['', Validators.required],
    initialDeposit: [0, [Validators.min(0)]],
    initialMode: ['', Validators.required],
    initialReference: [''],
  });

  get patientId(): string { return this.admissionForm.controls.patientId.value; }
  set patientId(v: string) { this.admissionForm.controls.patientId.setValue(v); }
  get doctor(): string { return this.admissionForm.controls.doctor.value; }
  set doctor(v: string) { this.admissionForm.controls.doctor.setValue(v); }
  get bedId(): string { return this.admissionForm.controls.bedId.value; }
  set bedId(v: string) { this.admissionForm.controls.bedId.setValue(v); }
  get reason(): string { return this.admissionForm.controls.reason.value; }
  set reason(v: string) { this.admissionForm.controls.reason.setValue(v); }
  get initialDeposit(): number { return this.admissionForm.controls.initialDeposit.value; }
  set initialDeposit(v: number) { this.admissionForm.controls.initialDeposit.setValue(v); }
  get initialMode(): string { return this.admissionForm.controls.initialMode.value; }
  set initialMode(v: string) { this.admissionForm.controls.initialMode.setValue(v); }
  get initialReference(): string { return this.admissionForm.controls.initialReference.value; }
  set initialReference(v: string) { this.admissionForm.controls.initialReference.setValue(v); }

  submitted = false;
  saving = false;
  readonly presetBed = (() => { const b = this.router.parseUrl(this.router.url).queryParams['bed']; if (b) this.admissionForm.controls.bedId.setValue(String(b)); return b; })();
  error = '';
  notice = '';
  private saved = false;

  get patients() { return this.patientStore.list(); }
  get doctors() { return this.config.doctors.filter(d => d.active).map(d => d.name + ' · ' + d.specialty); }
  get beds(): Bed[] { return this.dataStore.beds; }
  get available() { return this.beds.filter(b => b.state === 'Available'); }
  get admissions(): Admission[] { return this.dataStore.admissions; }
  get activePatients() { return this.patients.filter(p => !this.admissions.some(a => a.patient.id === p.id && a.status === 'Admitted')); }

  get patientInvalid(): boolean { return !this.patientId; }
  get doctorInvalid(): boolean { return !this.doctor; }
  get bedInvalid(): boolean { return !this.bedId; }
  get reasonInvalid(): boolean { return !this.reason.trim(); }
  get depositInvalid(): boolean {
    return !Number.isFinite(Number(this.initialDeposit)) || Number(this.initialDeposit) < 0 || !twoDecimals(Number(this.initialDeposit));
  }
  get hasErrors(): boolean {
    return this.patientInvalid || this.doctorInvalid || this.bedInvalid || this.reasonInvalid || this.depositInvalid || this.modeInvalid || this.refInvalid;
  }
  get modeInvalid(): boolean { return !this.paymentModes.includes(this.initialMode); }
  get refInvalid(): boolean {
    return Number(this.initialDeposit) > 0 && this.initialMode !== 'Cash' && !this.initialReference.trim();
  }

  get dirty() {
    if (this.saved) return false;
    return !!(this.patientId || this.doctor || this.bedId || this.reason || this.initialDeposit || this.initialReference);
  }

  day() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  now() { return new Date().toLocaleString('en-IN'); }
  money(p: number) { return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(p / 100); }

  get hasFreeBed() { return this.available.length > 0; }
  openBeds() { void this.router.navigate(['/admissions']); }
  back() { void this.router.navigate(['/ip-billing']); }

  admit() {
    this.submitted = true;
    this.admissionForm.markAllAsTouched();
    this.error = '';
    try {
      const patient = this.activePatients.find(p => p.id === this.patientId);
      const bed = this.beds.find(b => b.id === this.bedId);
      assertAvailable(bed);
      if (!patient || !this.doctor || !this.reason.trim()) throw new Error('Select patient and doctor, and enter the admission reason.');
      const dep = Number(this.initialDeposit);
      if (!Number.isFinite(dep) || dep < 0 || !twoDecimals(dep)) throw new Error('Enter a valid deposit.');
      if (!this.paymentModes.includes(this.initialMode)) throw new Error('Select a payment mode.');
      if (dep > 0 && this.initialMode !== 'Cash' && !this.initialReference.trim()) throw new Error('Enter the transaction reference for a non-cash deposit.');

      this.saving = true;
      const at = this.now();
      const deposit = dep > 0;
      const nextId = 'ADM-' + String(this.admissions.length + 1).padStart(3, '0');
      const a: Admission = {
        admittedDay: this.day(),
        id: nextId,
        patient: { ...patient },
        doctor: this.doctor,
        reason: this.reason.trim(),
        bedId: bed!.id,
        at,
        status: 'Admitted',
        charges: [{ id: 1, name: 'Bed ' + bed!.id + ' · Day 1', rate: bed!.rate, units: 1, date: this.day() }],
        deposits: deposit ? [dep] : [],
        payments: deposit ? [{ id: 1, date: this.day(), amount: dep, mode: this.initialMode, reference: this.initialReference.trim() }] : [],
        history: [at + ' · Admitted to ' + bed!.id],
      };

      bed!.state = 'Occupied';
      this.dataStore.beds = [...this.beds];
      this.dataStore.admissions = [a, ...this.admissions];
      this.dataStore.admitted(a);

      const msg = `${a.patient.name} admitted to bed ${bed!.id}.`;
      activityCenter.push('IP billing', msg);
      this.saved = true;
      this.saving = false;
      let tries = 0;
      const wait = setInterval(() => {
        tries++;
        if (a.apiId) { clearInterval(wait); void this.router.navigate(['/ip-billing', a.apiId, 'view'], { queryParams: { mode: 'services' } }); }
        else if (tries > 25) { clearInterval(wait); void this.router.navigate(['/ip-billing']); }
      }, 200);
    } catch (e) {
      this.saving = false;
      this.error = (e as Error).message || 'Failed to confirm admission.';
    }
  }

  async canLeave(): Promise<boolean> {
    return !this.dirty || confirmAsk('Discard the new admission form?');
  }

  @HostListener('window:beforeunload', ['$event']) unload(e: BeforeUnloadEvent) {
    if (this.dirty) { e.preventDefault(); e.returnValue = ''; }
  }
}