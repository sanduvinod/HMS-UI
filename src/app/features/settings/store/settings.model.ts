import { HospitalProfileDto } from '../settings-api';

export type SettingsSlice = 'roles' | 'referrals' | 'authorities';

export interface PageFilter { search: string; department: string; kind: string; status: string; page: number; pageSize: number; sortField: string; sortOrder: number }

export const initialFilters = (sortField: string, sortOrder: number): PageFilter =>
  ({ search: '', department: '', kind: '', status: '', page: 1, pageSize: 10, sortField, sortOrder });

export interface PageSlice<T> { items: T[]; total: number; totalAll: number; counts: Record<string, number>; loading: boolean; error: string | null; filters: PageFilter }

export interface RoleRow {
  id: string; name: string; description: string | null; department: string | null; module: string | null; isActive: boolean; isSystem: boolean;
  version: number; userCount: number; permissionCount: number; permissions: string[];
}
export interface ReferralShares {
  opConsultationSharePercentage: number | null; opConsultationAmount: number | null; opHospitalSharePercentage: number | null; opHospitalAmount: number | null;
  ipConsultationSharePercentage: number | null; ipConsultationAmount: number | null; ipHospitalSharePercentage: number | null; ipHospitalAmount: number | null;
  opServicesSharePercentage: number | null; ipServicesSharePercentage: number | null; opRadiologySharePercentage: number | null; ipRadiologySharePercentage: number | null;
  opLaboratorySharePercentage: number | null; ipLaboratorySharePercentage: number | null; opPharmacySharePercentage: number | null; ipPharmacySharePercentage: number | null;
}
export interface ReferralRow extends ReferralShares {
  id: string; name: string; phone: string; kind: 'Amount' | 'Percentage'; value: number; notes: string; isActive: boolean;
  aadhaarNumber: string | null; panNumber: string | null; bankName: string | null; bankAccountNumber: string | null; bankIfsc: string | null;
  certificateFileKeys: string[]; bankDetailFileKeys: string[];
}
export interface AuthorityRow { id: string; name: string; email: string | null; percentage: number; description: string | null; isActive: boolean }

export interface PermissionInfo { code: string; module: string; name: string; description: string }

export interface PageResult<T> { items: T[]; total: number; totalAll: number; counts: Record<string, number>; page: number; pageSize: number }

export interface RoleForm {
  name: string; description: string; department: string; module: string; isActive: boolean; permissions: string[]; version: number | null;
  newDepartment: boolean;
}
export interface AuthorityForm { name: string; email: string | null; percentage: number; description: string | null; isActive: boolean }

export interface HistoryEntry { atUtc: string; by: string; action: string; changes: { field: string; from: string; to: string }[] }
export interface HistoryData { registeredAtUtc: string; registeredBy: string; entries: HistoryEntry[] }
export type HistoryKind = 'role' | 'referral' | 'authority' | 'hospital';
export interface HistoryTarget { kind: HistoryKind; id: string; title: string }

export interface SettingsState {
  roles: PageSlice<RoleRow>; referrals: PageSlice<ReferralRow>; authorities: PageSlice<AuthorityRow>;
  permissions: PermissionInfo[];
  profile: HospitalProfileDto | null; profileLoading: boolean;
  saving: boolean;
  historyTarget: HistoryTarget | null; history: HistoryData | null; historyLoading: boolean; historyError: string | null;
}

const slice = <T>(sortField: string, sortOrder: number): PageSlice<T> =>
  ({ items: [], total: 0, totalAll: 0, counts: {}, loading: false, error: null, filters: initialFilters(sortField, sortOrder) });

export const initialSettingsState: SettingsState = {
  roles: slice('name', 1), referrals: slice('created', -1), authorities: slice('name', 1),
  permissions: [], profile: null, profileLoading: false, saving: false,
  historyTarget: null, history: null, historyLoading: false, historyError: null,
};
