import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { FloatLabel } from 'primeng/floatlabel';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import { ProgressSpinner } from 'primeng/progressspinner';
import {
  HospitalDetail,
  SubscriptionPlanItem,
  SuperAdminService,
} from '../../../core/services/super-admin.service';
import { errorMessage, ui } from '../../../core/services/api-session';

@Component({
  selector: 'app-hospital-onboard',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, FloatLabel, InputText, Select, ProgressSpinner],
  templateUrl: './hospital-onboard.html',
  styleUrl: './hospital-management.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HospitalOnboard implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly superAdmin = inject(SuperAdminService);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);

  plans: SubscriptionPlanItem[] = [];
  existingCodes: string[] = [];
  saving = false;
  submitted = false;
  error = '';

  suggestedAdminUsername = '';
  private adminUsernameManuallyEdited = false;
  createdHospital: HospitalDetail | null = null;

  uploadingDoc: Record<string, boolean> = {};
  uploadedNames: Record<string, string> = {};

  readonly form = this.fb.nonNullable.group({
    name: ['', Validators.required],
    code: ['', Validators.required],
    legalName: [''],
    registrationNumber: [''],
    gstin: ['', [Validators.required, Validators.pattern(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/i)]],
    panNumber: ['', [Validators.required, Validators.pattern(/^[A-Z]{5}[0-9]{4}[A-Z]$/i)]],
    incorporationNumber: ['', Validators.required],
    dmHoDocumentUrl: ['', Validators.required],
    gstDocumentUrl: ['', Validators.required],
    panDocumentUrl: ['', Validators.required],
    incorporationDocumentUrl: ['', Validators.required],
    contactEmail: ['', [Validators.required, Validators.email]],
    contactPhone: ['', Validators.required],
    emergencyHelpline: [''],
    addressLine1: ['', Validators.required],
    addressLine2: [''],
    city: ['', Validators.required],
    state: ['', Validators.required],
    postalCode: ['', Validators.required],
    adminUsername: [''],
    adminEmail: ['', Validators.email],
    planId: [''],
    subscriptionStartDate: [''],
    subscriptionEndDate: [''],
  });

  get planOptions(): { label: string; value: string }[] {
    return [
      { label: 'No Initial Plan', value: '' },
      ...this.plans.map((p) => ({ label: `${p.name} (${p.billingCycle})`, value: p.id })),
    ];
  }

  async ngOnInit(): Promise<void> {
    try {
      const [plans, hospitals] = await Promise.all([
        this.superAdmin.getSubscriptionPlans().catch(() => [] as SubscriptionPlanItem[]),
        this.superAdmin.getHospitals().catch(() => []),
      ]);
      this.plans = plans;
      this.existingCodes = hospitals.map((h) => (h.code || '').trim().toLowerCase()).filter(Boolean);
    } finally {
      this.cdr.markForCheck();
    }
  }

  onAdminUsernameInput(): void {
    this.adminUsernameManuallyEdited = this.form.controls.adminUsername.value.trim().length > 0;
  }

  updateSuggestedUsername(): void {
    const { name, code } = this.form.getRawValue();
    const namePart = (name || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 12);
    const codePart = (code || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 16);

    if (!namePart && !codePart) {
      this.suggestedAdminUsername = '';
      if (!this.adminUsernameManuallyEdited) {
        this.form.controls.adminUsername.setValue('');
      }
      return;
    }

    const base = namePart && codePart
      ? `admin_${namePart}_${codePart}`
      : namePart
        ? `admin_${namePart}`
        : `admin_${codePart}`;

    let candidate = base;
    let suffix = 2;
    while (codePart && this.existingCodes.includes(codePart) && candidate === base) {
      candidate = `${base}_${suffix++}`;
    }
    this.suggestedAdminUsername = candidate;
    if (!this.adminUsernameManuallyEdited) {
      this.form.controls.adminUsername.setValue(candidate);
    }
  }

  async onFileSelected(
    event: Event,
    controlName: 'dmHoDocumentUrl' | 'gstDocumentUrl' | 'panDocumentUrl' | 'incorporationDocumentUrl',
    docType: string,
    pdfOnly = false
  ): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (pdfOnly && file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      this.error = 'Hospital DM & HO document must be a PDF file.';
      input.value = '';
      this.cdr.markForCheck();
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      this.error = 'Uploaded document must be under 20 MB.';
      input.value = '';
      this.cdr.markForCheck();
      return;
    }
    this.error = '';
    this.uploadingDoc[controlName] = true;
    this.cdr.markForCheck();
    try {
      const res = await this.superAdmin.uploadOnboardingDocument(file, docType);
      const stored = res.fileUrl || res.url || res.fileKey;
      if (!stored) throw new Error('The server did not return the uploaded document.');
      this.form.controls[controlName].setValue(stored);
      this.uploadedNames[controlName] = res.fileName || file.name;
      ui.success(`${file.name} uploaded.`);
    } catch (e) {
      this.error = errorMessage(e);
    } finally {
      this.uploadingDoc[controlName] = false;
      input.value = '';
      this.cdr.markForCheck();
    }
  }

  async submit(): Promise<void> {
    this.submitted = true;
    this.form.markAllAsTouched();
    this.error = '';

    if (this.form.invalid) {
      this.error = 'Please fill all mandatory fields and upload all required registration documents.';
      this.cdr.markForCheck();
      return;
    }

    const v = this.form.getRawValue();
    this.saving = true;
    this.cdr.markForCheck();
    try {
      const result = await this.superAdmin.createHospital({
        name: v.name.trim(),
        code: v.code.trim().toUpperCase(),
        legalName: v.legalName.trim() || undefined,
        registrationNumber: v.registrationNumber.trim() || undefined,
        gstin: v.gstin.trim().toUpperCase(),
        panNumber: v.panNumber.trim().toUpperCase(),
        incorporationNumber: v.incorporationNumber.trim(),
        dmHoDocumentUrl: v.dmHoDocumentUrl.trim(),
        gstDocumentUrl: v.gstDocumentUrl.trim(),
        panDocumentUrl: v.panDocumentUrl.trim(),
        incorporationDocumentUrl: v.incorporationDocumentUrl.trim(),
        contactEmail: v.contactEmail.trim(),
        contactPhone: v.contactPhone.trim(),
        emergencyHelpline: v.emergencyHelpline.trim() || undefined,
        addressLine1: v.addressLine1.trim(),
        addressLine2: v.addressLine2.trim() || undefined,
        city: v.city.trim(),
        state: v.state.trim(),
        postalCode: v.postalCode.trim(),
        adminUsername: v.adminUsername.trim() || undefined,
        adminEmail: v.adminEmail.trim() || undefined,
        planId: v.planId || undefined,
        subscriptionStartDate: v.subscriptionStartDate || undefined,
        subscriptionEndDate: v.subscriptionEndDate || undefined,
      });
      this.createdHospital = result;
      ui.success('Hospital onboarded successfully.');
    } catch (e) {
      this.error = errorMessage(e);
    } finally {
      this.saving = false;
      this.cdr.markForCheck();
    }
  }

  backToHospitals(): void {
    void this.router.navigate(['/superadmin/hospitals']);
  }
}
