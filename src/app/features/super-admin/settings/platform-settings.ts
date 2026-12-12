import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnInit,
  inject,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { FloatLabel } from 'primeng/floatlabel';
import { InputText } from 'primeng/inputtext';
import { Textarea } from 'primeng/textarea';
import { Select } from 'primeng/select';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { ProgressSpinner } from 'primeng/progressspinner';
import { Skeleton } from 'primeng/skeleton';
import {
  SuperAdminService,
  PlatformSettingsItem,
} from '../../../core/services/super-admin.service';
import { ApiSession, errorMessage, ui } from '../../../core/services/api-session';
import { Toast } from '../../../shared/toast/toast';

const defaultSettings = (): PlatformSettingsItem => ({
  platformName: '',
  logoKey: '',
  organizationName: '',
  supportEmail: '',
  supportPhone: '',
  heroHeadline: 'Next-generation cloud OS for hospitals and clinics.',
  heroDescription: 'Enterprise multi-hospital platform delivering patient records, clinical workflows, diagnostics, inpatient beds, pharmacy, automated billing, and multi-tenant subscription management.',
  platformCurrency: 'INR (₹)',
  defaultGracePeriodDays: 2,
  sessionTimeoutMinutes: 120,
  enforceMfaForAdmins: false,
  maintenanceMode: false,
  allowHospitalSelfRegistration: false,
  enableEmailNotifications: true,
  smtpHost: 'smtp.sendgrid.net',
  smtpPort: 587,
  smtpSenderEmail: '',
});

@Component({
  selector: 'app-platform-settings',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    FloatLabel,
    InputText,
    Textarea,
    Select,
    ToggleSwitch,
    ProgressSpinner,
    Skeleton,
    Toast,
  ],
  templateUrl: './platform-settings.html',
  styleUrl: './platform-settings.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlatformSettings implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly superAdmin = inject(SuperAdminService);
  private readonly api = inject(ApiSession);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly currencyOptions = [
    { label: 'INR (₹)', value: 'INR (₹)' },
    { label: 'USD ($)', value: 'USD ($)' },
    { label: 'EUR (€)', value: 'EUR (€)' },
    { label: 'GBP (£)', value: 'GBP (£)' },
    { label: 'AED (د.إ)', value: 'AED (د.إ)' },
  ];

  readonly settingsForm = this.fb.nonNullable.group({
    platformName: ['', Validators.required],
    logoKey: ['', Validators.required],
    organizationName: ['', Validators.required],
    supportEmail: ['', [Validators.required, Validators.email]],
    supportPhone: ['', Validators.required],
    heroHeadline: ['Next-generation cloud OS for hospitals and clinics.', Validators.required],
    heroDescription: ['Enterprise multi-hospital platform delivering patient records, clinical workflows, diagnostics, inpatient beds, pharmacy, automated billing, and multi-tenant subscription management.', Validators.required],
    platformCurrency: ['INR (₹)', Validators.required],
    defaultGracePeriodDays: [2, [Validators.required, Validators.min(0), Validators.max(90)]],
    sessionTimeoutMinutes: [120, [Validators.required, Validators.min(5), Validators.max(1440)]],
    enforceMfaForAdmins: [false],
    maintenanceMode: [false],
    allowHospitalSelfRegistration: [false],
    enableEmailNotifications: [true],
    smtpHost: ['smtp.sendgrid.net', Validators.required],
    smtpPort: [587, [Validators.required, Validators.min(1), Validators.max(65535)]],
    smtpSenderEmail: ['', [Validators.required, Validators.email]],
  });

  loading = true;
  saving = false;
  uploadingLogo = false;
  logoPreview = '';

  get logoSrc(): string {
    return this.logoPreview || (this.settingsForm.controls.logoKey.value ? (this.api.platformBranding.logoUrl || '') : '');
  }

  async uploadLogo(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) { this.error = 'Use a PNG, JPG or WebP image for the logo.'; this.cdr.markForCheck(); return; }
    if (file.size > 2 * 1024 * 1024) { this.error = 'The logo must be 2 MB or smaller.'; this.cdr.markForCheck(); return; }
    this.uploadingLogo = true;
    this.error = '';
    this.cdr.markForCheck();
    try {
      const res = await this.superAdmin.uploadPlatformLogo(file);
      this.settingsForm.controls.logoKey.setValue(res.logoKey);
      this.settingsForm.markAsDirty();
      if (this.logoPreview) URL.revokeObjectURL(this.logoPreview);
      this.logoPreview = URL.createObjectURL(file);
      this.notice = 'Logo uploaded. Save the settings to apply it.';
    } catch (e) {
      this.error = errorMessage(e);
    }
    this.uploadingLogo = false;
    this.cdr.markForCheck();
    ui.redraw();
  }
  submitted = false;
  error = '';
  notice = '';

  get settings(): PlatformSettingsItem {
    return this.settingsForm.getRawValue();
  }
  set settings(v: PlatformSettingsItem) {
    this.settingsForm.patchValue({
      ...defaultSettings(),
      ...(v ?? {}),
    });
  }

  async ngOnInit(): Promise<void> {
    await this.loadSettings();
  }

  async loadSettings(): Promise<void> {
    this.loading = true;
    this.error = '';
    this.submitted = false;
    this.cdr.markForCheck();
    ui.redraw();

    try {
      const loaded = await this.superAdmin.getPlatformSettings();
      this.settingsForm.reset({
        ...defaultSettings(),
        ...loaded,
      });
    } catch (e) {
      this.error = errorMessage(e);
    } finally {
      this.loading = false;
      this.cdr.markForCheck();
      ui.redraw();
    }
  }

  async saveSettings(): Promise<void> {
    this.submitted = true;
    this.error = '';
    if (this.settingsForm.invalid) {
      this.settingsForm.markAllAsTouched();
      this.error = this.settingsForm.controls.logoKey.invalid
        ? 'Upload the platform logo before saving.'
        : 'Please fix the highlighted platform configuration fields before saving.';
      this.cdr.markForCheck();
      return;
    }

    const v = this.settingsForm.getRawValue();
    this.saving = true;
    this.cdr.markForCheck();
    ui.redraw();

    try {
      const updated = await this.superAdmin.updatePlatformSettings({
        ...v,
        platformName: v.platformName.trim(),
        organizationName: v.organizationName.trim(),
        supportEmail: v.supportEmail.trim(),
        supportPhone: v.supportPhone.trim(),
        heroHeadline: v.heroHeadline.trim(),
        heroDescription: v.heroDescription.trim(),
        platformCurrency: v.platformCurrency.trim(),
        smtpHost: v.smtpHost.trim(),
        smtpSenderEmail: v.smtpSenderEmail.trim(),
        defaultGracePeriodDays: Number(v.defaultGracePeriodDays),
        sessionTimeoutMinutes: Number(v.sessionTimeoutMinutes),
        smtpPort: Number(v.smtpPort),
      });
      this.settingsForm.reset({
        ...defaultSettings(),
        ...updated,
      });
      await this.api.loadPlatformBranding();
      if (this.logoPreview) { URL.revokeObjectURL(this.logoPreview); this.logoPreview = ''; }
      this.submitted = false;
      this.notice = 'Platform configuration saved successfully.';
    } catch (e) {
      this.error = errorMessage(e);
    } finally {
      this.saving = false;
      this.cdr.markForCheck();
      ui.redraw();
    }
  }
}
