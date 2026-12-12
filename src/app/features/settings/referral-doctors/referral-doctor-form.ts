import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { FloatLabel } from 'primeng/floatlabel';
import { InputText } from 'primeng/inputtext';
import { Textarea } from 'primeng/textarea';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { Skeleton } from 'primeng/skeleton';
import { ApiSession, errorMessage, ui } from '../../../core/services/api-session';
import { LeaveCheck } from '../../../core/guards/unsaved-changes-guard';
import { confirmAsk } from '../../../shared/confirm';
import { FileUploadField } from '../../../shared/file-upload-field';
import { ReferralRow } from '../store/settings.model';
import { REFERRAL_LABELS } from './referral-doctors';

const AADHAAR = /^\d{12}$/;
const PAN = /^[A-Za-z]{5}\d{4}[A-Za-z]$/;
const IFSC = /^[A-Za-z]{4}0[A-Za-z0-9]{6}$/;
const BANK_ACCOUNT = /^\d{9,18}$/;
const PHONE = /^([6-9][0-9]{9})?$/;
const PERCENT = [Validators.min(0), Validators.max(100)];
const AMOUNT = [Validators.min(0)];
const num = () => new FormControl<number | null>(null);

@Component({
  selector: 'app-referral-doctor-form',
  standalone: true,
  imports: [ReactiveFormsModule, FloatLabel, InputText, Textarea, ToggleSwitch, Skeleton, FileUploadField],
  templateUrl: './referral-doctor-form.html',
  styleUrls: ['../../appointments/appointment-create/appointment-create.css', '../../patients/patient-view/patient-view.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReferralDoctorForm implements LeaveCheck, OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ApiSession);

  readonly L = REFERRAL_LABELS;
  readonly editingId = this.route.snapshot.paramMap.get('id') ?? '';

  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly loadError = signal('');
  readonly saveError = signal('');
  readonly current = signal<ReferralRow | null>(null);
  readonly certificates = signal<string[]>([]);
  readonly bankDocs = signal<string[]>([]);
  readonly uploading = signal(false);
  readonly title = computed(() => (this.editingId ? 'Edit Referral Doctor' : 'Register Referral Doctor'));

  submitted = false;
  private saved = false;

  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(150), Validators.pattern(/\S/)]],
    phone: ['', Validators.pattern(PHONE)],
    notes: ['', Validators.maxLength(500)],
    isActive: [true],
    opShare: num(), opAmount: num(), opHospShare: num(), opHospAmount: num(),
    ipShare: num(), ipAmount: num(), ipHospShare: num(), ipHospAmount: num(),
    opServices: num(), ipServices: num(), opRadiology: num(), ipRadiology: num(),
    opLaboratory: num(), ipLaboratory: num(), opPharmacy: num(), ipPharmacy: num(),
    aadhaar: ['', [Validators.required, Validators.pattern(AADHAAR)]],
    pan: ['', [Validators.required, Validators.pattern(PAN)]],
    bankName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    bankAccount: ['', [Validators.required, Validators.pattern(BANK_ACCOUNT)]],
    bankIfsc: ['', [Validators.required, Validators.pattern(IFSC)]],
  });

  readonly feeRows = [
    { key: 'op', title: 'OP Consultation', share: 'opShare', amount: 'opAmount', hospShare: 'opHospShare', hospAmount: 'opHospAmount' },
    { key: 'ip', title: 'IP Consultation', share: 'ipShare', amount: 'ipAmount', hospShare: 'ipHospShare', hospAmount: 'ipHospAmount' },
  ] as const;
  readonly serviceRows = [
    { label: 'Consultation', op: 'opShare', ip: 'ipShare', fixed: true },
    { label: 'Services', op: 'opServices', ip: 'ipServices', fixed: false },
    { label: 'Radiology', op: 'opRadiology', ip: 'ipRadiology', fixed: false },
    { label: 'Laboratory', op: 'opLaboratory', ip: 'ipLaboratory', fixed: false },
    { label: 'Pharmacy', op: 'opPharmacy', ip: 'ipPharmacy', fixed: false },
  ] as const;

  constructor() {
    const c = this.form.controls;
    for (const r of this.feeRows) {
      for (const k of [r.share, r.hospShare]) c[k].addValidators(PERCENT);
      for (const k of [r.amount, r.hospAmount]) c[k].addValidators(AMOUNT);
    }
    for (const sr of this.serviceRows) { c[sr.op].addValidators(PERCENT); c[sr.ip].addValidators(PERCENT); }
    /* The two percentages of a row add up to 100: typing one fills the other until it is edited by hand. */
    for (const r of this.feeRows) {
      const a = c[r.share], b = c[r.hospShare];
      const link = (from: typeof a, to: typeof a) => from.valueChanges.subscribe(v => {
        if (to.pristine && v !== null && v >= 0 && v <= 100) to.setValue(Math.round((100 - v) * 100) / 100, { emitEvent: false });
        else if (to.pristine && v === null) to.setValue(null, { emitEvent: false });
      });
      link(a, b); link(b, a);
    }
  }

  ngOnInit(): void { if (this.editingId) void this.load(); }

  private async load(): Promise<void> {
    this.loading.set(true); this.loadError.set('');
    try {
      const r = await this.api.request<ReferralRow>('GET', `/settings/referral-doctors/${this.editingId}`);
      this.current.set(r);
      this.form.reset({
        name: r.name, phone: r.phone ?? '', notes: r.notes ?? '', isActive: r.isActive,
        opShare: r.opConsultationSharePercentage, opAmount: r.opConsultationAmount, opHospShare: r.opHospitalSharePercentage, opHospAmount: r.opHospitalAmount,
        ipShare: r.ipConsultationSharePercentage, ipAmount: r.ipConsultationAmount, ipHospShare: r.ipHospitalSharePercentage, ipHospAmount: r.ipHospitalAmount,
        opServices: r.opServicesSharePercentage, ipServices: r.ipServicesSharePercentage, opRadiology: r.opRadiologySharePercentage, ipRadiology: r.ipRadiologySharePercentage,
        opLaboratory: r.opLaboratorySharePercentage, ipLaboratory: r.ipLaboratorySharePercentage, opPharmacy: r.opPharmacySharePercentage, ipPharmacy: r.ipPharmacySharePercentage,
        aadhaar: r.aadhaarNumber ?? '', pan: r.panNumber ?? '', bankName: r.bankName ?? '', bankAccount: r.bankAccountNumber ?? '', bankIfsc: r.bankIfsc ?? '',
      });
      this.form.markAsPristine();
      this.certificates.set([...r.certificateFileKeys]); this.bankDocs.set([...r.bankDetailFileKeys]);
    } catch (e) { this.loadError.set(errorMessage(e)); }
    finally { this.loading.set(false); }
  }

  err(name: string): string {
    const ctrl = (this.form.controls as Record<string, FormControl>)[name];
    if (!ctrl || !(this.submitted || ctrl.dirty) || ctrl.valid) return '';
    switch (name) {
      case 'name': return 'Enter the referral doctor’s registration name.';
      case 'phone': return 'Enter a 10-digit mobile number starting with 6 to 9, or leave it blank.';
      case 'aadhaar': return 'Aadhaar number is required: 12 digits.';
      case 'pan': return 'PAN card number is required: format ABCDE1234F.';
      case 'bankName': return 'Bank name is required.';
      case 'bankAccount': return 'Bank account number is required: 9–18 digits.';
      case 'bankIfsc': return 'IFSC code is required: 4 letters, then 0, then 6 letters or digits (e.g. SBIN0001234).';
      default: return ctrl.hasError('max') || ctrl.hasError('min') ? (/Share|Services|Radiology|Laboratory|Pharmacy/i.test(name) ? 'Share must be between 0 and 100.' : 'Enter 0 or more.') : 'Enter a valid number.';
    }
  }

  setFiles(target: 'certificates' | 'bankDocs', keys: string[]): void {
    this[target].set(keys);
    this.form.markAsDirty();
  }

  async canLeave(): Promise<boolean> {
    if (this.saved || (!this.form.dirty && !this.uploading())) return true;
    return confirmAsk('Leave this page? Your changes have not been saved.');
  }

  async save(): Promise<void> {
    this.submitted = true; this.saveError.set('');
    if (this.form.invalid) { this.saveError.set('Check the highlighted fields.'); return; }
    if (this.uploading()) { this.saveError.set('Wait for the file upload to finish.'); return; }
    const v = this.form.getRawValue();
    const body = {
      name: v.name.trim(), phone: v.phone.trim() || null, notes: v.notes.trim() || null,
      kind: this.current()?.kind ?? 'Amount', value: this.current()?.value ?? 0, isActive: v.isActive,
      opConsultationSharePercentage: v.opShare, opConsultationAmount: v.opAmount, opHospitalSharePercentage: v.opHospShare, opHospitalAmount: v.opHospAmount,
      ipConsultationSharePercentage: v.ipShare, ipConsultationAmount: v.ipAmount, ipHospitalSharePercentage: v.ipHospShare, ipHospitalAmount: v.ipHospAmount,
      opServicesSharePercentage: v.opServices, ipServicesSharePercentage: v.ipServices, opRadiologySharePercentage: v.opRadiology, ipRadiologySharePercentage: v.ipRadiology,
      opLaboratorySharePercentage: v.opLaboratory, ipLaboratorySharePercentage: v.ipLaboratory, opPharmacySharePercentage: v.opPharmacy, ipPharmacySharePercentage: v.ipPharmacy,
      aadhaarNumber: v.aadhaar.trim(), panNumber: v.pan.trim().toUpperCase(), bankName: v.bankName.trim(), bankAccountNumber: v.bankAccount.trim(), bankIfsc: v.bankIfsc.trim().toUpperCase(),
      certificateFileKeys: this.certificates(), bankDetailFileKeys: this.bankDocs(),
    };
    this.saving.set(true);
    try {
      await this.api.request(this.editingId ? 'PUT' : 'POST',
        this.editingId ? `/settings/referral-doctors/${this.editingId}` : '/settings/referral-doctors', body);
      this.saved = true;
      ui.success(`Referral doctor ${body.name} ${this.editingId ? 'updated' : 'registered'}.`);
      void this.router.navigate(['/referral-doctors']);
    } catch (e) { this.saveError.set(errorMessage(e)); }
    finally { this.saving.set(false); }
  }

  cancel(): void { void this.router.navigate(['/referral-doctors']); }
}
