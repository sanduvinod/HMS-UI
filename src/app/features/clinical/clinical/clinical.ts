import { Dialog } from 'primeng/dialog';
import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Store } from '@ngrx/store';
import { DatePicker } from 'primeng/datepicker';
import { Select } from 'primeng/select';
import { FloatLabel } from 'primeng/floatlabel';
import { InputText } from 'primeng/inputtext';
import { Textarea } from 'primeng/textarea';
import { Checkbox } from 'primeng/checkbox';
import { ProgressSpinner } from 'primeng/progressspinner';
import { activityCenter } from '../../../core/services/activity-center';
import { Toast } from '../../../shared/toast/toast';
import { ApiSession } from '../../../core/services/api-session';
import { ClinicalBoard, OpenClinicalRecord } from '../clinical-board/clinical-board';
import { ClinicalActions } from '../store/clinical.actions';
import { HospitalConfig, localDay, validDate } from '../../../core/services/hospital-config';
import { PatientStore } from '../../patients/patient-store';
import { InpatientStore } from '../../inpatient/inpatient-store';
import { ClinicalRecord, ClinicalStore } from '../clinical-store';

/** Doctor workspace: consultations and discharge summaries, drafted, finalized (locked) and printed. */
@Component({
  selector: 'app-clinical',
  imports: [Dialog, FormsModule, ReactiveFormsModule, Toast, DatePicker, Select, FloatLabel, InputText, Textarea, Checkbox, ProgressSpinner, ClinicalBoard],
  templateUrl: './clinical.html',
  styleUrl: './clinical.css',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class Clinical {
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly store = inject(Store);
  private readonly session = inject(ApiSession);
  get canWrite() { return this.session.can('consultations.write'); }
  readonly config = inject(HospitalConfig);
  private readonly dataStore = inject(ClinicalStore);
  private readonly patientStore = inject(PatientStore);
  private readonly inpatient = inject(InpatientStore);

  get activeDoctors() { return this.config.doctors.filter(d => d.active); }

  selected: ClinicalRecord | null = null;
  showCreate = false;
  createSubmitted = false;
  finalizeSubmitted = false;
  error = '';
  notice = '';
  saving = false;
  printView = false;
  printType: 'full' | 'prescription' = 'full';

  readonly createForm = this.fb.nonNullable.group({
    kind: ['Consultation' as ClinicalRecord['kind'], Validators.required],
    patientId: [''],
    doctorId: ['', Validators.required],
    admissionId: [''],
  });

  readonly recordForm = this.fb.nonNullable.group({
    complaint: [''],
    history: [''],
    allergies: [''],
    examination: [''],
    diagnosis: [''],
    course: [''],
    condition: [''],
    advice: [''],
    followUp: [''],
    reviewed: [false],
  });

  private readonly draftBridge = (() => {
    const comp = this;
    return {
      get kind(): ClinicalRecord['kind'] { return comp.createForm.controls.kind.value; },
      set kind(v: ClinicalRecord['kind']) { comp.createForm.controls.kind.setValue(v); },
      get patientId(): string { return comp.createForm.controls.patientId.value; },
      set patientId(v: string) { comp.createForm.controls.patientId.setValue(v); },
      get doctorId(): string { return comp.createForm.controls.doctorId.value; },
      set doctorId(v: string) { comp.createForm.controls.doctorId.setValue(v); },
      get admissionId(): string { return comp.createForm.controls.admissionId.value; },
      set admissionId(v: string) { comp.createForm.controls.admissionId.setValue(v); },
    };
  })();

  get draft() { return this.draftBridge; }
  set draft(v: { kind: ClinicalRecord['kind']; patientId: string; doctorId: string; admissionId: string }) {
    this.createForm.patchValue({
      kind: v.kind ?? 'Consultation',
      patientId: v.patientId ?? '',
      doctorId: v.doctorId ?? '',
      admissionId: v.admissionId ?? '',
    });
  }

  constructor() {
    // After a record is created, saved or finalized on the server, the list and the dashboard read their page again.
    this.dataStore.changed.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.store.dispatch(ClinicalActions.refreshRecords()));
    this.recordForm.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((val) => {
      if (this.selected && this.editable) {
        Object.assign(this.selected, {
          complaint: val.complaint ?? this.selected.complaint,
          history: val.history ?? this.selected.history,
          allergies: val.allergies ?? this.selected.allergies,
          examination: val.examination ?? this.selected.examination,
          diagnosis: val.diagnosis ?? this.selected.diagnosis,
          course: val.course ?? this.selected.course,
          condition: val.condition ?? this.selected.condition,
          advice: val.advice ?? this.selected.advice,
          followUp: val.followUp ?? this.selected.followUp,
          reviewed: val.reviewed ?? this.selected.reviewed,
        });
      }
    });
  }

  get patients() { return this.patientStore.list(); }
  get records(): ClinicalRecord[] { return this.dataStore.records; }
  set records(v: ClinicalRecord[]) { this.dataStore.records = v; }
  get discharged() { return this.inpatient.admissions.filter(a => a.status === 'Discharged'); }
  get editable() { return this.selected?.status === 'Draft'; }

  /** A row of the list was opened: turn the server's record into the screen's record and show it. */
  openFromBoard(e: OpenClinicalRecord): void {
    const r = this.dataStore.recordFromDto(e.row);
    if (!r) return;
    this.showCreate = false;
    this.open(r);
    if (e.print && r.status === 'Finalized') this.preview('full');
  }

  newRecord() {
    this.createSubmitted = false;
    this.createForm.reset({ kind: 'Consultation', patientId: '', doctorId: '', admissionId: '' });
    Object.assign(this, { showCreate: true, selected: null, printView: false, error: '' });
  }

  create() {
    if (this.saving) return;
    this.createSubmitted = true;
    this.createForm.markAllAsTouched();
    this.saving = true;
    try {
      this.error = '';
      const raw = this.createForm.getRawValue();
      const summary = raw.kind === 'Discharge summary';
      const admission = this.discharged.find(a => a.id === raw.admissionId);
      const patient = summary ? admission?.patient : this.patients.find(p => p.id === raw.patientId);
      const doctor = this.config.doctors.find(d => d.id === raw.doctorId && d.active);
      if (!patient || !doctor) { this.error = 'Select a patient or discharged admission and an active doctor.'; return; }
      if (summary && this.records.some(r => r.admissionId === admission!.id && r.kind === 'Discharge summary')) { this.error = 'A summary already exists for this admission. Open it from the list.'; return; }
      const r: ClinicalRecord = {
        id: 'CLN-' + String(this.records.length + 1).padStart(4, '0'), kind: raw.kind, patient: { ...patient }, doctor: doctor.name, date: localDay(),
        admissionId: admission?.id || '', complaint: '', history: '', allergies: '', examination: '', diagnosis: '', course: '', condition: '', advice: '', followUp: '',
        medicines: [], status: 'Draft', reviewed: false, finalizedAt: '',
      };
      this.records = [r, ...this.records];
      this.dataStore.created(r);
      this.createSubmitted = false;
      this.open(r);
      this.showCreate = false;
    } finally {
      this.saving = false;
    }
  }

  open(r: ClinicalRecord) {
    this.finalizeSubmitted = false;
    Object.assign(this, { selected: r, printView: false, error: '', notice: '' });
    this.recordForm.patchValue({
      complaint: r.complaint || '',
      history: r.history || '',
      allergies: r.allergies || '',
      examination: r.examination || '',
      diagnosis: r.diagnosis || '',
      course: r.course || '',
      condition: r.condition || '',
      advice: r.advice || '',
      followUp: r.followUp || '',
      reviewed: r.reviewed,
    }, { emitEvent: false });
    if (r.status === 'Draft') this.recordForm.enable({ emitEvent: false });
    else this.recordForm.disable({ emitEvent: false });
  }

  saveDraft() {
    if (this.saving) return;
    this.saving = true;
    try {
      const r = this.selected;
      if (!r || r.status !== 'Draft') return;
      this.dataStore.saved(r);
      this.notice = 'Draft saved.';
      this.error = '';
    } finally {
      this.saving = false;
    }
  }

  addMedicine() { if (this.editable) this.selected!.medicines.push({ name: '', dose: '', route: '', frequency: '', duration: '', instructions: '' }); }
  removeMedicine(index: number) { if (this.editable) this.selected!.medicines.splice(index, 1); }

  finalize() {
    if (this.saving) return;
    this.finalizeSubmitted = true;
    this.recordForm.markAllAsTouched();
    this.saving = true;
    try {
      const r = this.selected;
      if (!r || r.status !== 'Draft') return;
      this.error = '';
      if (!r.complaint.trim() || !r.diagnosis.trim() || !r.advice.trim() || !r.allergies.trim()) { this.error = 'Complete complaint/reason, diagnosis, allergy review and advice.'; return; }
      if (r.kind === 'Discharge summary' && (!r.course.trim() || !r.condition.trim())) { this.error = 'Complete the hospital course and discharge condition.'; return; }
      if (r.medicines.some(m => ![m.name, m.dose, m.route, m.frequency, m.duration].every(v => v.trim()))) { this.error = 'Complete medicine, dose, route, frequency and duration, or remove the empty row.'; return; }
      if (r.followUp && (!validDate(r.followUp) || r.followUp < r.date)) { this.error = 'Choose a valid follow-up date on or after the record date.'; return; }
      if (!r.reviewed) { this.error = 'Confirm review before finalizing this record.'; return; }
      const snapshot: ClinicalRecord = { ...r, patient: { ...r.patient }, medicines: r.medicines.map(m => ({ ...m })), status: 'Finalized', finalizedAt: new Date().toLocaleString('en-IN') };
      this.records = this.records.map(x => (x.id === r.id ? snapshot : x));
      this.selected = snapshot;
      this.recordForm.disable({ emitEvent: false });
      this.dataStore.finalized(snapshot);
      this.finalizeSubmitted = false;
      this.notice = 'Record finalized. Editing is locked.';
      activityCenter.push('Doctor workspace', this.notice);
    } finally {
      this.saving = false;
    }
  }

  preview(type: 'full' | 'prescription') { if (this.selected?.status !== 'Finalized') return; this.printType = type; this.printView = true; }
  print() { if (this.printView && this.selected?.status === 'Finalized') window.print(); }
}