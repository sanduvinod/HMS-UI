import { Injectable, inject } from '@angular/core';
import { ApiSession } from './api-session';

export interface HospitalItem {
  id: string;
  code: string;
  name: string;
  contactEmail: string;
  contactPhone: string;
  city: string;
  state: string;
  isActive: boolean;
  createdAtUtc: string;
  subscriptionPlanName?: string | null;
  subscriptionStatus?: string | null;
  subscriptionStartDate?: string | null;
  subscriptionEndDate?: string | null;
  subscriptionDaysRemaining?: number | null;
}

export interface HospitalDetail extends HospitalItem {
  legalName?: string | null;
  registrationNumber?: string | null;
  gstin: string;
  panNumber: string;
  incorporationNumber: string;
  dmHoDocumentUrl: string;
  gstDocumentUrl: string;
  panDocumentUrl: string;
  incorporationDocumentUrl: string;
  emergencyHelpline?: string | null;
  addressLine1: string;
  addressLine2?: string | null;
  postalCode: string;
  adminUsername?: string | null;
  adminEmail?: string | null;
  generatedTemporaryPassword?: string | null;
}

export interface CreateHospitalPayload {
  code: string;
  name: string;
  legalName?: string;
  registrationNumber?: string;
  gstin: string;
  panNumber: string;
  incorporationNumber: string;
  dmHoDocumentUrl: string;
  gstDocumentUrl: string;
  panDocumentUrl: string;
  incorporationDocumentUrl: string;
  contactEmail: string;
  contactPhone: string;
  emergencyHelpline?: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state: string;
  postalCode: string;
  adminUsername?: string;
  adminEmail?: string;
  planId?: string;
  subscriptionStartDate?: string;
  subscriptionEndDate?: string;
}

export interface SubscriptionPlanItem {
  id: string;
  name: string;
  code: string;
  description?: string | null;
  price: number;
  billingCycle: string;
  maxBeds: number;
  maxDoctors: number;
  maxUsers: number;
  features: string[];
  isActive: boolean;
  activeHospitalsCount?: number;
}

export interface UpdateSubscriptionPlanPayload {
  name: string;
  description?: string;
  price: number;
  billingCycle: string;
  maxBeds: number;
  maxDoctors: number;
  maxUsers: number;
  features?: string[];
}

export interface CreateSubscriptionPlanPayload {
  name: string;
  code?: string;
  description?: string;
  price: number;
  billingCycle: string;
  maxBeds: number;
  maxDoctors: number;
  maxUsers: number;
  features?: string[];
}

export interface HospitalSubscriptionItem {
  id: string;
  hospitalId: string;
  hospitalName: string;
  hospitalCode: string;
  planId: string;
  planName: string;
  startDate: string;
  endDate: string;
  gracePeriodEndDate?: string | null;
  status: string;
  daysRemaining: number;
  lastPaymentAmount?: number | null;
  lastPaymentMethod?: string | null;
  lastPaymentReference?: string | null;
  lastPaymentReceiptUrl?: string | null;
  notes?: string | null;
  history: SubscriptionHistoryItem[];
}

export interface SubscriptionHistoryItem {
  id: string;
  hospitalSubscriptionId: string;
  hospitalId: string;
  planId: string;
  planName: string;
  actionType: string;
  fromDate: string;
  toDate: string;
  amountPaid: number;
  paymentMethod: string;
  paymentReference?: string | null;
  paymentReceiptUrl?: string | null;
  attachmentUrls: string[];
  notes?: string | null;
  changedBy: string;
  createdAtUtc: string;
}

export interface AssignSubscriptionPayload {
  planId: string;
  startDate: string;
  endDate: string;
  amountPaid: number;
  paymentMethod: string;
  paymentReference?: string;
  paymentReceiptUrl?: string;
  attachmentUrls?: string[];
  notes?: string;
}

export interface UpdateHospitalPayload {
  name: string;
  legalName?: string;
  registrationNumber?: string;
  gstin?: string;
  panNumber?: string;
  incorporationNumber?: string;
  dmHoDocumentUrl?: string;
  gstDocumentUrl?: string;
  panDocumentUrl?: string;
  incorporationDocumentUrl?: string;
  contactEmail: string;
  contactPhone: string;
  emergencyHelpline?: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state: string;
  postalCode: string;
}

export interface PlatformAuditItem {
  id: string;
  action: string;
  entityType?: string;
  entityId?: string;
  hospitalId?: string;
  hospitalName?: string;
  detailsJson?: string;
  occurredAtUtc: string;
}

export interface RevenueTrendPoint {
  dateLabel: string;
  dateUtc: string;
  amount: number;
}

export interface HospitalsStatusDistribution {
  activeCount: number;
  activePercent: number;
  inactiveCount: number;
  inactivePercent: number;
  expiringSoonCount: number;
  expiringSoonPercent: number;
}

export interface LocationCount {
  state: string;
  count: number;
  percent: number;
}

export interface UpcomingExpiry {
  hospitalId: string;
  hospitalName: string;
  hospitalCode: string;
  planName: string;
  expiryDateUtc: string;
  daysRemaining: number;
  status: string;
}

export interface SubscriptionMonthlyTrend {
  monthLabel: string;
  newCount: number;
  renewalCount: number;
  extensionCount: number;
}

export interface HospitalRevenueItem {
  hospitalId: string;
  hospitalName: string;
  hospitalCode: string;
  totalPaid: number;
  activePlan: string;
  transactionsCount: number;
}

export interface PlatformAdminItem {
  id: string;
  username: string;
  email: string;
  fullName?: string | null;
  platformRole: string;
  platformPermissions: string[];
  isActive: boolean;
  createdAtUtc: string;
  lastLoginAtUtc?: string | null;
}

export interface CreatePlatformAdminPayload {
  username: string;
  email: string;
  fullName?: string;
  password?: string;
  platformRole: string;
  customPermissions?: string[];
}

export interface UpdatePlatformAdminPayload {
  email: string;
  fullName?: string;
  platformRole: string;
  customPermissions?: string[];
}

export interface SuperAdminDashboardStats {
  totalHospitals: number;
  activeHospitals: number;
  suspendedHospitals: number;
  newlyOnboardedInPeriod: number;
  newlyOnboardedThisMonth: number;
  activeSubscriptions: number;
  expiringIn7Days: number;
  expiringIn15Days: number;
  subscriptionsExpiringSoon: number;
  expiredSubscriptions: number;
  totalSubscriptionPlans: number;
  activeSubscriptionPlans: number;
  monthlyRevenue: number;
  totalCollectedRevenue: number;
  revenueInPeriod: number;
  previousPeriodRevenue: number;
  revenueGrowthPercent: number;
  revenueTrends: RevenueTrendPoint[];
  hospitalsByStatus: HospitalsStatusDistribution;
  hospitalsByLocation: LocationCount[];
  upcomingExpiries: UpcomingExpiry[];
  subscriptionMonthlyTrends: SubscriptionMonthlyTrend[];
  highestRevenueHospitals: HospitalRevenueItem[];
  recentHospitals: HospitalItem[];
  recentRenewals: SubscriptionHistoryItem[];
  recentPlatformAudits: PlatformAuditItem[];
}

export interface ReissueCredentialsResult {
  success: boolean;
  message: string;
  adminUsername: string;
  generatedTemporaryPassword?: string;
  emailDispatched: boolean;
}

export interface ExtendSubscriptionPayload {
  newEndDate: string;
  reason: string;
  amountPaid?: number;
  paymentMethod?: string;
  paymentReference?: string;
  paymentReceiptUrl?: string;
  attachmentUrls?: string[];
  status?: string;
}

export interface PlatformAuditItem {
  id: string;
  action: string;
  entityType?: string;
  entityId?: string;
  hospitalId?: string;
  hospitalName?: string;
  actorUsername?: string;
  ipAddress?: string;
  detailsJson?: string;
  occurredAtUtc: string;
}

export interface PlatformSettingsItem {
  platformName: string;
  logoKey: string;
  organizationName: string;
  supportEmail: string;
  supportPhone: string;
  heroHeadline?: string;
  heroDescription?: string;
  platformCurrency: string;
  defaultGracePeriodDays: number;
  sessionTimeoutMinutes: number;
  enforceMfaForAdmins: boolean;
  maintenanceMode: boolean;
  allowHospitalSelfRegistration: boolean;
  enableEmailNotifications: boolean;
  smtpHost: string;
  smtpPort: number;
  smtpSenderEmail: string;
}

export interface ModuleInfo { key: string; name: string; section: string; description: string }
export interface ModuleHospital { id: string; code: string; name: string; isActive: boolean; released: string[] }
export interface ModuleOverview { modules: ModuleInfo[]; hospitals: ModuleHospital[] }

export interface CreationPermission { code: string; name: string; description: string }
export interface CreationScreen { key: string; label: string; path: string; requiredPermissions: string[] }
export interface CreationModule { key: string; name: string; section: string; description: string; screens: CreationScreen[]; permissions: CreationPermission[] }
export interface CreationsCatalog { modules: CreationModule[]; platformPermissions: CreationPermission[] }
export interface CreationRole {
  id: string; name: string; description: string | null; responsibilities: string[]; permissions: string[];
  isActive: boolean; isSystem: boolean; inUse: number; updatedAtUtc: string; updatedBy: string;
}
export interface SaveCreationRole { name: string; description: string; responsibilities: string[]; permissions: string[]; isActive: boolean }
export interface ApplyTemplateResult { hospitalId: string; hospitalName: string; status: string; granted: number; notReleased: number }
export interface ReleaseModulesPayload { hospitalIds: string[]; moduleKeys: string[]; enable: boolean }

@Injectable({ providedIn: 'root' })
export class SuperAdminService {
  private readonly session = inject(ApiSession);

  getDashboardStats(fromDate?: string, toDate?: string): Promise<SuperAdminDashboardStats> {
    const params: string[] = [];
    if (fromDate) params.push(`fromDate=${encodeURIComponent(fromDate)}`);
    if (toDate) params.push(`toDate=${encodeURIComponent(toDate)}`);
    const query = params.length ? `?${params.join('&')}` : '';
    return this.session.request<SuperAdminDashboardStats>('GET', `/superadmin/dashboard-stats${query}`);
  }

  getModules(): Promise<ModuleOverview> {
    return this.session.request<ModuleOverview>('GET', '/superadmin/modules');
  }

  releaseModules(payload: ReleaseModulesPayload): Promise<ModuleOverview> {
    return this.session.request<ModuleOverview>('POST', '/superadmin/modules/release', payload);
  }

  getHospitals(): Promise<HospitalItem[]> {
    return this.session.request<HospitalItem[]>('GET', '/superadmin/hospitals');
  }

  getHospital(id: string): Promise<HospitalDetail> {
    return this.session.request<HospitalDetail>('GET', `/superadmin/hospitals/${id}`);
  }

  createHospital(payload: CreateHospitalPayload): Promise<HospitalDetail> {
    return this.session.request<HospitalDetail>('POST', '/superadmin/hospitals', payload);
  }

  updateHospital(id: string, payload: UpdateHospitalPayload): Promise<HospitalItem> {
    return this.session.request<HospitalItem>('PUT', `/superadmin/hospitals/${id}`, payload);
  }

  uploadOnboardingDocument(file: File, documentType: string): Promise<{ url?: string; fileUrl?: string; fileKey: string; fileName: string }> {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('documentType', documentType);
    return this.session.request<{ url?: string; fileUrl?: string; fileKey: string; fileName: string }>('POST', '/superadmin/hospitals/upload-document', fd);
  }

  reissueCredentials(id: string): Promise<ReissueCredentialsResult> {
    return this.session.request<ReissueCredentialsResult>('POST', `/superadmin/hospitals/${id}/reissue-credentials`);
  }

  toggleHospitalStatus(id: string): Promise<any> {
    return this.session.request<any>('PUT', `/superadmin/hospitals/${id}/toggle-status`);
  }

  getSubscriptionPlans(): Promise<SubscriptionPlanItem[]> {
    return this.session.request<SubscriptionPlanItem[]>('GET', '/superadmin/subscription-plans');
  }

  createSubscriptionPlan(payload: CreateSubscriptionPlanPayload): Promise<SubscriptionPlanItem> {
    return this.session.request<SubscriptionPlanItem>('POST', '/superadmin/subscription-plans', payload);
  }

  updateSubscriptionPlan(id: string, payload: UpdateSubscriptionPlanPayload): Promise<SubscriptionPlanItem> {
    return this.session.request<SubscriptionPlanItem>('PUT', `/superadmin/subscription-plans/${id}`, payload);
  }

  toggleSubscriptionPlanStatus(id: string): Promise<any> {
    return this.session.request<any>('PUT', `/superadmin/subscription-plans/${id}/toggle-status`);
  }

  getPlatformAdministrators(): Promise<PlatformAdminItem[]> {
    return this.session.request<PlatformAdminItem[]>('GET', '/superadmin/administrators');
  }

  createPlatformAdmin(payload: CreatePlatformAdminPayload): Promise<PlatformAdminItem> {
    return this.session.request<PlatformAdminItem>('POST', '/superadmin/administrators', payload);
  }

  updatePlatformAdmin(id: string, payload: UpdatePlatformAdminPayload): Promise<PlatformAdminItem> {
    return this.session.request<PlatformAdminItem>('PUT', `/superadmin/administrators/${id}`, payload);
  }

  togglePlatformAdminStatus(id: string): Promise<any> {
    return this.session.request<any>('PUT', `/superadmin/administrators/${id}/toggle-status`);
  }

  resetPlatformAdminCredentials(id: string): Promise<ReissueCredentialsResult> {
    return this.session.request<ReissueCredentialsResult>('POST', `/superadmin/administrators/${id}/reset-credentials`);
  }

  getHospitalSubscription(hospitalId: string): Promise<HospitalSubscriptionItem> {
    return this.session.request<HospitalSubscriptionItem>('GET', `/superadmin/hospitals/${hospitalId}/subscription`);
  }

  assignSubscription(hospitalId: string, payload: AssignSubscriptionPayload): Promise<HospitalSubscriptionItem> {
    return this.session.request<HospitalSubscriptionItem>('POST', `/superadmin/hospitals/${hospitalId}/subscription`, payload);
  }

  extendSubscriptionDate(hospitalId: string, payload: ExtendSubscriptionPayload): Promise<HospitalSubscriptionItem> {
    return this.session.request<HospitalSubscriptionItem>('PUT', `/superadmin/hospitals/${hospitalId}/subscription/extend`, payload);
  }

  getGlobalSubscriptionHistory(hospitalId?: string): Promise<SubscriptionHistoryItem[]> {
    const query = hospitalId ? `?hospitalId=${encodeURIComponent(hospitalId)}` : '';
    return this.session.request<SubscriptionHistoryItem[]>('GET', `/superadmin/subscriptions/history${query}`);
  }

  getAuditLogs(params?: { action?: string; hospitalId?: string; fromDate?: string; toDate?: string; limit?: number }): Promise<PlatformAuditItem[]> {
    const q = new URLSearchParams();
    if (params?.action) q.set('action', params.action);
    if (params?.hospitalId) q.set('hospitalId', params.hospitalId);
    if (params?.fromDate) q.set('fromDate', params.fromDate);
    if (params?.toDate) q.set('toDate', params.toDate);
    if (params?.limit) q.set('limit', String(params.limit));
    const qs = q.toString() ? `?${q.toString()}` : '';
    return this.session.request<PlatformAuditItem[]>('GET', `/superadmin/audits${qs}`);
  }

  uploadPlatformLogo(file: File): Promise<{ logoKey: string }> {
    const fd = new FormData();
    fd.append('file', file, file.name);
    return this.session.request<{ logoKey: string }>('POST', '/superadmin/settings/logo', fd);
  }

  getPlatformSettings(): Promise<PlatformSettingsItem> {
    return this.session.request<PlatformSettingsItem>('GET', '/superadmin/settings');
  }

  updatePlatformSettings(payload: PlatformSettingsItem): Promise<PlatformSettingsItem> {
    return this.session.request<PlatformSettingsItem>('PUT', '/superadmin/settings', payload);
  }

  getCreationsCatalog(): Promise<CreationsCatalog> {
    return this.session.request<CreationsCatalog>('GET', '/superadmin/creations/catalog');
  }

  getRoleTemplates(): Promise<CreationRole[]> {
    return this.session.request<CreationRole[]>('GET', '/superadmin/creations/role-templates');
  }

  saveRoleTemplate(id: string | null, body: SaveCreationRole): Promise<CreationRole> {
    return id
      ? this.session.request<CreationRole>('PUT', `/superadmin/creations/role-templates/${id}`, body)
      : this.session.request<CreationRole>('POST', '/superadmin/creations/role-templates', body);
  }

  deleteRoleTemplate(id: string): Promise<void> {
    return this.session.request<void>('DELETE', `/superadmin/creations/role-templates/${id}`);
  }

  applyRoleTemplate(id: string, hospitalIds: string[]): Promise<ApplyTemplateResult[]> {
    return this.session.request<ApplyTemplateResult[]>('POST', `/superadmin/creations/role-templates/${id}/apply`, { hospitalIds });
  }

  getCreationPlatformRoles(): Promise<CreationRole[]> {
    return this.session.request<CreationRole[]>('GET', '/superadmin/creations/platform-roles');
  }

  saveCreationPlatformRole(id: string | null, body: SaveCreationRole): Promise<CreationRole> {
    return id
      ? this.session.request<CreationRole>('PUT', `/superadmin/creations/platform-roles/${id}`, body)
      : this.session.request<CreationRole>('POST', '/superadmin/creations/platform-roles', body);
  }

  deleteCreationPlatformRole(id: string): Promise<void> {
    return this.session.request<void>('DELETE', `/superadmin/creations/platform-roles/${id}`);
  }

}
