import { ChangeDetectionStrategy, Component, OnInit, effect, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Store } from '@ngrx/store';
import { InputText } from 'primeng/inputtext';
import { FloatLabel } from 'primeng/floatlabel';
import { Skeleton } from 'primeng/skeleton';
import { ApiSession, errorMessage, ui } from '../../../core/services/api-session';
import { HospitalLogo } from '../../../core/services/hospital-logo';
import { uploadFiles } from '../../../shared/stored-file';
import { SettingsActions } from '../store/settings.actions';
import { selectProfile, selectProfileLoading, selectSettingsSaving } from '../store/settings.selectors';

@Component({
  selector: 'app-hospital-details',
  standalone: true,
  imports: [ReactiveFormsModule, InputText, FloatLabel, Skeleton],
  templateUrl: './hospital-details.html',
  styleUrls: ['../../patients/patient-view/patient-view.css', './hospital-details.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HospitalDetails implements OnInit {
  private readonly store = inject(Store);
  private readonly fb = inject(FormBuilder);
  readonly api = inject(ApiSession);
  readonly logo = inject(HospitalLogo);

  readonly profile = this.store.selectSignal(selectProfile);
  readonly loading = this.store.selectSignal(selectProfileLoading);
  readonly saving = this.store.selectSignal(selectSettingsSaving);
  readonly submitted = signal(false);
  readonly logoPreview = signal('');
  readonly logoError = signal('');

  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(200)]],
    legalName: ['', Validators.maxLength(200)],
    registrationNumber: ['', Validators.maxLength(100)],
    gstin: ['', Validators.pattern(/^([0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z])?$/i)],
    contactPhone: ['', [Validators.required, Validators.pattern(/^[0-9+ -]{8,15}$/)]],
    contactEmail: ['', [Validators.required, Validators.email, Validators.maxLength(150)]],
    emergencyHelpline: ['', Validators.maxLength(15)],
    addressLine1: ['', [Validators.required, Validators.maxLength(200)]],
    addressLine2: ['', Validators.maxLength(200)],
    city: ['', [Validators.required, Validators.maxLength(100)]],
    state: ['', [Validators.required, Validators.maxLength(100)]],
    postalCode: ['', [Validators.required, Validators.pattern(/^[1-9][0-9]{5}$/)]],
    logoUrl: [''],
  });

  constructor() {
    effect(() => {
      const p = this.profile();
      if (!p) return;
      this.form.reset({
        name: p.name, legalName: p.legalName ?? '', registrationNumber: p.registrationNumber ?? '', gstin: p.gstin ?? '', contactPhone: p.contactPhone,
        contactEmail: p.contactEmail, emergencyHelpline: p.emergencyHelpline ?? '', addressLine1: p.addressLine1, addressLine2: p.addressLine2 ?? '',
        city: p.city, state: p.state, postalCode: p.postalCode, logoUrl: p.logoUrl ?? '',
      });
      this.submitted.set(false);
    });
  }

  get canManage() { return this.api.can('settings.manage'); }

  ngOnInit(): void {
    this.store.dispatch(SettingsActions.loadProfile());
    if (!this.canManage) this.form.disable();
  }

  openHistory() {
    const p = this.profile();
    if (p) this.store.dispatch(SettingsActions.openHistory({ target: { kind: 'hospital', id: p.id, title: p.name } }));
  }

  invalid(name: keyof typeof this.form.controls): boolean { return this.submitted() && this.form.controls[name].invalid; }

  get firstError(): string {
    if (!this.submitted() || this.form.valid) return '';
    const c = this.form.controls;
    if (c.name.invalid) return 'Enter the hospital name.';
    if (c.contactPhone.invalid) return 'Enter a valid contact phone number.';
    if (c.contactEmail.invalid) return 'Enter a valid contact email.';
    if (c.gstin.invalid) return 'Enter a valid 15-character GSTIN.';
    if (c.postalCode.invalid) return 'Enter a valid 6-digit PIN code.';
    return 'Please fill all the mandatory fields marked with *.';
  }

  uploadLogo(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'].includes(file.type)) {
      this.logoError.set('Hospital logo must be an image (PNG, JPG, WebP) under 2 MB.');
      return;
    }
    input.value = '';
    this.logoError.set('');
    uploadFiles(this.api, [file], 'branding').then(([key]) => {
      if (this.logoPreview()) URL.revokeObjectURL(this.logoPreview());
      this.logoPreview.set(URL.createObjectURL(file));
      this.form.controls.logoUrl.setValue(key);
      this.form.markAsDirty();
    }).catch(e => { this.logoError.set(errorMessage(e)); ui.redraw(); });
  }

  save() {
    this.submitted.set(true);
    if (this.form.invalid) { document.querySelector<HTMLElement>('app-hospital-details .ng-invalid')?.focus(); return; }
    const v = this.form.getRawValue();
    const t = (s: string) => s.trim();
    this.store.dispatch(SettingsActions.saveProfile({
      body: {
        name: t(v.name), legalName: t(v.legalName) || null, registrationNumber: t(v.registrationNumber) || null, gstin: t(v.gstin).toUpperCase() || null,
        contactPhone: t(v.contactPhone), contactEmail: t(v.contactEmail), emergencyHelpline: t(v.emergencyHelpline) || null,
        addressLine1: t(v.addressLine1), addressLine2: t(v.addressLine2) || null, city: t(v.city), state: t(v.state), postalCode: t(v.postalCode), logoUrl: v.logoUrl || null,
      },
    }));
  }
}
