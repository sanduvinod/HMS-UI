export interface EmployeeDto {
  id: string; employeeCode: string; firstName: string; lastName: string; gender: string; dob: string | null;
  department: string; designation: string; joiningDate: string; salary: number; phone: string; email: string | null;
  nationalId: string | null; panNumber: string | null; bankName: string | null; bankAccountNumber: string | null; bankIfsc: string | null;
  licenceFileKeys: string[]; bankDetailFileKeys?: string[]; isActive: boolean; createdAtUtc: string; userId: string | null; systemUsername: string | null;
  mustChangePassword: boolean; roles: string[]; generatedTemporaryPassword?: string | null; credentialsEmailed?: boolean;
}

export interface EmployeeRow {
  apiId: string;
  code: string;
  name: string;
  gender: string;
  dob: string | null;
  salary: number;
  department: string;
  role: string;
  joined: string;
  phone: string;
  email: string;
  aadhaar: string;
  pan: string;
  bankName: string;
  bankAccount: string;
  bankIfsc: string;
  licences: string[];
  bankDoc: string;
  active: boolean;
  createdAtUtc: string;
  userId: string | null;
  username: string;
  mustChangePassword: boolean;
  accessRoles: string[];
}

export function employeeFromDto(e: EmployeeDto): EmployeeRow {
  return {
    apiId: e.id, code: e.employeeCode, name: `${e.firstName} ${e.lastName}`.trim(), gender: e.gender, dob: e.dob, salary: e.salary,
    department: e.department, role: e.designation, joined: e.joiningDate, phone: e.phone, email: e.email || '',
    aadhaar: e.nationalId || '', pan: e.panNumber || '', bankName: e.bankName || '', bankAccount: e.bankAccountNumber || '',
    bankIfsc: e.bankIfsc || '', licences: e.licenceFileKeys || [], bankDoc: e.bankDetailFileKeys?.[0] ?? '', active: e.isActive, createdAtUtc: e.createdAtUtc,
    userId: e.userId, username: e.systemUsername || '', mustChangePassword: !!e.mustChangePassword, accessRoles: e.roles || [],
  };
}

export interface EmployeeFormValue {
  name: string; phone: string; email: string; department: string; role: string; joined: string;
  aadhaar: string; pan: string; bankName: string; bankAccount: string; bankIfsc: string; licences: string[]; bankDoc: string;
}

export function employeeRequest(v: EmployeeFormValue, previous?: EmployeeRow) {
  const blank = (s?: string) => (s && s.trim() ? s.trim() : null);
  const parts = v.name.trim().split(/\s+/);
  const lastName = parts.length > 1 ? parts.pop()! : '';
  return {
    firstName: parts.join(' '), lastName, gender: previous?.gender || 'Not specified', dob: previous?.dob ?? null,
    department: v.department, designation: v.role, joiningDate: v.joined || null, salary: previous?.salary ?? 0,
    phone: v.phone.trim(), email: blank(v.email), nationalId: blank(v.aadhaar), panNumber: blank(v.pan)?.toUpperCase() ?? null,
    bankName: blank(v.bankName), bankAccountNumber: blank(v.bankAccount), bankIfsc: blank(v.bankIfsc)?.toUpperCase() ?? null,
    licenceFileKeys: v.licences.filter(k => k.startsWith('h_')),
    bankDetailFileKeys: v.bankDoc && v.bankDoc.startsWith('h_') ? [v.bankDoc] : [],
  };
}

export interface IssuedLogin { name: string; username: string; temporaryPassword: string; emailedTo: string | null }

export type EmployeePeriod = 'all' | 'today' | 'week' | 'month' | 'year' | 'custom';

export interface EmployeeListFilter {
  search: string; status: string; department: string; period: EmployeePeriod; from: string; to: string;
  page: number; pageSize: number; sortField: string; sortOrder: number;
}

export interface EmployeeListResponse {
  items: EmployeeRow[]; totalCount: number; totalAll: number; periodCount: number;
  statusCounts: Record<string, number>; departments: string[]; page: number; pageSize: number;
}

export interface EmployeeHistoryEntry { atUtc: string; by: string; action: string; changes: { field: string; from: string; to: string }[] }
export interface EmployeeHistory { registeredAtUtc: string; registeredBy: string; entries: EmployeeHistoryEntry[] }

export interface EmployeeState {
  items: EmployeeRow[]; totalRecords: number; totalAll: number; periodCount: number; statusCounts: Record<string, number>;
  departments: string[]; loading: boolean; error: string | null; filters: EmployeeListFilter;
  current: EmployeeRow | null; currentLoading: boolean; currentError: string | null;
  history: EmployeeHistory | null; historyLoading: boolean; historyError: string | null;
  saving: boolean; saveSuccess: boolean; saveError: string | null;
  issued: IssuedLogin | null;
}

export const initialEmployeeFilters: EmployeeListFilter = {
  search: '', status: '', department: '', period: 'all', from: '', to: '', page: 1, pageSize: 10, sortField: 'added', sortOrder: -1,
};

export const initialEmployeeState: EmployeeState = {
  items: [], totalRecords: 0, totalAll: 0, periodCount: 0, statusCounts: {}, departments: [], loading: false, error: null,
  filters: initialEmployeeFilters, current: null, currentLoading: false, currentError: null,
  history: null, historyLoading: false, historyError: null, saving: false, saveSuccess: false, saveError: null, issued: null,
};
