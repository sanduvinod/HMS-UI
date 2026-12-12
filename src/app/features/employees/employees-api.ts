import { ApiSession, errorMessage, ui } from '../../core/services/api-session';
import { DEFAULT_PAGE_SIZE, LazyStoreLoader, ListQueryParams, buildQueryPath, unwrapListResponse } from '../../shared/api-format';
import { Employee, EmployeeStore } from './employee-store';

interface EmployeeDto {
  id: string; employeeCode: string; firstName: string; lastName: string; gender: string; department: string; designation: string;
  joiningDate: string; phone: string; email: string | null; nationalId: string | null; panNumber: string | null; bankName: string | null;
  bankAccountNumber: string | null; bankIfsc: string | null; licenceFileKeys: string[]; bankDetailFileKeys?: string[]; isActive: boolean;
  salary: number; dob: string | null; userId?: string | null; systemUsername?: string | null; mustChangePassword?: boolean;
  generatedTemporaryPassword?: string | null; credentialsEmailed?: boolean;
}

export const issuedTemporaryPasswords = new Map<string, string>();

export type ApiEmployee = Employee & { apiId?: string; gender?: string; salary?: number; dob?: string | null; userId?: string | null };
export type { EmployeeDto };

function employeeFromDto(e: EmployeeDto): ApiEmployee {
  return {
    apiId: e.id, id: e.employeeCode, name: (e.firstName + ' ' + e.lastName).trim(), phone: e.phone, email: e.email || '',
    department: e.department, role: e.designation, joined: e.joiningDate, active: e.isActive, statusReason: '',
    aadhaar: e.nationalId || '', pan: e.panNumber || '', bankName: e.bankName || '',
    bankAccount: e.bankAccountNumber || '', bankIfsc: e.bankIfsc || '', licences: e.licenceFileKeys || [], bankDoc: e.bankDetailFileKeys?.[0] ?? '',
    gender: e.gender, salary: e.salary, dob: e.dob, userId: e.userId ?? null,
    username: e.systemUsername || '', mustChangePassword: !!e.mustChangePassword,
  };
}

export function employeeRequest(e: ApiEmployee) {
  const blank = (v?: string) => (v && v.trim() ? v.trim() : null);
  const parts = e.name.trim().split(/\s+/);
  const lastName = parts.length > 1 ? parts.pop()! : '';
  return {
    firstName: parts.join(' '), lastName, gender: e.gender || 'Not specified', dob: e.dob ?? null,
    department: e.department, designation: e.role, joiningDate: e.joined || null, salary: e.salary ?? 0,
    phone: e.phone.trim(), email: blank(e.email), nationalId: blank(e.aadhaar), panNumber: blank(e.pan)?.toUpperCase() ?? null,
    bankName: blank(e.bankName), bankAccountNumber: blank(e.bankAccount), bankIfsc: blank(e.bankIfsc)?.toUpperCase() ?? null,
    licenceFileKeys: (e.licences || []).filter(k => k.startsWith('h_')),
    bankDetailFileKeys: e.bankDoc && e.bankDoc.startsWith('h_') ? [e.bankDoc] : [],
  };
}

export class ApiEmployeeStore extends EmployeeStore {
  private rows: ApiEmployee[] = [];
  totalCount = 0;
  page = 1;
  pageSize = DEFAULT_PAGE_SIZE;
  ready: Promise<void> = Promise.resolve();
  private readonly loader: LazyStoreLoader<ListQueryParams>;

  constructor(private api: ApiSession) {
    super();
    this.loader = new LazyStoreLoader(
      cb => api.onSignedIn(cb),
      params => this.fetchPage(params),
      () => { this.rows = []; this.totalCount = 0; this.page = 1; this.ready = Promise.resolve(); },
    );
  }

  override get employees(): Employee[] {
    if (this.api.ready && !this.loader.isLoaded) void this.loader.ensure();
    return this.rows;
  }
  override set employees(items: Employee[]) {
    const previous = this.rows;
    this.rows = items as ApiEmployee[];
    if (!previous) return;
    for (const item of this.rows) {
      const known = item.apiId ? previous.find(p => p.apiId === item.apiId) : undefined;
      if (!item.apiId) this.create(item, previous);
      else if (known && known !== item) this.update(item, previous);
    }
  }

  load(params?: ListQueryParams): Promise<void> {
    this.ready = this.loader.load(params);
    return this.ready;
  }

  private async fetchPage(params?: ListQueryParams) {
    if (!this.api.can('employees.read')) { this.rows = []; this.totalCount = 0; return; }
    const page = params?.page ?? this.page;
    const pageSize = params?.pageSize ?? this.pageSize;
    try {
      const path = buildQueryPath('/employees', { page, pageSize, ...params });
      const res = unwrapListResponse<EmployeeDto>(await this.api.request<unknown>('GET', path), page, pageSize);
      this.rows = res.items.map(employeeFromDto);
      this.totalCount = res.totalCount;
      this.page = res.page;
      this.pageSize = res.pageSize;
    } catch (e) {
      ui.toast('Staff could not be loaded: ' + errorMessage(e));
    }
    ui.redraw();
  }

  private create(item: ApiEmployee, previous: ApiEmployee[]) {
    this.api.request<EmployeeDto>('POST', '/employees', { ...employeeRequest(item), createLoginUser: false })
      .then(saved => { const fresh = employeeFromDto(saved); this.rows = this.rows.map(r => (r === item ? fresh : r)); })
      .catch(e => { this.rows = previous; ui.toast(item.name + ' was not added: ' + errorMessage(e)); })
      .finally(() => ui.redraw());
  }

  private update(item: ApiEmployee, previous: ApiEmployee[]) {
    this.api.request<unknown>('PUT', '/employees/' + item.apiId, employeeRequest(item))
      .then(() => this.load())
      .catch(e => { this.rows = previous; ui.toast('Changes to ' + item.name + ' were not saved: ' + errorMessage(e)); ui.redraw(); });
  }

  override statusChanged(item: Employee): void {
    const row = item as ApiEmployee;
    if (!row.apiId) return;
    this.api.request<unknown>('PUT', '/employees/' + row.apiId + '/toggle-status?reason=' + encodeURIComponent(row.statusReason))
      .then(() => ui.redraw())
      .catch(e => { row.active = !row.active; ui.toast(row.name + ' status was not changed: ' + errorMessage(e)); ui.redraw(); });
  }
}
