import { ApiSession, errorMessage, ui } from '../../core/services/api-session';
import { HospitalDetails, HospitalConfig } from '../../core/services/hospital-config';
import type { ReferralShares } from './store/settings.model';

export interface HospitalListsDto {
  departments: { name: string; modules: string[] }[];
  jobRoles: { name: string; department: string | null; module: string | null }[];
  categories: string[];
  referrals: (ReferralShares & { id: string; name: string; phone: string; kind: 'Amount' | 'Percentage'; value: number; notes: string })[];
  modules: string[];
}
export interface HospitalProfileDto {
  id: string; code: string; name: string; legalName: string | null; registrationNumber: string | null; gstin: string | null; contactEmail: string;
  contactPhone: string; emergencyHelpline: string | null; addressLine1: string; addressLine2: string | null; city: string; state: string; postalCode: string;
  logoUrl?: string | null;
}

export class ApiSettingsSync {
  constructor(private api: ApiSession, private config: HospitalConfig) {
    api.onSignedIn(() => void this.load());
    if (api.ready) void this.load();
    config.listAdded = (kind, name, assignment) => {
      const path = kind === 'departments' ? '/settings/departments' : kind === 'roles' ? '/settings/job-roles' : '/settings/categories';
      this.write('The ' + (kind === 'roles' ? 'job role' : kind === 'departments' ? 'department' : 'category'),
        api.request<HospitalListsDto>('POST', path, { name, department: assignment?.department ?? null, module: assignment?.module ?? null }));
    };
    config.departmentModulesSaved = (department, modules) =>
      this.write('The sidebar selection', api.request<HospitalListsDto>('PUT', '/settings/departments/' + encodeURIComponent(department) + '/modules', { modules }));
    config.referralAdded = r => this.write('The referral doctor', api.request<HospitalListsDto>('POST', '/settings/referral-doctors', r));
    config.hospitalSaved = h => {
      api.request<HospitalProfileDto>('PUT', '/settings/hospital', {
        name: h.name, legalName: h.legalName || null, registrationNumber: h.registrationNumber || null, gstin: h.gstin || null,
        contactEmail: h.email || '', contactPhone: h.phone || '', addressLine1: h.addressLine1 || '', addressLine2: h.addressLine2 || null,
        city: h.city || '', state: h.state || '', postalCode: h.postalCode || '', logoUrl: h.logoUrl || null,
      }).then(saved => {
        this.config.hospital = { ...this.hospitalFromDto(saved), logoUrl: saved.logoUrl ?? h.logoUrl ?? '' };
        this.config.hospitalLoaded(this.config.hospital);
      })
        .catch(e => { ui.toast('Hospital details were not saved: ' + errorMessage(e)); void this.load(); })
        .finally(() => ui.redraw());
    };
  }

  async load() {
    const a = this.api;
    try {
      if (a.can('settings.manage', 'roles.read', 'employees.read', 'employees.manage', 'patients.read', 'patients.create', 'billing.read', 'medicines.read'))
        this.applyLists(await a.request<HospitalListsDto>('GET', '/settings/lists'));
      if (a.can('settings.manage', 'roles.read', 'billing.read', 'admissions.read', 'prescriptions.read', 'medicines.read')) {
        this.config.hospital = this.hospitalFromDto(await a.request<HospitalProfileDto>('GET', '/settings/hospital'));
        this.config.hospitalLoaded(this.config.hospital);
      }
    } catch (e) {
      ui.toast('Hospital settings could not be loaded: ' + errorMessage(e));
    }
    ui.redraw();
  }

  private write(what: string, call: Promise<HospitalListsDto>) {
    call.then(lists => this.applyLists(lists))
      .catch(e => { ui.toast(what + ' was not saved: ' + errorMessage(e)); void this.load(); })
      .finally(() => ui.redraw());
  }

  private applyLists(l: HospitalListsDto) { applyHospitalLists(this.config, l); }

  private hospitalFromDto(h: HospitalProfileDto): HospitalDetails { return hospitalDetailsFromDto(h); }
}

export function applyHospitalLists(c: HospitalConfig, l: HospitalListsDto) {
  c.departments = l.departments.map(d => d.name);
  c.departmentModules = Object.fromEntries(l.departments.filter(d => d.modules.length).map(d => [d.name, d.modules.slice()]));
  c.roles = l.jobRoles.map(r => r.name);
  c.roleAssignments = Object.fromEntries(l.jobRoles.filter(r => r.department).map(r => [r.name, { department: r.department!, module: r.module ?? undefined }]));
  c.categories = l.categories.slice();
  c.referrals = l.referrals.map(r => ({ name: r.name, phone: r.phone, kind: r.kind, value: r.value, notes: r.notes }));
  if (l.modules.length) c.navigationModules = l.modules.slice();
}

export function hospitalDetailsFromDto(h: HospitalProfileDto): HospitalDetails {
  const lines = [h.addressLine1, h.addressLine2, [h.city, h.state].filter(Boolean).join(', '), h.postalCode].filter(Boolean);
  return {
    name: h.name, phone: h.contactPhone, address: lines.join(', ') || 'Hospital code ' + h.code, legalName: h.legalName ?? '',
    registrationNumber: h.registrationNumber ?? '', gstin: h.gstin ?? '', email: h.contactEmail, addressLine1: h.addressLine1,
    addressLine2: h.addressLine2 ?? '', city: h.city, state: h.state, postalCode: h.postalCode, logoUrl: h.logoUrl ?? '',
  };
}
