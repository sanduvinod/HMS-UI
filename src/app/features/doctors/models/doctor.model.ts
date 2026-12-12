/** Optional share configuration. Null means not configured. Names match the API. */
export const SHARE_KEYS = [
  'opConsultationDoctorAmount', 'opConsultationHospitalAmount', 'ipConsultationDoctorAmount', 'ipConsultationHospitalAmount',
  'opServicesSharePercentage', 'ipServicesSharePercentage', 'opRadiologySharePercentage', 'ipRadiologySharePercentage',
  'opLaboratorySharePercentage', 'ipLaboratorySharePercentage', 'opPharmacySharePercentage', 'ipPharmacySharePercentage',
] as const;
export type DoctorShares = { [K in typeof SHARE_KEYS[number]]: number | null };

export function sharesFrom(d: Partial<DoctorShares>): DoctorShares {
  return Object.fromEntries(SHARE_KEYS.map(k => [k, d[k] ?? null])) as DoctorShares;
}

export interface DoctorDto extends Partial<DoctorShares> {
  id: string; doctorCode: string; fullName: string; phone: string; email: string | null; specialization: string; qualification: string;
  medicalCouncilRegNo: string; slotDurationMinutes: number; isActive: boolean; createdAtUtc: string;
  currentOpConsultationFee: number; currentIpVisitFee: number; currentEmergencyFee: number;
  currentHospitalOpSharePercentage: number; currentHospitalIpSharePercentage: number;
  currentHospitalDiagnosticSharePercentage: number; currentHospitalPharmacySharePercentage: number;
  nationalId: string | null; panNumber: string | null; bankName: string | null; bankAccountNumber: string | null; bankIfsc: string | null;
  licenceFileKeys: string[]; certificateFileKeys?: string[]; bankDetailFileKeys?: string[];
}

export interface DoctorRow {
  apiId: string;
  code: string;
  name: string;
  phone: string;
  email: string;
  specialty: string;
  qualification: string;
  regNo: string;
  minutes: number;
  active: boolean;
  createdAtUtc: string;
  opFee: number;
  ipFee: number;
  emergencyFee: number;
  opShare: number;
  ipShare: number;
  diagnosticShare: number;
  pharmacyShare: number;
  aadhaar: string;
  pan: string;
  bankName: string;
  bankAccount: string;
  bankIfsc: string;
  licences: string[];
  certificates: string[];
  bankDocs: string[];
  shares: DoctorShares;
}

export function doctorFromDto(d: DoctorDto): DoctorRow {
  return {
    apiId: d.id, code: d.doctorCode, name: d.fullName, phone: d.phone || '', email: d.email || '', specialty: d.specialization,
    qualification: d.qualification || '', regNo: d.medicalCouncilRegNo || '', minutes: d.slotDurationMinutes || 20,
    active: d.isActive, createdAtUtc: d.createdAtUtc,
    opFee: d.currentOpConsultationFee, ipFee: d.currentIpVisitFee, emergencyFee: d.currentEmergencyFee,
    opShare: 100 - d.currentHospitalOpSharePercentage, ipShare: 100 - d.currentHospitalIpSharePercentage,
    diagnosticShare: 100 - d.currentHospitalDiagnosticSharePercentage, pharmacyShare: 100 - d.currentHospitalPharmacySharePercentage,
    aadhaar: d.nationalId || '', pan: d.panNumber || '', bankName: d.bankName || '', bankAccount: d.bankAccountNumber || '',
    bankIfsc: d.bankIfsc || '', licences: d.licenceFileKeys || [],
    certificates: d.certificateFileKeys || [], bankDocs: d.bankDetailFileKeys || [], shares: sharesFrom(d),
  };
}

export interface DoctorFormValue {
  name: string; specialty: string; qualification: string; regNo: string; opFee: number; ipFee: number; opShare: number; ipShare: number;
  aadhaar: string; pan: string; bankName: string; bankAccount: string; bankIfsc: string; active: boolean; licences: string[];
  certificates: string[]; bankDocs: string[]; shares: DoctorShares;
}

export function doctorRequest(v: DoctorFormValue, previous?: DoctorRow) {
  const schedules = [0, 1, 2, 3, 4, 5, 6].map(day => ({ dayOfWeek: day, startTime: '00:00', endTime: '23:59', maxTokens: 30 }));
  return {
    firstName: v.name.trim(), lastName: '', specialization: v.specialty.trim(),
    qualification: v.qualification.trim(), medicalCouncilRegNo: v.regNo.trim(),
    slotDurationMinutes: previous?.minutes || 20, isActive: v.active, schedules,
    opConsultationFee: v.opFee, ipVisitFee: v.ipFee, emergencyFee: previous?.emergencyFee ?? 0,
    hospitalOpSharePercentage: 100 - v.opShare, hospitalIpSharePercentage: 100 - v.ipShare,
    hospitalDiagnosticSharePercentage: 100 - (previous?.diagnosticShare ?? 0), hospitalPharmacySharePercentage: 100 - (previous?.pharmacyShare ?? 0),
    nationalId: v.aadhaar.trim(), panNumber: v.pan.trim().toUpperCase(), bankName: v.bankName.trim(),
    bankAccountNumber: v.bankAccount.trim(), bankIfsc: v.bankIfsc.trim().toUpperCase(), licenceFileKeys: v.licences,
    certificateFileKeys: v.certificates, bankDetailFileKeys: v.bankDocs, ...v.shares,
  };
}

export type DoctorPeriod = 'all' | 'today' | 'week' | 'month' | 'year' | 'custom';

export interface DoctorListFilter {
  search: string;
  status: string;
  specialty: string;
  period: DoctorPeriod;
  from: string;
  to: string;
  page: number;
  pageSize: number;
  sortField: string;
  sortOrder: number;
}

export interface DoctorListResponse {
  items: DoctorRow[];
  totalCount: number;
  totalAll: number;
  periodCount: number;
  statusCounts: Record<string, number>;
  specializations: string[];
  page: number;
  pageSize: number;
}

export interface DoctorHistoryEntry { atUtc: string; by: string; action: string; changes: { field: string; from: string; to: string }[] }
export interface DoctorHistory { registeredAtUtc: string; registeredBy: string; entries: DoctorHistoryEntry[] }

export interface DoctorState {
  items: DoctorRow[];
  totalRecords: number;
  totalAll: number;
  periodCount: number;
  statusCounts: Record<string, number>;
  specializations: string[];
  loading: boolean;
  error: string | null;
  filters: DoctorListFilter;
  current: DoctorRow | null;
  currentLoading: boolean;
  currentError: string | null;
  history: DoctorHistory | null;
  historyLoading: boolean;
  historyError: string | null;
  saving: boolean;
  saveSuccess: boolean;
  saveError: string | null;
}

export const initialDoctorFilters: DoctorListFilter = {
  search: '', status: '', specialty: '', period: 'all', from: '', to: '', page: 1, pageSize: 10, sortField: 'added', sortOrder: -1,
};

export const initialDoctorState: DoctorState = {
  items: [], totalRecords: 0, totalAll: 0, periodCount: 0, statusCounts: {}, specializations: [], loading: false, error: null,
  filters: initialDoctorFilters, current: null, currentLoading: false, currentError: null,
  history: null, historyLoading: false, historyError: null, saving: false, saveSuccess: false, saveError: null,
};
