import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FloorDuty } from '../floor-duty/floor-duty';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { DatePicker } from 'primeng/datepicker';
import { Select } from 'primeng/select';
import { FloatLabel } from 'primeng/floatlabel';
import { InputText } from 'primeng/inputtext';
import { Textarea } from 'primeng/textarea';
import { IconField } from 'primeng/iconfield';
import { InputIcon } from 'primeng/inputicon';
import { activityCenter } from '../../../core/services/activity-center';
import { Toast } from '../../../shared/toast/toast';
import { exportToCsv } from '../../../shared/export-csv';
import { Column, DataTable, HmsCell } from '../../../shared/ui/data-table';
import { FilterBar } from '../../../shared/ui/filter-bar';
import { EmployeeStore } from '../../employees/employee-store';
import { urlOf } from '../../../core/navigation';
import { Indents } from '../../../shared/indents/indents';
import { InpatientStore } from '../../inpatient/inpatient-store';
import { PharmacyStore } from '../../pharmacy/pharmacy-store';
import { CareTask, NursingEntry, NursingStore } from '../nursing-store';

import { PageHeader } from '../../../shared/ui/page-header';
const VITAL_LABELS: Record<string, string> = { temperature: 'Temperature °C', pulse: 'Pulse /min', respiration: 'Respiration /min', systolic: 'Systolic mmHg', diastolic: 'Diastolic mmHg', spo2: 'SpO₂ %' };

@Component({
  selector: 'app-nursing',
  imports: [PageHeader, FormsModule, ReactiveFormsModule, Indents, Toast, Select, DatePicker, FloatLabel, InputText, Textarea, IconField, InputIcon, FloorDuty, DataTable, HmsCell, FilterBar],
  templateUrl: './nursing.html',
  styleUrl: './nursing.css',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class Nursing {
  private readonly fb = inject(FormBuilder);
  private readonly dataStore = inject(NursingStore);
  private readonly employeeStore = inject(EmployeeStore);
  private readonly inpatient = inject(InpatientStore);
  private readonly pharmacy = inject(PharmacyStore);
  private readonly router = inject(Router);

  get handoverNurses() { return this.nurses.filter(n => n.id !== this.nurse); }

  readonly taskColumns: Column[] = [
    { field: 'name', header: 'Care Task', sortable: true }, { field: 'assignee', header: 'Assignee', sortable: true },
    { field: 'priority', header: 'Priority', sortable: true }, { field: 'due', header: 'Due' }, { field: 'status', header: 'Status' },
  ];
  readonly recordColumns: Column[] = [
    { field: 'kind', header: 'Entry Type', sortable: true }, { field: 'text', header: 'Details' },
    { field: 'nurse', header: 'Nurse', sortable: true }, { field: 'at', header: 'Timestamp', sortable: true },
  ];
  loading = false;

  readonly selectorForm = this.fb.nonNullable.group({
    patientSearch: [''],
    admissionId: [''],
    nurse: [''],
  });

  readonly vitalsForm = this.fb.nonNullable.group({
    temperature: [''],
    pulse: [''],
    respiration: [''],
    systolic: [''],
    diastolic: [''],
    spo2: [''],
  });

  readonly noteForm = this.fb.nonNullable.group({
    handoverTo: [''],
    note: ['', Validators.required],
  });

  readonly ioForm = this.fb.nonNullable.group({
    intake: [0, [Validators.min(0)]],
    output: [0, [Validators.min(0)]],
    ioReason: ['', Validators.required],
  });

  readonly medForm = this.fb.nonNullable.group({
    medicineKey: ['', Validators.required],
    medStatus: ['Given', Validators.required],
    medNote: ['', Validators.required],
  });

  readonly taskForm = this.fb.nonNullable.group({
    taskName: ['', Validators.required],
    taskAssignee: ['', Validators.required],
    taskPriority: ['Routine', Validators.required],
    taskDue: [''],
  });

  private readonly vitalsBridge = (() => {
    const comp = this;
    return {
      get temperature(): string { return comp.vitalsForm.controls.temperature.value; },
      set temperature(v: string) { comp.vitalsForm.controls.temperature.setValue(v); },
      get pulse(): string { return comp.vitalsForm.controls.pulse.value; },
      set pulse(v: string) { comp.vitalsForm.controls.pulse.setValue(v); },
      get respiration(): string { return comp.vitalsForm.controls.respiration.value; },
      set respiration(v: string) { comp.vitalsForm.controls.respiration.setValue(v); },
      get systolic(): string { return comp.vitalsForm.controls.systolic.value; },
      set systolic(v: string) { comp.vitalsForm.controls.systolic.setValue(v); },
      get diastolic(): string { return comp.vitalsForm.controls.diastolic.value; },
      set diastolic(v: string) { comp.vitalsForm.controls.diastolic.setValue(v); },
      get spo2(): string { return comp.vitalsForm.controls.spo2.value; },
      set spo2(v: string) { comp.vitalsForm.controls.spo2.setValue(v); },
    };
  })();

  get patientSearch(): string { return this.selectorForm.controls.patientSearch.value; }
  set patientSearch(v: string) { this.selectorForm.controls.patientSearch.setValue(v); }
  get admissionId(): string { return this.selectorForm.controls.admissionId.value; }
  set admissionId(v: string) { this.selectorForm.controls.admissionId.setValue(v); }
  get nurse(): string { return this.selectorForm.controls.nurse.value; }
  set nurse(v: string) { this.selectorForm.controls.nurse.setValue(v); }

  get vitals() { return this.vitalsBridge; }
  set vitals(v: { temperature: string; pulse: string; respiration: string; systolic: string; diastolic: string; spo2: string }) {
    this.vitalsForm.patchValue({
      temperature: v.temperature ?? '',
      pulse: v.pulse ?? '',
      respiration: v.respiration ?? '',
      systolic: v.systolic ?? '',
      diastolic: v.diastolic ?? '',
      spo2: v.spo2 ?? '',
    });
  }

  get handoverTo(): string { return this.noteForm.controls.handoverTo.value; }
  set handoverTo(v: string) { this.noteForm.controls.handoverTo.setValue(v); }
  get note(): string { return this.noteForm.controls.note.value; }
  set note(v: string) { this.noteForm.controls.note.setValue(v); }

  get intake(): number { return this.ioForm.controls.intake.value; }
  set intake(v: number) { this.ioForm.controls.intake.setValue(v); }
  get output(): number { return this.ioForm.controls.output.value; }
  set output(v: number) { this.ioForm.controls.output.setValue(v); }
  get ioReason(): string { return this.ioForm.controls.ioReason.value; }
  set ioReason(v: string) { this.ioForm.controls.ioReason.setValue(v); }

  get medicineKey(): string { return this.medForm.controls.medicineKey.value; }
  set medicineKey(v: string) { this.medForm.controls.medicineKey.setValue(v); }
  get medStatus(): string { return this.medForm.controls.medStatus.value; }
  set medStatus(v: string) { this.medForm.controls.medStatus.setValue(v); }
  get medNote(): string { return this.medForm.controls.medNote.value; }
  set medNote(v: string) { this.medForm.controls.medNote.setValue(v); }

  get taskName(): string { return this.taskForm.controls.taskName.value; }
  set taskName(v: string) { this.taskForm.controls.taskName.setValue(v); }
  get taskAssignee(): string { return this.taskForm.controls.taskAssignee.value; }
  set taskAssignee(v: string) { this.taskForm.controls.taskAssignee.setValue(v); }
  get taskPriority(): string { return this.taskForm.controls.taskPriority.value; }
  set taskPriority(v: string) { this.taskForm.controls.taskPriority.setValue(v); }
  get taskDue(): string { return this.taskForm.controls.taskDue.value; }
  set taskDue(v: string) { this.taskForm.controls.taskDue.setValue(v); }

  error = '';
  notice = '';
  tab = 'Vitals';
  taskSearch = '';
  recordSearch = '';
  recordKindFilter = '';
  noteSubmitted = false;
  taskSubmitted = false;
  ioSubmitted = false;
  medSubmitted = false;

  get entries(): NursingEntry[] { return this.dataStore.entries; }
  set entries(v: NursingEntry[]) { this.dataStore.entries = v; }
  get tasks(): CareTask[] { return this.dataStore.tasks; }
  set tasks(v: CareTask[]) { this.dataStore.tasks = v; }
  get assignedNurses(): Record<string, string> { return this.dataStore.assignedNurses; }
  set assignedNurses(v: Record<string, string>) { this.dataStore.assignedNurses = v; }

  get nurses() { return this.employeeStore.employees.filter(e => e.active && e.role.toLowerCase() === 'nurse'); }
  get recordingNurse() { return this.nurses.find(e => e.id === this.nurse); }
  get admissions() { return this.inpatient.admissions; }
  get admission() { return this.admissions.find(a => a.id === this.admissionId); }
  get admissionOptions() {
    const q = this.patientSearch.trim().toLowerCase();
    return this.admissions.filter(a => [a.patient.name, a.patient.id, a.bedId, a.id].join(' ').toLowerCase().includes(q) || a.id === this.admissionId);
  }
  get editable() { return this.admission?.status === 'Admitted'; }
  get records() { return this.entries.filter(e => e.admissionId === this.admissionId); }
  get filteredRecords() {
    const q = this.recordSearch.trim().toLowerCase();
    return this.records.filter(r =>
      (!this.recordKindFilter || r.kind === this.recordKindFilter) &&
      (!q || [r.id, r.kind, r.text, r.nurse].join(' ').toLowerCase().includes(q))
    );
  }
  get recordKinds() { return [...new Set(this.records.map(r => r.kind))]; }
  get careTasks() { return this.tasks.filter(t => t.admissionId === this.admissionId); }
  get filteredTasks() {
    const q = this.taskSearch.trim().toLowerCase();
    return this.careTasks.filter(t => !q || [t.id, t.name, t.assignee, t.priority].join(' ').toLowerCase().includes(q));
  }
  get pendingTasks() { return this.careTasks.filter(t => !t.done); }
  overdue(t: CareTask) { return !t.done && !!t.due && new Date(t.due).getTime() < Date.now(); }

  get medicineOptions() { return [...new Set(this.pharmacy.stock.map(i => i.medicine))]; }

  get medicines() {
    const admission = this.admission;
    if (!admission) return [];
    return this.medicineOptions.map(m => ({ key: m, label: m, record: 'Pharmacy stock' }));
  }

  refreshList() {
    this.loading = true;
    setTimeout(() => { this.loading = false; }, 120);
  }

  resetTaskFilters() { this.taskSearch = ''; }
  resetRecordFilters() { this.recordSearch = ''; this.recordKindFilter = ''; }

  exportTasksCsv() {
    exportToCsv('nursing-care-tasks.csv', this.filteredTasks.map((t, idx) => ({
      '#': idx + 1,
      'Task ID': t.id,
      'Task': t.name,
      'Assignee': t.assignee,
      'Priority': t.priority,
      'Due': t.due || '—',
      'Status': t.done ? 'Completed' : 'Pending',
    })));
  }

  exportRecordsCsv() {
    exportToCsv('nursing-records.csv', this.filteredRecords.map((r, idx) => ({
      '#': idx + 1,
      'Entry ID': r.id,
      'Kind': r.kind,
      'Details': r.text,
      'Nurse': r.nurse,
      'Timestamp': r.at,
    })));
  }

  manageNurses() { void this.router.navigateByUrl(urlOf('employees')); }

  select() {
    this.noteSubmitted = this.taskSubmitted = this.ioSubmitted = this.medSubmitted = false;
    this.vitalsForm.reset({ temperature: '', pulse: '', respiration: '', systolic: '', diastolic: '', spo2: '' });
    this.noteForm.reset({ handoverTo: '', note: '' });
    this.ioForm.reset({ intake: 0, output: 0, ioReason: '' });
    this.medForm.reset({ medicineKey: '', medStatus: 'Given', medNote: '' });
    Object.assign(this, { error: '', notice: '' });
  }

  private allowed() {
    if (!this.editable || !this.recordingNurse) { this.error = 'Choose an active admission and select an active nurse from Employees.'; return false; }
    this.error = '';
    return true;
  }

  private append(kind: string, text: string) {
    this.entries = [{ id: 'NUR-' + (this.entries.length + 1), admissionId: this.admissionId, at: new Date().toLocaleString('en-IN'), nurse: this.recordingNurse!.name, kind, text }, ...this.entries];
    this.dataStore.entryAdded(this.entries[0], this.nurse);
    this.notice = 'Nursing entry saved.';
    activityCenter.push('Nursing', this.notice);
  }

  assign() {
    if (!this.allowed()) return;
    this.assignedNurses[this.admissionId] = this.recordingNurse!.name;
    this.dataStore.nurseAssigned(this.admissionId, this.nurse);
    this.notice = 'Nurse assigned to this admission.';
    activityCenter.push('Nursing', this.notice);
  }

  saveVitals() {
    if (!this.allowed()) return;
    const raw = this.vitalsForm.getRawValue();
    const values = Object.entries(raw).filter(([, v]) => v !== '' && v !== null);
    if (!values.length || values.some(([k, v]) => !Number.isFinite(Number(v)) || Number(v) <= 0 || (k === 'spo2' && Number(v) > 100))) { this.error = 'Enter at least one positive numeric value. SpO₂ cannot exceed 100%.'; return; }
    if (Boolean(raw.systolic) !== Boolean(raw.diastolic)) { this.error = 'Enter both blood pressure values.'; return; }
    this.append('Vitals', values.map(([k, v]) => VITAL_LABELS[k] + ': ' + v).join(' · '));
    this.vitalsForm.reset({ temperature: '', pulse: '', respiration: '', systolic: '', diastolic: '', spo2: '' });
  }

  saveNote() {
    this.noteSubmitted = true;
    this.noteForm.markAllAsTouched();
    if (!this.allowed()) return;
    if (!this.note.trim()) { this.error = 'Enter a nursing note or handover.'; return; }
    const handover = this.tab === 'Handover', receiver = this.nurses.find(n => n.id === this.handoverTo);
    if (handover && (!receiver || receiver.id === this.nurse)) { this.error = 'Select a different active nurse to receive the handover.'; return; }
    this.append(handover ? 'Handover' : 'Nursing note', this.note.trim() + (handover ? ' · To ' + receiver!.name : ''));
    this.noteSubmitted = false;
    this.noteForm.reset({ handoverTo: '', note: '' });
  }

  saveIO() {
    this.ioSubmitted = true;
    this.ioForm.markAllAsTouched();
    if (!this.allowed()) return;
    const inVal = Number(this.intake), outVal = Number(this.output);
    if (!Number.isFinite(inVal) || !Number.isFinite(outVal) || inVal < 0 || outVal < 0 || inVal + outVal === 0 || !this.ioReason.trim()) {
      this.error = 'Enter non-negative volumes, at least one above zero, and a description.';
      return;
    }
    this.append('Intake / output', 'Intake ' + inVal + ' ml · Output ' + outVal + ' ml · ' + this.ioReason.trim());
    this.ioSubmitted = false;
    this.ioForm.reset({ intake: 0, output: 0, ioReason: '' });
  }

  addTask() {
    this.taskSubmitted = true;
    this.taskForm.markAllAsTouched();
    if (!this.allowed()) return;
    const assignee = this.nurses.find(e => e.id === this.taskAssignee);
    if (!this.taskName.trim() || !assignee) { this.error = 'Enter task and assigned nurse.'; return; }
    if (this.taskDue && !Number.isFinite(new Date(this.taskDue).getTime())) { this.error = 'Choose a valid due date and time.'; return; }
    this.tasks = [{ id: 'TASK-' + (this.tasks.length + 1), admissionId: this.admissionId, name: this.taskName.trim(), assignee: assignee.name, assigneeId: assignee.id, priority: this.taskPriority, due: this.taskDue, done: false }, ...this.tasks];
    this.dataStore.taskAdded(this.tasks[0]);
    this.taskSubmitted = false;
    this.taskForm.reset({ taskName: '', taskAssignee: '', taskPriority: 'Routine', taskDue: '' });
    activityCenter.push('Nursing', 'New care task assigned.');
  }

  completeTask(t: CareTask) {
    if (!this.allowed() || t.done || t.admissionId !== this.admissionId) return;
    t.done = true;
    this.dataStore.taskCompleted(t, this.nurse);
    this.append('Care task completed', t.name + ' · Assigned to ' + t.assignee);
  }

  recordMedicine() {
    this.medSubmitted = true;
    this.medForm.markAllAsTouched();
    if (!this.allowed()) return;
    const m = this.medicines.find(x => x.key === this.medicineKey);
    if (!m || !this.medNote.trim()) { this.error = 'Select a medicine and identify the dose/time in the note.'; return; }
    this.append('Medication · ' + this.medStatus, m.label + ' · Order ' + m.record + ' · ' + this.medNote.trim());
    this.medSubmitted = false;
    this.medForm.reset({ medicineKey: '', medStatus: 'Given', medNote: '' });
  }
}