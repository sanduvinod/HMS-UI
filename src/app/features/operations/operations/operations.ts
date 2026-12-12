import { Kpi, KpiGrid } from '../../../shared/ui/kpi-grid';
import { Dialog } from 'primeng/dialog';
import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Store } from '@ngrx/store';
import { FormBuilder, FormControl, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { DatePicker } from 'primeng/datepicker';
import { Select } from 'primeng/select';
import { FloatLabel } from 'primeng/floatlabel';
import { InputText } from 'primeng/inputtext';
import { Textarea } from 'primeng/textarea';
import { ProgressSpinner } from 'primeng/progressspinner';
import { ApiSession, ui } from '../../../core/services/api-session';
import { activityCenter } from '../../../core/services/activity-center';
import { Toast } from '../../../shared/toast/toast';
import { HospitalConfig } from '../../../core/services/hospital-config';
import { FinanceSources } from '../../../core/services/finance-sources';
import { exportToCsv } from '../../../shared/export-csv';
import { Column, DataTable, HmsCell } from '../../../shared/ui/data-table';
import { FilterBar } from '../../../shared/ui/filter-bar';
import { EmployeeStore } from '../../employees/employee-store';
import { PatientStore } from '../../patients/patient-store';
import { Earning, RegisterRecord, WorkTask, amount, dateValid, day, paid, recordPayment, shareTotal } from '../operations-model';
import { EquipmentCheckRow, OperationsStore } from '../operations-store';
import { RegisterBoard } from '../register-board/register-board';
import { RegisterActions } from '../register-store/register.actions';
import { RegModule, RegRow } from '../register-store/register.model';

const MODULES: Record<string, string> = {
  doctorpayments: 'Payments', tasks: 'Tasks',
  mrd: 'MRD', insurance: 'Insurance / TPA', theatre: 'Operation theatre', equipment: 'Equipment',
};

const SCHEMA_KEYS = [
  'patient', 'encounter', 'type', 'date', 'reference', 'owner', 'note',
  'insurer', 'tpa', 'policy', 'requested', 'approved', 'due',
  'procedure', 'doctor', 'room', 'start', 'end', 'anaesthetist',
  'name', 'serial', 'floor',
];

@Component({
  selector: 'app-operations',
  imports: [Dialog, Select, FloatLabel, InputText, Textarea, DatePicker, FormsModule, ReactiveFormsModule, Toast, ProgressSpinner, RegisterBoard, DataTable, HmsCell, FilterBar, KpiGrid],
  templateUrl: './operations.html',
  styleUrl: './operations.css',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class Operations {
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  readonly priorityOptions = ['Routine', 'High', 'Urgent'];
  readonly paymentModeOptions = ['Cash', 'UPI', 'Card', 'Bank transfer'];
  readonly taskStatusOptions = ['Assigned', 'In progress', 'Blocked', 'Completed', 'Cancelled'];
  readonly equipmentStatusOptions = [{ label: 'Present', value: true }, { label: 'Missing', value: false }];
  get activeDoctors() { return this.config.doctors.filter(d => d.active); }
  loading = false;
  saving = false;
  readonly earningColumns: Column[] = [
    { field: 'doctorName', header: 'Doctor / Source', sortable: true }, { field: 'total', header: 'Entitlement', sortable: true }, { field: 'paid', header: 'Paid' }, { field: 'balance', header: 'Balance' },
  ];
  readonly taskColumns: Column[] = [
    { field: 'title', header: 'Task', sortable: true }, { field: 'employeeName', header: 'Assignee / Floor', sortable: true }, { field: 'due', header: 'Due', sortable: true },
    { field: 'status', header: 'Status', sortable: true }, { field: 'history', header: 'History' }, { field: 'note', header: 'Action Note' },
  ];
  readonly todayDate = new Date();
  readonly config = inject(HospitalConfig);
  private readonly dataStore = inject(OperationsStore);
  private readonly employeeStore = inject(EmployeeStore);
  private readonly patientStore = inject(PatientStore);
  private readonly finance = inject(FinanceSources);
  private readonly ngrx = inject(Store);
  private readonly session = inject(ApiSession);

  readonly module = MODULES[inject(ActivatedRoute).snapshot.data['key']] ?? 'Doctor payments';
  get employees() { return this.employeeStore.employees; }
  get patients() { return this.patientStore.list(); }
  get sources() { return this.finance.bills(); }

  readonly taskForm = this.fb.nonNullable.group({
    title: ['', Validators.required],
    employeeId: ['', Validators.required],
    floor: [''],
    due: [day(), Validators.required],
    priority: ['Routine'],
    note: [''],
  });

  readonly paymentForm = this.fb.nonNullable.group({
    paymentAmount: [null as number | null, Validators.required],
    paymentDate: [day(), Validators.required],
    paymentMode: ['', Validators.required],
    paymentReference: [''],
  });

  readonly shareForm = this.fb.nonNullable.group({
    sourceId: ['', Validators.required],
    doctorId: ['', Validators.required],
  });

  readonly recordActionForm = this.fb.nonNullable.group({
    nextStatus: ['', Validators.required],
    actionNote: ['', Validators.required],
  });

  readonly equipmentCheckForm = this.fb.nonNullable.group({
    equipmentPresent: [true],
    equipmentNote: [''],
  });

  readonly dynamicRecordForm = this.fb.group(
    Object.fromEntries(SCHEMA_KEYS.map(k => [k, new FormControl('', { nonNullable: true })]))
  );

  private readonly taskBridge = (() => {
    const comp = this;
    return {
      get title(): string { return comp.taskForm.controls.title.value; },
      set title(v: string) { comp.taskForm.controls.title.setValue(v); },
      get employeeId(): string { return comp.taskForm.controls.employeeId.value; },
      set employeeId(v: string) { comp.taskForm.controls.employeeId.setValue(v); },
      get floor(): string { return comp.taskForm.controls.floor.value; },
      set floor(v: string) { comp.taskForm.controls.floor.setValue(v); },
      get due(): string { return comp.taskForm.controls.due.value; },
      set due(v: string) { comp.taskForm.controls.due.setValue(v); },
      get priority(): string { return comp.taskForm.controls.priority.value; },
      set priority(v: string) { comp.taskForm.controls.priority.setValue(v); },
      get note(): string { return comp.taskForm.controls.note.value; },
      set note(v: string) { comp.taskForm.controls.note.setValue(v); },
    };
  })();

  get task() { return this.taskBridge; }
  set task(v: { title: string; employeeId: string; floor: string; due: string; priority: string; note: string }) {
    this.taskForm.patchValue({
      title: v.title ?? '', employeeId: v.employeeId ?? '', floor: v.floor ?? '',
      due: v.due ?? day(), priority: v.priority ?? 'Routine', note: v.note ?? '',
    });
  }

  get sourceId(): string { return this.shareForm.controls.sourceId.value; }
  set sourceId(v: string) { this.shareForm.controls.sourceId.setValue(v); }
  get doctorId(): string { return this.shareForm.controls.doctorId.value; }
  set doctorId(v: string) { this.shareForm.controls.doctorId.setValue(v); }
  get actionNote(): string { return this.recordActionForm.controls.actionNote.value; }
  set actionNote(v: string) { this.recordActionForm.controls.actionNote.setValue(v); }
  get nextStatus(): string { return this.recordActionForm.controls.nextStatus.value; }
  set nextStatus(v: string) { this.recordActionForm.controls.nextStatus.setValue(v); }
  get paymentAmount(): number | null { return this.paymentForm.controls.paymentAmount.value; }
  set paymentAmount(v: number | null) { this.paymentForm.controls.paymentAmount.setValue(v); }
  get paymentDate(): string { return this.paymentForm.controls.paymentDate.value; }
  set paymentDate(v: string) { this.paymentForm.controls.paymentDate.setValue(v); }
  get paymentMode(): string { return this.paymentForm.controls.paymentMode.value; }
  set paymentMode(v: string) { this.paymentForm.controls.paymentMode.setValue(v); }
  get paymentReference(): string { return this.paymentForm.controls.paymentReference.value; }
  set paymentReference(v: string) { this.paymentForm.controls.paymentReference.setValue(v); }
  get equipmentPresent(): boolean { return this.equipmentCheckForm.controls.equipmentPresent.value; }
  set equipmentPresent(v: boolean) { this.equipmentCheckForm.controls.equipmentPresent.setValue(v); }
  get equipmentNote(): string { return this.equipmentCheckForm.controls.equipmentNote.value; }
  set equipmentNote(v: string) { this.equipmentCheckForm.controls.equipmentNote.setValue(v); }

  private _draft: Record<string, string> = {};
  get draft(): Record<string, string> { return this._draft; }
  set draft(v: Record<string, string>) {
    this._draft = v ?? {};
    const patch: Record<string, string> = {};
    for (const k of SCHEMA_KEYS) patch[k] = this._draft[k] ?? '';
    this.dynamicRecordForm.patchValue(patch, { emitEvent: false });
  }

  taskSubmitted = false;
  recordSubmitted = false;
  paymentSubmitted = false;

  search = '';
  statusFilter = '';
  earningSearch = '';
  error = '';
  notice = '';
  today = day();

  openForm: '' | 'share' | 'task' | 'record' = '';
  private chosenEmployee = '';
  taskNotes: Record<string, string> = {};
  selected: RegisterRecord | null = null;
  paymentTarget: Earning | null = null;
  paymentKind = '';

  constructor() {
    this.dataStore.changed.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (this.isRegister) this.ngrx.dispatch(RegisterActions.refreshRecords({ module: this.module as RegModule }));
    });
    this.dynamicRecordForm.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((val) => {
      for (const [k, v] of Object.entries(val)) {
        if (v !== undefined) this._draft[k] = String(v ?? '');
      }
    });
  }

  timeToDate(hhmm: string): Date | null {
    if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return null;
    const [h, m] = hhmm.split(':').map(Number);
    const d = new Date();
    d.setHours(h, m, 0, 0);
    return d;
  }

  pickDynamicTime(key: string, d: Date | null) {
    const val = d ? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : '';
    this._draft[key] = val;
    this.dynamicRecordForm.get(key)?.setValue(val, { emitEvent: false });
  }

  refreshList() {
    this.loading = true;
    setTimeout(() => { this.loading = false; }, 120);
  }

  get equipmentChecks(): EquipmentCheckRow[] { return this.dataStore.equipmentChecks; }
  set equipmentChecks(v: EquipmentCheckRow[]) { this.dataStore.equipmentChecks = v; }
  equipmentPhoto = '';
  private equipmentFile: File | null = null;

  async captureEquipment(e: Event) {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 5 * 1024 * 1024) {
      this.error = 'Choose an image under 5 MB.';
      return;
    }
    this.equipmentFile = file;
    this.equipmentPhoto = await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => reject(new Error('Cannot read image'));
      r.readAsDataURL(file);
    });
  }

  saveEquipmentCheck() {
    if (this.saving) return;
    this.saving = true;
    try {
      if (!this.selected || this.module !== 'Equipment') return;
      if (!this.equipmentPhoto) {
        this.error = 'Daily equipment verification requires a photo.';
        return;
      }
      const recordId = this.selected.id, date = day();
      this.equipmentChecks = this.equipmentChecks.filter(c => !(c.recordId === recordId && c.date === date));
      const check = { recordId, date, present: this.equipmentPresent, photo: this.equipmentPhoto, note: this.equipmentNote };
      this.equipmentChecks.unshift(check);
      this.selected.history.push(date + ' · Photo verification · ' + (this.equipmentPresent ? 'Present' : 'Missing') + ' · ' + this.equipmentNote);
      this.dataStore.equipmentChecked(this.selected, check, this.equipmentFile);
      this.announce('Equipment daily photo check saved for ' + recordId + '.');
      this.equipmentPhoto = '';
      this.equipmentNote = '';
      this.equipmentFile = null;
    } finally {
      this.saving = false;
    }
  }

  get tasks(): WorkTask[] { return this.dataStore.tasks; }
  set tasks(v: WorkTask[]) { this.dataStore.tasks = v; }
  get records(): RegisterRecord[] { return this.dataStore.records; }
  set records(v: RegisterRecord[]) { this.dataStore.records = v; }
  get earnings(): Earning[] { return this.dataStore.earnings; }
  set earnings(v: Earning[]) { this.dataStore.earnings = v; }

  exportCsv() {
    if (this.module === 'Tasks') {
      exportToCsv('tasks.csv', this.visibleTasks.map((t, idx) => ({
        '#': idx + 1,
        'Task': t.title,
        'Employee': t.employeeName,
        'Floor': t.floor,
        'Due Date': t.due,
        'Priority': t.priority,
        'Status': t.status,
      })));
    } else if (this.module === 'Doctor payments') {
      exportToCsv('doctor_payouts.csv', this.filteredEarnings.map((e, idx) => ({
        '#': idx + 1,
        'Doctor': e.doctorName,
        'Source': e.source,
        'Entitlement (₹)': (e.total / 100).toFixed(2),
        'Paid (₹)': (paid(e) / 100).toFixed(2),
        'Balance (₹)': ((e.total - paid(e)) / 100).toFixed(2),
      })));
    } else {
      exportToCsv(`${this.module.toLowerCase().replace(/[^a-z0-9]/g, '_')}_register.csv`, this.visibleRecords.map((r, idx) => ({
        '#': idx + 1,
        'ID': r.id,
        'Status': r.status,
        ...r.fields,
      })));
    }
  }

  get previewEmployee() { return this.dataStore.lockedEmployee() ?? this.chosenEmployee; }
  set previewEmployee(v: string) { this.chosenEmployee = v; }
  get live() { return this.dataStore.serverManaged; }
  get activeEmployees() { return this.employees.filter(e => e.active); }
  get previewPerson() { return this.activeEmployees.find(e => e.id === this.previewEmployee); }
  get employeeRows() { return this.employees.filter(e => !this.previewEmployee || e.id === this.previewEmployee); }
  get filteredEarnings() {
    const q = this.earningSearch.trim().toLowerCase();
    return this.earnings.filter(e => !q || [e.id, e.doctorName, e.source, e.breakdown].join(' ').toLowerCase().includes(q));
  }
  get taskKpis(): Kpi[] {
    const mine = this.tasks.filter(t => !this.previewEmployee || t.employeeId === this.previewEmployee);
    const icons = ['pi-inbox', 'pi-spinner', 'pi-check-circle', 'pi-verified', 'pi-times-circle'];
    return [
      { label: 'Tasks', value: mine.length, caption: this.previewEmployee ? 'Assigned to this employee' : 'All employees', icon: 'pi-list-check' },
      ...this.taskStatusOptions.map((status, i) => ({ label: status, value: mine.filter(t => t.status === status).length, icon: icons[i % icons.length] })),
    ];
  }

  get visibleTasks() {
    return this.tasks.filter(t => (!this.previewEmployee || t.employeeId === this.previewEmployee) && (!this.statusFilter || t.status === this.statusFilter) && [t.title, t.employeeName, t.floor].join(' ').toLowerCase().includes(this.search.toLowerCase()));
  }
  get visibleRecords() {
    return this.records.filter(r => r.module === this.module && (!this.statusFilter || r.status === this.statusFilter) && [r.id, ...Object.values(r.fields)].join(' ').toLowerCase().includes(this.search.toLowerCase()));
  }
  get moduleRecords() { return this.records.filter(r => r.module === this.module); }
  get selectedSource() { return this.sources.find(s => s.id === this.sourceId); }
  get selectedDoctor() { return this.config.doctors.find(d => d.id === this.doctorId); }
  get rates() {
    const d = this.selectedDoctor;
    return { op: d?.opShare || 0, ip: d?.ipShare || 0, diagnostic: d?.diagnosticShare || 0, pharmacy: d?.pharmacyShare || 0 };
  }
  get estimatedShare() { return this.selectedSource ? shareTotal(this.selectedSource.lines, this.rates) : 0; }
  money(p: number) { return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(p / 100); }
  paid = paid;
  balanceStatus(b: { total: number; payments: any[]; due?: string }) {
    return paid(b) >= b.total ? 'Paid' : b.due && b.due < this.today ? 'Overdue' : paid(b) ? 'Part paid' : 'Unpaid';
  }
  announce(text: string) {
    this.notice = text;
    activityCenter.push(this.module, text);
  }
  run(fn: () => void) {
    if (this.saving) return;
    this.saving = true;
    this.error = '';
    this.notice = '';
    try {
      fn();
    } catch (e) {
      this.error = (e as Error).message;
      if (this.error) ui.toast(this.error, 'error');
    } finally {
      this.saving = false;
    }
  }

  startPayment(row: Earning, kind: string) {
    this.paymentSubmitted = false;
    this.paymentTarget = row;
    this.paymentKind = kind;
    this.paymentForm.reset({
      paymentAmount: (row.total - paid(row)) / 100,
      paymentDate: day(),
      paymentMode: '',
      paymentReference: '',
    });
    this.error = '';
  }

  pay() {
    this.paymentSubmitted = true;
    this.paymentForm.markAllAsTouched();
    this.run(() => {
      const r = this.paymentTarget;
      if (!r) throw Error('Select an outstanding account.');
      if (this.paymentDate < ('date' in r ? r.date : '')) {
        throw Error('Payment cannot precede the account date.');
      }
      recordPayment(r, this.paymentAmount ?? NaN, this.paymentDate, this.paymentMode, this.paymentReference);
      this.dataStore.paymentAdded(r, this.paymentKind);
      this.announce(r.id + ' · Payment recorded.');
      this.paymentTarget = null;
      this.paymentSubmitted = false;
    });
  }

  saveTask() {
    this.taskSubmitted = true;
    this.taskForm.markAllAsTouched();
    this.run(() => {
      const d = this.taskForm.getRawValue(), e = this.activeEmployees.find(e => e.id === d.employeeId);
      if (this.previewEmployee) throw Error('Switch to administrator preview to assign tasks.');
      if (!e || !d.title.trim() || !dateValid(d.due)) {
        throw Error('Enter task, active employee and valid due date.');
      }
      this.tasks.unshift({ ...d, id: 'WORK-' + (this.tasks.length + 1), employeeName: e.name, floor: d.floor.trim() || 'Unassigned', status: 'Assigned', created: day(), history: ['Assigned on ' + day()] });
      this.dataStore.taskAdded(this.tasks[0]);
      this.taskSubmitted = false;
      this.openForm = '';
      this.taskForm.reset({ title: '', employeeId: '', floor: '', due: day(), priority: 'Routine', note: '' });
      this.announce('Employee task assigned.');
    });
  }

  moveTask(t: WorkTask, status: string) {
    this.run(() => {
      if (this.previewEmployee && !this.previewPerson) throw Error('Choose an active employee preview.');
      if (this.previewEmployee && t.employeeId !== this.previewEmployee) throw Error('This task belongs to another employee.');
      const allowed: Record<string, string[]> = { Assigned: ['In progress', 'Cancelled'], 'In progress': ['Completed', 'Blocked', 'Cancelled'], Blocked: ['In progress', 'Cancelled'] };
      if (!allowed[t.status]?.includes(status)) throw Error('Task transition not allowed.');
      const note = (this.taskNotes[t.id] || '').trim();
      if (['Blocked', 'Cancelled'].includes(status) && !note) throw Error('Enter a reason.');
      t.status = status;
      t.history.push(day() + ' · ' + status + ' · ' + note);
      this.dataStore.taskMoved(t, status, note);
      this.taskNotes[t.id] = '';
      this.announce(t.id + ' · ' + status);
    });
  }

  prepareShare() {
    this.shareForm.markAllAsTouched();
    this.run(() => {
      const s = this.selectedSource, d = this.selectedDoctor;
      if (!s || !d || !d.active) throw Error('Select a bill and active doctor.');
      if (this.earnings.some(e => e.source === s.id)) throw Error('This bill already has a doctor-share entry.');
      const total = shareTotal(s.lines, this.rates);
      if (total <= 0) throw Error('Configure a positive share for this bill category before saving.');
      this.earnings.unshift({ id: 'DP-' + (this.earnings.length + 1), source: s.id, doctorId: d.id, doctorName: d.name, date: day(), total, breakdown: `OP ${this.rates.op}% · IP ${this.rates.ip}% · Diagnostics ${this.rates.diagnostic}% · Pharmacy ${this.rates.pharmacy}%`, payments: [] });
      this.dataStore.earningAdded(this.earnings[0]);
      this.openForm = '';
      this.announce('Doctor entitlement saved with share snapshot.');
    });
  }

  get schemas(): Record<string, { label: string; key: string; type: string; required?: boolean }[]> {
    return {
      'MRD': [{ label: 'Patient', key: 'patient', type: 'patient', required: true }, { label: 'Encounter / admission ID', key: 'encounter', type: 'text', required: true }, { label: 'Document type', key: 'type', type: 'text', required: true }, { label: 'Document date', key: 'date', type: 'date', required: true }, { label: 'Storage / file reference', key: 'reference', type: 'text', required: true }, { label: 'Responsible employee', key: 'owner', type: 'employee', required: true }, { label: 'Checklist / missing documents', key: 'note', type: 'textarea' }],
      'Insurance / TPA': [{ label: 'Patient', key: 'patient', type: 'patient', required: true }, { label: 'Admission ID', key: 'encounter', type: 'text', required: true }, { label: 'Insurer', key: 'insurer', type: 'text', required: true }, { label: 'TPA', key: 'tpa', type: 'text' }, { label: 'Policy / member ID', key: 'policy', type: 'text', required: true }, { label: 'Claim / preauthorization reference', key: 'reference', type: 'text', required: true }, { label: 'Requested amount (₹)', key: 'requested', type: 'number', required: true }, { label: 'Approved amount (₹)', key: 'approved', type: 'number' }, { label: 'Follow-up date', key: 'due', type: 'date', required: true }, { label: 'Documents / query notes', key: 'note', type: 'textarea' }],
      'Operation theatre': [{ label: 'Patient', key: 'patient', type: 'patient', required: true }, { label: 'Procedure', key: 'procedure', type: 'text', required: true }, { label: 'Surgeon', key: 'doctor', type: 'doctor', required: true }, { label: 'Theatre / room', key: 'room', type: 'text', required: true }, { label: 'Date', key: 'date', type: 'date', required: true }, { label: 'Start', key: 'start', type: 'time', required: true }, { label: 'End', key: 'end', type: 'time', required: true }, { label: 'Anaesthetist', key: 'anaesthetist', type: 'text', required: true }, { label: 'Consent reference', key: 'reference', type: 'text', required: true }, { label: 'Pre-op checklist / equipment needs', key: 'note', type: 'textarea', required: true }],
      'Equipment': [{ label: 'Asset tag', key: 'reference', type: 'text', required: true }, { label: 'Equipment name', key: 'name', type: 'text', required: true }, { label: 'Serial number', key: 'serial', type: 'text' }, { label: 'Floor / department', key: 'floor', type: 'text', required: true }, { label: 'Vendor / service provider', key: 'vendor', type: 'text', required: true }, { label: 'Responsible employee', key: 'owner', type: 'employee', required: true }, { label: 'Purchase date', key: 'date', type: 'date', required: true }, { label: 'Next service / calibration', key: 'due', type: 'date', required: true }, { label: 'Warranty / AMC / service notes', key: 'note', type: 'textarea' }],
    };
  }
  get canManageRecords() { return this.session.can(({ 'MRD': 'mrd.manage', 'Insurance / TPA': 'insurance.manage', 'Operation theatre': 'theatre.manage', 'Equipment': 'equipment.manage' } as Record<string, string>)[this.module] ?? 'x'); }
  get isRegister() { return ['MRD', 'Insurance / TPA', 'Operation theatre', 'Equipment'].includes(this.module); }
  get registerModule(): RegModule { return this.module as RegModule; }

  openRegisterRow(row: RegRow) {
    const r = this.dataStore.recordFromRow(row);
    if (!r) return;
    this.actionNote = '';
    this.nextStatus = '';
    this.selected = r;
  }

  get schema() { return this.schemas[this.module] || []; }
  get statuses() {
    return this.module === 'MRD' ? ['Pending', 'Complete', 'Released'] : this.module === 'Insurance / TPA' ? ['Draft', 'Submitted', 'Query', 'Approved', 'Rejected', 'Settled'] : this.module === 'Operation theatre' ? ['Scheduled', 'In progress', 'Completed', 'Cancelled'] : ['Available', 'In use', 'Maintenance', 'Out of service'];
  }

  saveRecord() {
    this.recordSubmitted = true;
    this.dynamicRecordForm.markAllAsTouched();
    this.run(() => {
      const d: Record<string, string> = Object.fromEntries(Object.entries(this._draft).map(([k, v]) => [k, String(v ?? '').trim()]));
      for (const f of this.schema) {
        if (f.required && !d[f.key]?.trim()) throw Error('Complete ' + f.label + '.');
        if (f.type === 'patient' && !this.patients.some(p => p.id === d[f.key])) throw Error('Choose a registered patient.');
        if (f.type === 'employee' && !this.activeEmployees.some(e => e.id === d[f.key])) throw Error('Choose an active employee.');
        if (f.type === 'doctor' && !this.config.doctors.some(x => x.id === d[f.key] && x.active)) throw Error('Choose an active doctor.');
        if (d[f.key] && f.type === 'date' && !dateValid(d[f.key])) throw Error('Enter a valid ' + f.label + '.');
        if (d[f.key] && f.type === 'number') amount(Number(d[f.key]));
      }
      if (this.module === 'Insurance / TPA' && Number(d.approved || 0) > Number(d.requested)) {
        throw Error('Approved amount cannot exceed requested amount.');
      }
      if (this.module === 'Operation theatre') {
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(d.start) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(d.end) || d.end <= d.start) {
          throw Error('Choose a valid start and end time.');
        }
        if (this.records.some(r => r.module === this.module && r.status !== 'Cancelled' && r.fields.date === d.date && (r.fields.room.toLowerCase() === d.room.toLowerCase() || r.fields.doctor === d.doctor || r.fields.patient === d.patient) && r.fields.start < d.end && d.start < r.fields.end)) {
          throw Error('Theatre, surgeon or patient already booked during this time.');
        }
      }
      if (this.module === 'Equipment' && this.records.some(r => r.module === this.module && r.fields.reference.toLowerCase() === d.reference.toLowerCase())) {
        throw Error('Asset tag already exists.');
      }
      const r = { id: 'REG-' + (this.records.length + 1), module: this.module, created: day(), fields: d, status: this.statuses[0], history: [day() + ' · Created'] };
      this.records.unshift(r);
      this.dataStore.recordAdded(r);
      this.recordSubmitted = false;
      this.openForm = '';
      this.draft = {};
      this.selected = r;
      this.announce(this.module + ' record created.');
    });
  }

  changeRecord(r: RegisterRecord, status: string) {
    this.recordActionForm.markAllAsTouched();
    this.run(() => {
      if (!this.actionNote.trim() || !this.statuses.includes(status) || r.module !== this.module) {
        throw Error('Select a status and enter a review / action note.');
      }
      const rules: Record<string, string[]> = { Pending: ['Complete'], Complete: ['Released'], Draft: ['Submitted'], Submitted: ['Query', 'Approved', 'Rejected'], Query: ['Submitted', 'Approved', 'Rejected'], Approved: ['Settled'], Scheduled: ['In progress', 'Cancelled'], 'In progress': ['Completed', 'Cancelled'], Available: ['In use', 'Maintenance', 'Out of service'], 'In use': ['Available', 'Maintenance', 'Out of service'], Maintenance: ['Available', 'Out of service'], 'Out of service': ['Maintenance'] };
      if (!rules[r.status]?.includes(status)) throw Error('This status transition is not allowed.');
      if (this.module === 'Insurance / TPA' && status === 'Approved' && (!Number(r.fields['approved']) || Number(r.fields['approved']) > Number(r.fields['requested']))) {
        throw Error('Enter a positive approved amount not exceeding the requested amount.');
      }
      const note = this.actionNote.trim();
      r.status = status;
      r.history.push(day() + ' · ' + status + ' · ' + note);
      this.dataStore.recordChanged(r, status, note);
      this.recordActionForm.reset({ nextStatus: '', actionNote: '' });
      this.announce(r.id + ' · ' + status);
    });
  }
}