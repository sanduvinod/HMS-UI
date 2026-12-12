import { ChangeDetectionStrategy, Component, DestroyRef, HostListener, OnDestroy, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { FloatLabel } from 'primeng/floatlabel';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import { DatePicker } from 'primeng/datepicker';
import { ProgressSpinner } from 'primeng/progressspinner';
import { Skeleton } from 'primeng/skeleton';
import { ApiSession, errorMessage } from '../../../core/services/api-session';
import { HospitalConfig } from '../../../core/services/hospital-config';
import { LeaveCheck } from '../../../core/guards/unsaved-changes-guard';
import { confirmAsk } from '../../../shared/confirm';
import { StoredFile, isStoredKey, uploadFiles } from '../../../shared/stored-file';
import { FileUploadField } from '../../../shared/file-upload-field';
import { dateText } from '../../patients/patient-fields';
import { EmployeeFormValue, EmployeeRow } from '../models/employee.model';
import { EmployeesHttpService, ServerRole } from '../services/employees-http.service';
import { EMPLOYEE_LABELS } from '../employee-view/employee-view';
import { EmployeeActions } from '../store/employee.actions';
import {
  selectCurrentEmployee, selectCurrentEmployeeError, selectEmployeeHistory, selectEmployeeHistoryError, selectEmployeeHistoryLoading,
  selectEmployeeSaveError, selectEmployeeSaveSuccess, selectEmployeeSaving,
} from '../store/employee.selectors';

const AADHAAR = /^\d{12}$/;
const PAN = /^[A-Za-z]{5}\d{4}[A-Za-z]$/;
const IFSC = /^[A-Za-z]{4}0[A-Za-z0-9]{6}$/;
const BANK_ACCOUNT = /^\d{9,18}$/;
const PHONE = /^[6-9][0-9]{9}$/;

@Component({
  selector: 'app-employee-form',
  standalone: true,
  imports: [ReactiveFormsModule, FloatLabel, InputText, Select, DatePicker, ProgressSpinner, Skeleton, StoredFile, FileUploadField],
  templateUrl: './employee-form.html',
  styleUrls: ['../../appointments/appointment-create/appointment-create.css', '../../patients/patient-view/patient-view.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmployeeForm implements LeaveCheck, OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ApiSession);
  private readonly http = inject(EmployeesHttpService);
  private readonly destroyRef = inject(DestroyRef);
  readonly config = inject(HospitalConfig);

  readonly L = EMPLOYEE_LABELS;
  readonly dateText = dateText;
  readonly todayDate = new Date();
  readonly editingId = this.route.snapshot.paramMap.get('id') ?? '';

  readonly saving = this.store.selectSignal(selectEmployeeSaving);
  readonly saveSuccess = this.store.selectSignal(selectEmployeeSaveSuccess);
  readonly saveError = this.store.selectSignal(selectEmployeeSaveError);
  readonly current = this.store.selectSignal(selectCurrentEmployee);
  readonly loadError = this.store.selectSignal(selectCurrentEmployeeError);
  readonly history = this.store.selectSignal(selectEmployeeHistory);
  readonly historyLoading = this.store.selectSignal(selectEmployeeHistoryLoading);
  readonly historyError = this.store.selectSignal(selectEmployeeHistoryError);
  readonly editCount = computed(() => (this.history()?.entries ?? []).filter(e => e.action !== 'Added').length);
  readonly skeletonRows = [1, 2, 3];

  readonly employeeForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    phone: ['', [Validators.required, Validators.pattern(PHONE)]],
    email: ['', Validators.email],
    department: ['', Validators.required],
    role: ['', Validators.required],
    joined: ['', Validators.required],
    aadhaar: ['', [Validators.required, Validators.pattern(AADHAAR)]],
    pan: ['', [Validators.required, Validators.pattern(PAN)]],
    bankName: ['', [Validators.required, Validators.minLength(2)]],
    bankAccount: ['', [Validators.required, Validators.pattern(BANK_ACCOUNT)]],
    bankIfsc: ['', [Validators.required, Validators.pattern(IFSC)]],
  });

  readonly licences = signal<string[]>([]);
  readonly bankDoc = signal('');
  readonly bankUploading = signal(false);
  readonly uploading = signal(false);
  readonly uploadError = signal('');
  readonly serverRoles = signal<ServerRole[]>([]);
  readonly rolesLoaded = signal(false);
  readonly rolesError = signal('');
  private readonly formTick = signal(0);

  submitted = false;
  private saved = false;
  private loadedEdit = false;
  private licencesTouched = false;
  private bankDocTouched = false;

  readonly departments = computed(() => this.config.departments.filter(d => this.config.isDepartmentActive(d)));
  readonly departmentOptions = computed(() => this.departments().map(d => ({ label: d, value: d })));
  readonly roleOptions = computed(() => {
    this.formTick();
    const names = this.serverRoles().map(r => r.name);
    const dept = this.employeeForm.controls.department.value;
    let list = names;
    if (dept) {
      const linked = names.filter(n => this.config.roleAssignments[n]?.department === dept);
      if (linked.length) list = linked;
    }
    const role = this.employeeForm.controls.role.value;
    if (this.editingId && role && !list.includes(role)) list = [role, ...list];
    return list.map(r => ({ label: r, value: r }));
  });
  readonly linkedModules = computed(() => {
    this.formTick();
    if (!this.rolesLoaded()) return 'Loading roles…';
    if (!this.serverRoles().length) return 'No roles yet — create one in Settings → Roles & Access';
    const role = this.employeeForm.controls.role.value;
    if (!role) return 'Select a job role';
    const r = this.serverRoles().find(x => x.name === role);
    if (!r) return 'This job role has no access set up (create it in Settings → Roles & Access)';
    return r.menus.length ? r.menus.join(', ') : 'No screens ticked for this role yet (Settings → Roles & Access)';
  });

  constructor() {
    effect(() => {
      if (this.saveSuccess()) {
        this.saved = true;
        this.store.dispatch(EmployeeActions.resetSaveStatus());
        void this.router.navigate(['/employees']);
      }
    });

    effect(() => {
      const d = this.current();
      if (this.editingId && d && !this.loadedEdit) {
        this.loadedEdit = true;
        untracked(() => this.fillFrom(d));
      }
    });

    effect(() => {
      if (this.editingId && this.loadError()) void this.router.navigate(['/employees']);
    });
  }

  ngOnInit(): void {
    this.store.dispatch(EmployeeActions.resetSaveStatus());
    if (this.editingId) {
      this.store.dispatch(EmployeeActions.loadEmployee({ apiId: this.editingId }));
      this.store.dispatch(EmployeeActions.loadHistory({ apiId: this.editingId }));
    }
    this.http.getRoles().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: roles => { this.serverRoles.set(roles); this.rolesLoaded.set(true); },
      error: e => { this.rolesLoaded.set(true); this.rolesError.set('Job roles could not be loaded: ' + errorMessage(e)); },
    });
  }

  ngOnDestroy(): void {
    this.store.dispatch(EmployeeActions.clearCurrent());
  }

  private fillFrom(d: EmployeeRow): void {
    this.employeeForm.reset({
      name: d.name, phone: d.phone, email: d.email, department: d.department, role: d.role, joined: d.joined.slice(0, 10),
      aadhaar: d.aadhaar, pan: d.pan, bankName: d.bankName, bankAccount: d.bankAccount, bankIfsc: d.bankIfsc,
    });
    this.licences.set([...d.licences]);
    this.bankDoc.set(d.bankDoc);
    this.employeeForm.markAsPristine();
    this.formTick.update(n => n + 1);
  }

  onDepartmentChange(): void {
    const role = this.employeeForm.controls.role.value;
    const linked = this.config.roleAssignments[role]?.department;
    if (role && linked && linked !== this.employeeForm.controls.department.value) this.employeeForm.controls.role.setValue('');
    this.formTick.update(n => n + 1);
  }

  onRoleChange(): void {
    const role = this.employeeForm.controls.role.value;
    const dept = this.config.roleAssignments[role]?.department;
    if (dept && !this.employeeForm.controls.department.value && this.departments().includes(dept)) this.employeeForm.controls.department.setValue(dept);
    this.formTick.update(n => n + 1);
  }

  private get joinedInvalid(): boolean {
    const j = this.employeeForm.controls.joined.value;
    return !/^\d{4}-\d{2}-\d{2}$/.test(j) || !Number.isFinite(Date.parse(j));
  }

  err(name: keyof typeof this.employeeForm.controls): string {
    const c = this.employeeForm.controls[name];
    if (!(this.submitted || c.dirty)) return '';
    const L = this.L;
    if (name === 'joined') return this.joinedInvalid ? `${L.joined} is required.` : '';
    if (c.valid) return '';
    switch (name) {
      case 'name': return `${L.name} is required (2–120 characters).`;
      case 'phone': return `${L.phone} is required: 10 digits starting with 6–9.`;
      case 'email': return `${L.email} must be a valid email address, or left blank.`;
      case 'department': return `${L.department} is required.`;
      case 'role': return `${L.role} is required.`;
      case 'aadhaar': return `${L.aadhaar} is required: 12 digits.`;
      case 'pan': return `${L.pan} is required: format ABCDE1234F.`;
      case 'bankName': return `${L.bankName} is required.`;
      case 'bankAccount': return `${L.bankAccount} is required: 9–18 digits.`;
      case 'bankIfsc': return `${L.ifsc} is required: 4 letters, then 0, then 6 letters/digits (e.g. SBIN0001234).`;
      default: return '';
    }
  }

  get licencesInvalid(): boolean { return !this.licences().length; }
  get hasErrors(): boolean { return this.employeeForm.invalid || this.joinedInvalid || this.licencesInvalid; }
  get dirty(): boolean { return !this.saved && (this.employeeForm.dirty || this.licencesTouched || this.bankDocTouched); }

  async onFiles(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = [...(input.files || [])];
    if (!files.length) return;
    if (files.some(f => f.size > 5 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(f.type))) {
      this.uploadError.set('Use JPG, PNG, WebP or PDF files below 5 MB.');
      input.value = '';
      return;
    }
    this.uploading.set(true);
    this.uploadError.set('');
    try {
      const keys = await uploadFiles(this.api, files, 'certificates/employees');
      this.licences.update(l => [...l, ...keys]);
      this.licencesTouched = true;
    } catch (e) {
      this.uploadError.set(errorMessage(e));
    }
    this.uploading.set(false);
    input.value = '';
  }

  setBankDoc(keys: string[]): void {
    this.bankDoc.set(keys[0] ?? '');
    this.bankDocTouched = true;
  }

  removeLicence(key: string): void {
    this.licences.update(l => l.filter(k => k !== key));
    this.licencesTouched = true;
  }

  initials(name: string): string {
    return name.split(' ').filter(Boolean).slice(0, 2).map(s => s[0]).join('').toUpperCase();
  }

  when(utc: string): string {
    const d = new Date(utc.endsWith('Z') ? utc : utc + 'Z');
    return isNaN(d.getTime()) ? '—' : d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  cancel(): void { void this.router.navigate(['/employees']); }

  async canLeave(): Promise<boolean> {
    return !this.dirty || confirmAsk('Discard the open employee form?');
  }

  @HostListener('window:beforeunload', ['$event']) unload(e: BeforeUnloadEvent) {
    if (this.dirty) e.preventDefault();
  }

  save(): void {
    this.submitted = true;
    this.employeeForm.markAllAsTouched();
    if (this.hasErrors) { this.goToFirstError(); return; }
    if (this.licences().some(k => !isStoredKey(k))) {
      this.uploadError.set('Some documents were added before uploads were enabled. Remove them and upload the files again.');
      this.goToFirstError();
      return;
    }
    const v = this.employeeForm.getRawValue();
    const value: EmployeeFormValue = { ...v, name: v.name.trim(), email: v.email.trim().toLowerCase(), licences: [...this.licences()], bankDoc: this.bankDoc() };
    const previous = this.current();
    const role = this.serverRoles().find(r => r.name === value.role) ?? null;
    const roleChanged = !previous || previous.role !== value.role;
    if (!role && roleChanged) {
      this.rolesError.set('Choose a job role that exists in Settings → Roles & Access (it decides what this employee can see).');
      this.goToFirstError();
      return;
    }
    this.rolesError.set('');
    if (this.editingId && previous) this.store.dispatch(EmployeeActions.updateEmployee({ apiId: this.editingId, value, previous, role }));
    else this.store.dispatch(EmployeeActions.addEmployee({ value, role: role! }));
  }

  private goToFirstError(): void {
    setTimeout(() => {
      const error = document.querySelector('form .field-error');
      const box = error?.closest('[class*="col-"]');
      const field = box?.querySelector<HTMLElement>('input:not([disabled]), .p-select-label, textarea, [tabindex="0"]');
      if (!field) return;
      field.scrollIntoView({ block: 'center', behavior: 'smooth' });
      field.focus({ preventScroll: true });
    }, 60);
  }
}
