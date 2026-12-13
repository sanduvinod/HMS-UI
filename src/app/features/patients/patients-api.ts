import { ApiSession, errorMessage, ui } from '../../core/services/api-session';
import { activityCenter } from '../../core/services/activity-center';
import { DEFAULT_PAGE_SIZE, LazyStoreLoader, ListQueryParams, buildQueryPath, unwrapListResponse } from '../../shared/api-format';
import { Patient, PatientStore } from './patient-store';

interface PatientDto {
  id: string; uhid: string; fullName: string; dob: string | null; age?: number | null; title: string; gender: string; bloodGroup: string | null; phone: string;
  email: string | null; nationalId: string | null; occupation: string | null; registrationId: string | null; registrationName: string | null; registrationPhone: string | null;
  addressLine1: string | null; city: string | null; postalCode: string | null;
  emergencyContactName: string | null; emergencyContactPhone: string | null; registeredDate: string;
}

function patientFromDto(d: PatientDto): Patient {
  return {
    apiId: d.id,
    id: (d.uhid && d.uhid.trim()) ? d.uhid.trim() : (d.id || ('pat-' + Math.random().toString(36).substring(2, 9))),
    name: d.fullName, dob: d.dob || '', age: d.age ?? null, title: d.title || '', sex: d.gender || '', phone: d.phone, city: d.city || '',
    address: d.addressLine1 || '', emergencyName: d.emergencyContactName || '', emergencyPhone: d.emergencyContactPhone || '',
    registered: d.registeredDate, aadhaar: d.nationalId || '', email: d.email || '', occupation: d.occupation || '',
    registrationId: d.registrationId || '', registrationName: d.registrationName || '', registrationPhone: d.registrationPhone || '', postalCode: d.postalCode || '',
  };
}

function patientRequest(p: Patient) {
  const blank = (v?: string) => (v && v.trim() ? v.trim() : null);
  return {
    fullName: p.name.trim(), dob: p.dob || null, age: p.dob ? null : (p.age ?? null), clearDob: !p.dob, title: p.title, gender: p.sex || null, phone: p.phone.replace(/\s/g, ''),
    email: blank(p.email), nationalId: blank(p.aadhaar), occupation: blank(p.occupation), registrationId: blank(p.registrationId), registrationName: blank(p.registrationName), registrationPhone: blank(p.registrationName ? p.registrationPhone : ''),
    addressLine1: blank(p.address), city: blank(p.city), postalCode: blank(p.postalCode),
    emergencyContactName: blank(p.emergencyName), emergencyContactPhone: blank(p.emergencyPhone)?.replace(/\s/g, '') ?? null,
  };
}

export class ApiPatientStore extends PatientStore {
  private rows: Patient[] = [];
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

  override list(): Patient[] {
    if (this.api.ready && !this.loader.isLoaded) void this.loader.ensure();
    return this.rows;
  }
  override replaceAll(items: Patient[]): void { this.rows = items; }

  load(params?: ListQueryParams): Promise<void> {
    this.ready = this.loader.load(params);
    return this.ready;
  }

  private async fetchPage(params?: ListQueryParams) {
    if (!this.api.can('patients.read')) { this.rows = []; this.totalCount = 0; return; }
    const page = params?.page ?? this.page;
    const pageSize = params?.pageSize ?? this.pageSize;
    try {
      const path = buildQueryPath('/patients', { ...params });
      const res = unwrapListResponse<PatientDto>(await this.api.request<unknown>('GET', path), page, pageSize);
      this.rows = res.items.map(patientFromDto);
      this.totalCount = res.totalCount;
      this.page = res.page;
      this.pageSize = res.pageSize;
    } catch (e) {
      ui.toast('Patients could not be loaded: ' + errorMessage(e));
    }
    ui.redraw();
  }

  override save(p: Patient): void {
    const existing = this.rows.find(x => x.id === p.id);
    const previous = [...this.rows];
    const draft: Patient = { ...p, apiId: existing?.apiId };
    this.rows = existing ? this.rows.map(x => (x.id === p.id ? draft : x)) : [draft, ...this.rows];
    const call = existing?.apiId
      ? this.api.request<PatientDto>('PUT', '/patients/' + existing.apiId, patientRequest(p))
      : this.api.request<PatientDto>('POST', '/patients', patientRequest(p));
    call.then(saved => {
      const record = patientFromDto(saved);
      this.rows = this.rows.map(x => (x === draft ? record : x));
      if (!existing) activityCenter.push('Patients', record.name + ' registered as ' + record.id + '.');
    }).catch(e => {
      this.rows = previous;
      ui.toast((existing ? 'Changes to ' : 'Registration of ') + p.name + ' were not saved: ' + errorMessage(e));
    }).finally(() => ui.redraw());
  }

  apiIdFor(visibleId: string) { return this.rows.find(p => p.id === visibleId)?.apiId; }
  visibleIdFor(apiId: string) { return this.rows.find(p => p.apiId === apiId)?.id ?? apiId; }
}
