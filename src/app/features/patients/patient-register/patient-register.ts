import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  HostListener,
  OnDestroy,
  OnInit,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { PATIENT_TITLES, genderOfTitle } from '../patient-titles';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { FloatLabel } from 'primeng/floatlabel';
import { InputText } from 'primeng/inputtext';
import { InputGroup } from 'primeng/inputgroup';
import { InputGroupAddon } from 'primeng/inputgroupaddon';
import { Select } from 'primeng/select';
import { DatePicker } from 'primeng/datepicker';
import { ProgressSpinner } from 'primeng/progressspinner';
import { Skeleton } from 'primeng/skeleton';
import { HospitalConfig } from '../../../core/services/hospital-config';
import { confirmAsk } from '../../../shared/confirm';
import { SettingsHttpService } from '../../settings/store/settings-http.service';
import type { HospitalListsDto } from '../../settings/settings-api';
import { PaymentsApiService, ReferralTotals } from '../../payments/payments-api.service';
import { PatientNotice } from '../patient-notice';
import { Patient } from '../patient-store';
import { PATIENT_LABELS, ageText, ageYears, dateText } from '../patient-fields';
import { PatientActions } from '../store/patient.actions';
import {
  selectCurrentError,
  selectCurrentLoading,
  selectCurrentPatient,
  selectHistory,
  selectHistoryError,
  selectHistoryLoading,
  selectPatientSaveError,
  selectPatientSaveSuccess,
  selectPatientSaving,
} from '../store/patient.selectors';

@Component({
  selector: 'app-patient-register',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    FloatLabel,
    InputText,
    InputGroup,
    InputGroupAddon,
    Select,
    DatePicker,
    ProgressSpinner,
    Skeleton,
  ],
  templateUrl: './patient-register.html',
  styleUrls: ['./patient-register.css', '../patient-view/patient-view.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientRegister implements OnInit, OnDestroy {
  readonly config = inject(HospitalConfig);
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly noticeBoard = inject(PatientNotice, { optional: true });
  private readonly fb = inject(FormBuilder);
  private readonly settingsHttp = inject(SettingsHttpService);
  private readonly payments = inject(PaymentsApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly L = PATIENT_LABELS;

  readonly today = new Date().toISOString().slice(0, 10);
  readonly todayDate = new Date();

  readonly editingPatientId: string;
  private existingPatient: Patient | undefined;

  readonly saving = this.store.selectSignal(selectPatientSaving);
  readonly saveSuccess = this.store.selectSignal(selectPatientSaveSuccess);
  readonly saveError = this.store.selectSignal(selectPatientSaveError);
  readonly current = this.store.selectSignal(selectCurrentPatient);
  readonly loadingCurrent = this.store.selectSignal(selectCurrentLoading);
  readonly loadError = this.store.selectSignal(selectCurrentError);
  readonly history = this.store.selectSignal(selectHistory);
  readonly historyLoading = this.store.selectSignal(selectHistoryLoading);
  readonly historyError = this.store.selectSignal(selectHistoryError);

  readonly ageText = ageText;
  readonly dateText = dateText;
  readonly skeletonRows = [1, 2, 3];
  readonly editCount = computed(() => (this.history()?.entries ?? []).filter(e => e.action !== 'Registered').length);

  readonly patientForm = this.fb.group({
      name: ['', [Validators.required, Validators.minLength(2), Validators.pattern(/.*\S.*/)]],
      dob: [''],
      age: ['', [Validators.pattern(/^[0-9]{1,3}$/), Validators.max(130)]],
      title: ['', Validators.required],
      sex: ['', Validators.required],
      phone: ['', [Validators.required, Validators.pattern(/^[6-9][0-9]{9}$/)]],
      altPhone: ['', Validators.pattern(/^([6-9][0-9]{9})?$/)],
      aadhaar: ['', Validators.pattern(/^([0-9]{12})?$/)],
      email: ['', [Validators.email]],
      occupation: [''],
      postalCode: ['', Validators.pattern(/^([0-9]{6})?$/)],
      registration: [''],
      city: [''],
      address: [''],
      emergencyName: [''],
      emergencyPhone: ['', Validators.pattern(/^([6-9][0-9]{9})?$/)],
  });

  form: Record<string, any> = PatientRegister.emptyForm();

  submitted = false;
  private saved = false;
  private loadedEdit = false;

  readonly titleOptions = [...PATIENT_TITLES];
  readonly genderOptions = [
    { label: 'Female', value: 'Female' },
    { label: 'Male', value: 'Male' },
    { label: 'Other', value: 'Other' },
    { label: 'Not specified', value: 'Not specified' },
  ];

  /** Picking a title pre-fills the gender (Mr./Master = Male, Mrs./Ms. = Female). It runs only on a pick, so an edited patient keeps the gender it was saved with, and the gender can still be changed by hand afterwards. */
  onTitleChange(): void {
    const title = this.patientForm.controls.title.value;
    const gender = genderOfTitle(title);
    if (title && gender !== 'Other') this.patientForm.controls.sex.setValue(gender);
  }

  constructor() {
    this.editingPatientId = this.route.snapshot.paramMap.get('id') ?? '';

    effect(() => {
      if (this.saveSuccess()) {
        this.saved = true;
        this.noticeBoard?.set(
          (this.form['name'] || 'Patient') + (this.editingPatientId ? ' updated.' : ' registered.') +
            ' Existing invoices and reports retain their original details.'
        );
        this.store.dispatch(PatientActions.resetRegistrationStatus());
        void this.router.navigate(['/patients']);
      }
    });

    effect(() => {
      const patient = this.current();
      if (this.editingPatientId && patient && !this.loadedEdit) {
        this.loadedEdit = true;
        untracked(() => this.fillFrom(patient));
      }
    });

    effect(() => {
      if (this.editingPatientId && this.loadError()) void this.router.navigate(['/patients']);
    });

    this.patientForm.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(vals => {
      Object.assign(this.form, vals);
    });

    this.patientForm.controls.dob.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(dob => {
      const age = this.patientForm.controls.age;
      if (dob) {
        const years = ageYears({ dob, age: null });
        age.setValue(years === null ? '' : String(years), { emitEvent: false });
        age.disable({ emitEvent: false });
      } else if (age.disabled) {
        age.enable({ emitEvent: false });
      }
      Object.assign(this.form, { age: age.value });
    });
  }

  ngOnInit(): void {
    this.settingsHttp.lists().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: l => { this.referralDoctors.set(l.referrals); this.onRegistrationChange(); },
      error: () => { /* keep the list already loaded in the hospital config */ },
    });
    if (this.editingPatientId) {
      this.store.dispatch(PatientActions.loadPatient({ apiId: this.editingPatientId }));
      this.store.dispatch(PatientActions.loadHistory({ apiId: this.editingPatientId }));
    }
  }

  ngOnDestroy(): void {
    this.store.dispatch(PatientActions.clearCurrent());
  }

  initials(name: string): string {
    return name.split(' ').filter(Boolean).slice(0, 2).map(s => s[0]).join('').toUpperCase();
  }

  when(utc: string): string {
    const d = new Date(utc.endsWith('Z') ? utc : utc + 'Z');
    return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  private fillFrom(p: Patient): void {
    this.existingPatient = p;
    const years = ageYears(p);
    const values = {
      name: p.name || '',
      dob: p.dob || '',
      age: years === null ? '' : String(years),
      title: p.title || '',
      sex: p.sex || '',
      phone: (p.phone || '').replaceAll(' ', ''),
      altPhone: (p.altPhone || '').replaceAll(' ', ''),
      aadhaar: p.aadhaar || '',
      email: p.email || '',
      occupation: p.occupation || '',
      postalCode: p.postalCode || '',
      registration: p.registrationId || '',
      city: p.city || '',
      address: p.address || '',
      emergencyName: p.emergencyName || '',
      emergencyPhone: (p.emergencyPhone || '').replaceAll(' ', ''),
    };
    this.form = { ...values };
    this.patientForm.patchValue(values);
    this.patientForm.markAsPristine();
  }

  static emptyForm() {
    return {
      name: '',
      dob: '',
      age: '',
      title: '',
      sex: '',
      phone: '',
      altPhone: '',
      aadhaar: '',
      email: '',
      occupation: '',
      postalCode: '',
      registration: '',
      city: '',
      address: '',
      emergencyName: '',
      emergencyPhone: '',
    };
  }

  /** Active referral doctors registered under Referral Doctor → Registration, with their configured shares. Refreshed each time the screen opens. */
  private readonly referralDoctors = signal<HospitalListsDto['referrals']>([]);

  /** The Registration dropdown: every active registered referral doctor, shown as "Name — Phone"; searchable by either. The value is the registration's id. */
  readonly registrationOptions = computed(() =>
    this.referralDoctors().map(r => ({ id: r.id, name: r.name, phone: r.phone, label: r.phone ? `${r.name} — ${r.phone}` : r.name, value: r.id })));

  get selectedRegistration() {
    const v = this.patientForm.controls.registration.value;
    return this.registrationOptions().find(o => o.value === v) ?? null;
  }

  /** The configured shares of the chosen doctor, one row per category, worked out the same way the payment engine does. */
  readonly sharePreview = signal<{ category: string; opDoctor: number; opHospital: number; ipDoctor: number; ipHospital: number }[]>([]);
  /** What this referral doctor's patients have generated and received so far, and how it splits. Null when the user may not see payments. */
  readonly referralTotals = signal<ReferralTotals | null>(null);
  readonly totalsLoading = signal(false);
  private totalsFor = '';

  /** A referral doctor was picked (or cleared): show their configured shares and running totals straight from the registration. */
  onRegistrationChange(): void {
    const sel = this.referralDoctors().find(r => r.id === this.patientForm.controls.registration.value) ?? null;
    this.referralTotals.set(null);
    if (!sel) { this.sharePreview.set([]); this.totalsFor = ''; return; }
    const pct = (v: number | null) => v ?? (sel.kind === 'Percentage' ? sel.value : 0);
    const row = (category: string, op: number | null, ip: number | null) => {
      const o = Math.min(100, Math.max(0, pct(op))), i = Math.min(100, Math.max(0, pct(ip)));
      return { category, opDoctor: o, opHospital: 100 - o, ipDoctor: i, ipHospital: 100 - i };
    };
    this.sharePreview.set([
      row('Consultation', sel.opConsultationSharePercentage, sel.ipConsultationSharePercentage),
      row('Services', sel.opServicesSharePercentage, sel.ipServicesSharePercentage),
      row('Laboratory', sel.opLaboratorySharePercentage, sel.ipLaboratorySharePercentage),
      row('Radiology', sel.opRadiologySharePercentage, sel.ipRadiologySharePercentage),
      row('Pharmacy', sel.opPharmacySharePercentage, sel.ipPharmacySharePercentage),
    ]);
    this.totalsFor = sel.id; this.totalsLoading.set(true);
    this.payments.referralTotals(sel.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: t => { if (this.totalsFor === sel.id) { this.referralTotals.set(t); this.totalsLoading.set(false); } },
      error: () => { if (this.totalsFor === sel.id) this.totalsLoading.set(false); },
    });
  }

  money(n: number | null | undefined): string {
    return '₹ ' + (n ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  get dirty(): boolean {
    return !this.saved && this.patientForm.dirty;
  }

  cancel(): void {
    void this.router.navigate(['/patients']);
  }

  save(): void {
    this.submitted = true;
    this.patientForm.patchValue(this.form);

    if (this.patientForm.invalid) {
      this.patientForm.markAllAsTouched();
      this.goToFirstError();
      return;
    }

    const v = this.patientForm.getRawValue();
    const dob = v.dob || '';
    const age = v.age === '' || v.age === null ? null : Number(v.age);
    const existing = this.existingPatient;
    const patientData: Patient = {
      id: existing?.id || '',
      apiId: existing?.apiId,
      name: (v.name || '').trim(),
      dob,
      age: dob ? null : age,
      title: v.title || '',
      sex: v.sex || '',
      phone: (v.phone || '').replace(/\s/g, ''),
      altPhone: (v.altPhone || '').replace(/\s/g, ''),
      registered: existing?.registered || this.today,
      city: v.city || '',
      address: v.address || '',
      aadhaar: v.aadhaar || '',
      email: v.email || '',
      occupation: v.occupation || '',
      registrationId: this.selectedRegistration?.id ?? '',
      registrationName: this.selectedRegistration?.name ?? '',
      registrationPhone: this.selectedRegistration?.phone ?? '',
      postalCode: v.postalCode || '',
      emergencyName: v.emergencyName || '',
      emergencyPhone: (v.emergencyPhone || '').replace(/\s/g, ''),
    };

    this.store.dispatch(
      this.editingPatientId
        ? PatientActions.updatePatient({ patient: patientData })
        : PatientActions.registerPatient({ patient: patientData })
    );
  }

  private goToFirstError(): void {
    setTimeout(() => {
      const error = document.querySelector('form .field-error');
      const box = error?.closest('[class*="col-"]');
      const field = box?.querySelector<HTMLElement>('input:not([disabled]), .p-select-label, [tabindex="0"]');
      if (!field) return;
      field.scrollIntoView({ block: 'center', behavior: 'smooth' });
      field.focus({ preventScroll: true });
    }, 60);
  }

  async canLeave(): Promise<boolean> {
    return !this.dirty || confirmAsk(this.editingPatientId ? 'Discard the changes?' : 'Discard the registration details?');
  }

  @HostListener('window:beforeunload', ['$event'])
  unload(e: BeforeUnloadEvent): void {
    if (this.dirty) {
      e.preventDefault();
      e.returnValue = '';
    }
  }
}
