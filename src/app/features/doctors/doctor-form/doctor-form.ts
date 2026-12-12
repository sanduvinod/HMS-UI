import { ChangeDetectionStrategy, Component, DestroyRef, HostListener, OnDestroy, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormBuilder, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { FloatLabel } from 'primeng/floatlabel';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import { ProgressSpinner } from 'primeng/progressspinner';
import { Skeleton } from 'primeng/skeleton';
import { ApiSession, errorMessage } from '../../../core/services/api-session';
import { LeaveCheck } from '../../../core/guards/unsaved-changes-guard';
import { confirmAsk } from '../../../shared/confirm';
import { StoredFile, isStoredKey, uploadFiles } from '../../../shared/stored-file';
import { FileUploadField } from '../../../shared/file-upload-field';
import { amountWithinFee, linkFeeShareRow, splitFromAmount, splitFromPercent } from '../../../shared/fee-share';
import { dateText } from '../../patients/patient-fields';
import { DoctorFormValue, DoctorRow, DoctorShares } from '../models/doctor.model';
import { DOCTOR_LABELS } from '../doctor-view/doctor-view';
import { DoctorActions } from '../store/doctor.actions';
import {
  selectCurrentDoctor, selectCurrentDoctorError, selectDoctorHistory, selectDoctorHistoryError, selectDoctorHistoryLoading,
  selectDoctorSaveError, selectDoctorSaveSuccess, selectDoctorSaving,
} from '../store/doctor.selectors';

const AADHAAR = /^\d{12}$/;
const PAN = /^[A-Za-z]{5}\d{4}[A-Za-z]$/;
const IFSC = /^[A-Za-z]{4}0[A-Za-z0-9]{6}$/;
const REG_NO = /^[A-Za-z0-9][A-Za-z0-9/ .-]{2,49}$/;
const BANK_ACCOUNT = /^\d{9,18}$/;
const PERCENT = [Validators.min(0), Validators.max(100)];

@Component({
  selector: 'app-doctor-form',
  standalone: true,
  imports: [ReactiveFormsModule, FloatLabel, InputText, Select, ProgressSpinner, Skeleton, StoredFile, FileUploadField],
  templateUrl: './doctor-form.html',
  styleUrls: ['../../appointments/appointment-create/appointment-create.css', '../../patients/patient-view/patient-view.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DoctorForm implements LeaveCheck, OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ApiSession);

  readonly L = DOCTOR_LABELS;
  readonly dateText = dateText;
  readonly editingId = this.route.snapshot.paramMap.get('id') ?? '';

  readonly saving = this.store.selectSignal(selectDoctorSaving);
  readonly saveSuccess = this.store.selectSignal(selectDoctorSaveSuccess);
  readonly saveError = this.store.selectSignal(selectDoctorSaveError);
  readonly current = this.store.selectSignal(selectCurrentDoctor);
  readonly loadError = this.store.selectSignal(selectCurrentDoctorError);
  readonly history = this.store.selectSignal(selectDoctorHistory);
  readonly historyLoading = this.store.selectSignal(selectDoctorHistoryLoading);
  readonly historyError = this.store.selectSignal(selectDoctorHistoryError);
  readonly editCount = computed(() => (this.history()?.entries ?? []).filter(e => e.action !== 'Added').length);
  readonly skeletonRows = [1, 2, 3];

  readonly statusOptions = [{ label: 'Active', value: true }, { label: 'Inactive', value: false }];

  readonly doctorForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    specialty: ['', Validators.required],
    qualification: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(150), Validators.pattern(/\S/)]],
    regNo: ['', [Validators.required, Validators.pattern(REG_NO)]],
    active: [true],
    opFee: [0, [Validators.required, Validators.min(0)]],
    ipFee: [0, [Validators.required, Validators.min(0)]],
    // Optional share configuration (blank = not configured). Calculated rows are linked in the constructor.
    opShare: new FormControl<number | null>(null, PERCENT),
    opAmount: new FormControl<number | null>(null, [Validators.min(0)]),
    opHospShare: new FormControl<number | null>(null, PERCENT),
    opHospAmount: new FormControl<number | null>(null, [Validators.min(0)]),
    ipShare: new FormControl<number | null>(null, PERCENT),
    ipAmount: new FormControl<number | null>(null, [Validators.min(0)]),
    ipHospShare: new FormControl<number | null>(null, PERCENT),
    ipHospAmount: new FormControl<number | null>(null, [Validators.min(0)]),
    opServices: new FormControl<number | null>(null, PERCENT),
    ipServices: new FormControl<number | null>(null, PERCENT),
    opRadiology: new FormControl<number | null>(null, PERCENT),
    ipRadiology: new FormControl<number | null>(null, PERCENT),
    opLaboratory: new FormControl<number | null>(null, PERCENT),
    ipLaboratory: new FormControl<number | null>(null, PERCENT),
    opPharmacy: new FormControl<number | null>(null, PERCENT),
    ipPharmacy: new FormControl<number | null>(null, PERCENT),
    aadhaar: ['', [Validators.required, Validators.pattern(AADHAAR)]],
    pan: ['', [Validators.required, Validators.pattern(PAN)]],
    bankName: ['', [Validators.required, Validators.minLength(2)]],
    bankAccount: ['', [Validators.required, Validators.pattern(BANK_ACCOUNT)]],
    bankIfsc: ['', [Validators.required, Validators.pattern(IFSC)]],
  });

  /** The OP and IP rows use the same calculation and are otherwise independent. */
  readonly feeRows = [
    { key: 'op', title: 'OP Consultation', fee: 'opFee', share: 'opShare', amount: 'opAmount', hospShare: 'opHospShare', hospAmount: 'opHospAmount' },
    { key: 'ip', title: 'IP Consultation', fee: 'ipFee', share: 'ipShare', amount: 'ipAmount', hospShare: 'ipHospShare', hospAmount: 'ipHospAmount' },
  ] as const;
  readonly serviceRows = [
    { label: 'Consultation', op: 'opShare', ip: 'ipShare', fixed: true },
    { label: 'Services', op: 'opServices', ip: 'ipServices', fixed: false },
    { label: 'Radiology', op: 'opRadiology', ip: 'ipRadiology', fixed: false },
    { label: 'Laboratory', op: 'opLaboratory', ip: 'ipLaboratory', fixed: false },
    { label: 'Pharmacy', op: 'opPharmacy', ip: 'ipPharmacy', fixed: false },
  ] as const;

  readonly licences = signal<string[]>([]);
  readonly certificates = signal<string[]>([]);
  readonly bankDocs = signal<string[]>([]);
  readonly extraUploading = signal(false);
  readonly uploading = signal(false);
  readonly uploadError = signal('');

  submitted = false;
  private saved = false;
  private loadedEdit = false;
  private licencesTouched = false;
  private extrasTouched = false;

  constructor() {
    const c = this.doctorForm.controls;
    const feeOf = (k: 'opFee' | 'ipFee') => c[k] as unknown as FormControl<number | null>;
    for (const r of this.feeRows) {
      const sub = linkFeeShareRow({
        fee: feeOf(r.fee), doctorPercent: c[r.share], doctorAmount: c[r.amount], hospitalPercent: c[r.hospShare], hospitalAmount: c[r.hospAmount],
      });
      c[r.amount].addValidators(amountWithinFee(c[r.fee]));
      c[r.hospAmount].addValidators(amountWithinFee(c[r.fee]));
      inject(DestroyRef).onDestroy(() => sub.unsubscribe());
    }

    effect(() => {
      if (this.saveSuccess()) {
        this.saved = true;
        this.store.dispatch(DoctorActions.resetSaveStatus());
        void this.router.navigate(['/doctors']);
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
      if (this.editingId && this.loadError()) void this.router.navigate(['/doctors']);
    });
  }

  ngOnInit(): void {
    this.store.dispatch(DoctorActions.resetSaveStatus());
    if (this.editingId) {
      this.store.dispatch(DoctorActions.loadDoctor({ apiId: this.editingId }));
      this.store.dispatch(DoctorActions.loadHistory({ apiId: this.editingId }));
    }
  }

  ngOnDestroy(): void {
    this.store.dispatch(DoctorActions.clearCurrent());
  }

  private fillFrom(d: DoctorRow): void {
    const sh = d.shares;
    // Consultation rows: stored amount wins, else derive from the saved percentage. Not configured (0% and no amount) stays blank.
    const row = (fee: number, percent: number, amount: number | null) => {
      const s = amount !== null ? splitFromAmount(fee, amount) : percent > 0 ? splitFromPercent(fee, percent) : null;
      return s ? { share: s.doctorPercent, amount: s.doctorAmount, hospShare: s.hospitalPercent, hospAmount: s.hospitalAmount }
        : { share: percent > 0 ? percent : null, amount: null, hospShare: percent > 0 ? 100 - percent : null, hospAmount: null };
    };
    const op = row(d.opFee, d.opShare, sh.opConsultationDoctorAmount);
    const ip = row(d.ipFee, d.ipShare, sh.ipConsultationDoctorAmount);
    this.doctorForm.reset({
      name: d.name, specialty: d.specialty, qualification: d.qualification, regNo: d.regNo, active: d.active, opFee: d.opFee, ipFee: d.ipFee,
      opShare: op.share, opAmount: op.amount, opHospShare: op.hospShare, opHospAmount: op.hospAmount,
      ipShare: ip.share, ipAmount: ip.amount, ipHospShare: ip.hospShare, ipHospAmount: ip.hospAmount,
      opServices: sh.opServicesSharePercentage, ipServices: sh.ipServicesSharePercentage,
      opRadiology: sh.opRadiologySharePercentage, ipRadiology: sh.ipRadiologySharePercentage,
      opLaboratory: sh.opLaboratorySharePercentage, ipLaboratory: sh.ipLaboratorySharePercentage,
      opPharmacy: sh.opPharmacySharePercentage, ipPharmacy: sh.ipPharmacySharePercentage,
      aadhaar: d.aadhaar, pan: d.pan, bankName: d.bankName, bankAccount: d.bankAccount, bankIfsc: d.bankIfsc,
    });
    this.licences.set([...d.licences]);
    this.certificates.set([...d.certificates]);
    this.bankDocs.set([...d.bankDocs]);
    this.doctorForm.markAsPristine();
  }

  err(name: keyof typeof this.doctorForm.controls): string {
    const c = this.doctorForm.controls[name];
    if (!(this.submitted || c.dirty) || c.valid) return '';
    const L = this.L;
    switch (name) {
      case 'name': return `${L.name} is required.`;
      case 'specialty': return `${L.specialty} is required.`;
      case 'qualification': return `${L.qualification} is required (for example MBBS, MD).`;
      case 'regNo': return `${L.regNo} is required: 3 to 50 letters, digits, / - . or spaces.`;
      case 'opFee': return `${L.opFee} is required (0 or more).`;
      case 'ipFee': return `${L.ipFee} is required (0 or more).`;
      case 'opAmount': case 'ipAmount': case 'opHospAmount': case 'ipHospAmount':
        return c.hasError('exceedsFee') ? 'Amount cannot be more than the fee.' : 'Amount must be 0 or more.';
      case 'opShare': case 'ipShare': case 'opHospShare': case 'ipHospShare':
      case 'opServices': case 'ipServices': case 'opRadiology': case 'ipRadiology':
      case 'opLaboratory': case 'ipLaboratory': case 'opPharmacy': case 'ipPharmacy':
        return 'Share must be between 0 and 100.';
      case 'aadhaar': return `${L.aadhaar} is required: 12 digits.`;
      case 'pan': return `${L.pan} is required: format ABCDE1234F.`;
      case 'bankName': return `${L.bankName} is required.`;
      case 'bankAccount': return `${L.bankAccount} is required: 9–18 digits.`;
      case 'bankIfsc': return `${L.ifsc} is required: 4 letters, then 0, then 6 letters/digits (e.g. SBIN0001234).`;
      default: return '';
    }
  }

  get licencesInvalid(): boolean { return !this.licences().length; }
  get hasErrors(): boolean { return this.doctorForm.invalid || this.licencesInvalid; }

  get dirty(): boolean { return !this.saved && (this.doctorForm.dirty || this.licencesTouched || this.extrasTouched); }

  async onFiles(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = [...(input.files || [])];
    if (!files.length) return;
    if (files.some(f => f.size > 5 * 1024 * 1024 || f.type !== 'application/pdf' || !f.name.toLowerCase().endsWith('.pdf'))) {
      this.uploadError.set('Each certificate must be a PDF file under 5 MB.');
      input.value = '';
      return;
    }
    this.uploading.set(true);
    this.uploadError.set('');
    try {
      const keys = await uploadFiles(this.api, files, 'certificates/doctors');
      this.licences.update(l => [...l, ...keys]);
      this.licencesTouched = true;
    } catch (e) {
      this.uploadError.set(errorMessage(e));
    }
    this.uploading.set(false);
    input.value = '';
  }

  setExtraFiles(target: 'certificates' | 'bankDocs', keys: string[]): void {
    this[target].set(keys);
    this.extrasTouched = true;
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

  cancel(): void { void this.router.navigate(['/doctors']); }

  async canLeave(): Promise<boolean> {
    return !this.dirty || confirmAsk('Discard the open doctor form?');
  }

  @HostListener('window:beforeunload', ['$event']) unload(e: BeforeUnloadEvent) {
    if (this.dirty) e.preventDefault();
  }

  save(): void {
    this.submitted = true;
    this.doctorForm.markAllAsTouched();
    if (this.hasErrors) { this.goToFirstError(); return; }
    if (this.licences().some(k => !isStoredKey(k))) {
      this.uploadError.set('Some certificates were added before uploads were enabled. Remove them and upload the files again.');
      this.goToFirstError();
      return;
    }
    const v = this.doctorForm.getRawValue();
    const shares: DoctorShares = {
      opConsultationDoctorAmount: v.opAmount, opConsultationHospitalAmount: v.opHospAmount,
      ipConsultationDoctorAmount: v.ipAmount, ipConsultationHospitalAmount: v.ipHospAmount,
      opServicesSharePercentage: v.opServices, ipServicesSharePercentage: v.ipServices,
      opRadiologySharePercentage: v.opRadiology, ipRadiologySharePercentage: v.ipRadiology,
      opLaboratorySharePercentage: v.opLaboratory, ipLaboratorySharePercentage: v.ipLaboratory,
      opPharmacySharePercentage: v.opPharmacy, ipPharmacySharePercentage: v.ipPharmacy,
    };
    const value: DoctorFormValue = {
      ...v, opShare: v.opShare ?? 0, ipShare: v.ipShare ?? 0, licences: [...this.licences()],
      certificates: [...this.certificates()], bankDocs: [...this.bankDocs()], shares,
    };
    if (this.editingId) this.store.dispatch(DoctorActions.updateDoctor({ apiId: this.editingId, value, previous: this.current() ?? undefined }));
    else this.store.dispatch(DoctorActions.addDoctor({ value }));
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
