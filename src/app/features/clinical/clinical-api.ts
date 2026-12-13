import { ApiSession, errorMessage, ui } from '../../core/services/api-session';
import { DEFAULT_PAGE_SIZE, LazyStoreLoader, ListQueryParams, buildQueryPath, recentDateWindow, unwrapListResponse } from '../../shared/api-format';
import type { ApiDoctorSync } from '../settings/doctors-api';
import type { ApiPatientStore } from '../patients/patients-api';
import type { ApiInpatientStore } from '../inpatient/inpatient-api';
import { ClinicalRecord, ClinicalStore } from './clinical-store';

interface ClinicalMedicineDto { name: string; dose: string; route: string; frequency: string; duration: string; instructions: string }
export interface ConsultationDto {
  id: string; patientId: string; patientName: string; doctorId: string; doctorName: string; consultationDate: string; createdAtUtc?: string;
  chiefComplaint: string; history: string | null; allergies: string | null; examination: string | null; diagnosis: string; advice: string | null;
  followUpDate: string | null; status: string; kind: string; admissionId: string | null; hospitalCourse: string | null; dischargeCondition: string | null;
  medicines: ClinicalMedicineDto[]; finalizedAtUtc: string | null; finalizedBy: string | null;
}

/**
 * Consultation notes and discharge summaries from the API. Drafts are saved with "Save draft" and
 * when finalizing; the server checks completeness and locks finalized records.
 */
export class ApiClinicalStore extends ClinicalStore {
  private list: ClinicalRecord[] = [];
  totalCount = 0;
  page = 1;
  pageSize = DEFAULT_PAGE_SIZE;
  private readonly loader: LazyStoreLoader<ListQueryParams>;

  constructor(private api: ApiSession, private patients: ApiPatientStore, private doctors: ApiDoctorSync, private inpatient: ApiInpatientStore) {
    super();
    this.loader = new LazyStoreLoader(
      cb => api.onSignedIn(cb),
      params => this.fetchPage(params),
      () => { this.list = []; this.totalCount = 0; this.page = 1; },
    );
  }

  /** Records created or opened on this screen. The list itself is a server page held by the NgRx clinical store. */
  override get records(): ClinicalRecord[] { return this.list ?? []; }
  override recordFromDto(r: unknown): ClinicalRecord { return this.fromDto(r as ConsultationDto); }
  override set records(v: ClinicalRecord[]) { this.list = v; }

  load(params?: ListQueryParams): Promise<void> {
    return this.loader.load(params);
  }

  private async fetchPage(params?: ListQueryParams) {
    if (!this.api.can('consultations.read')) { this.list = []; this.totalCount = 0; return; }
    await Promise.all([this.patients.ready, this.doctors.ready]);
    const page = params?.page ?? this.page;
    const pageSize = params?.pageSize ?? this.pageSize;
    const window = params?.from || params?.to || params?.date ? {} : recentDateWindow(30);
    try {
      const path = buildQueryPath('/clinical/consultations', { page, pageSize, ...window, ...params });
      const res = unwrapListResponse<ConsultationDto>(await this.api.request<unknown>('GET', path), page, pageSize);
      this.list = res.items.map(c => this.fromDto(c));
      this.totalCount = res.totalCount;
      this.page = res.page;
      this.pageSize = res.pageSize;
    } catch (e) {
      ui.toast('Clinical records could not be loaded: ' + errorMessage(e));
    }
    ui.redraw();
  }

  private fromDto(c: ConsultationDto): ClinicalRecord {
    const visibleId = this.patients.visibleIdFor(c.patientId);
    const patient = this.patients.list().find(p => p.id === visibleId)
      ?? { id: visibleId, name: c.patientName, dob: '', sex: '', title: '', phone: '', city: '', address: '', emergencyName: '', emergencyPhone: '', registered: '' };
    const admission = this.inpatient.admissions.find(a => (a as { apiId?: string }).apiId === c.admissionId);
    return {
      apiId: c.id, id: (c.kind === 'Discharge summary' ? 'DS-' : 'CN-') + c.id.slice(0, 8).toUpperCase(),
      kind: c.kind === 'Discharge summary' ? 'Discharge summary' : 'Consultation', patient: { ...patient }, doctor: c.doctorName,
      date: c.consultationDate, admissionId: admission?.id || '', complaint: c.chiefComplaint, history: c.history || '', allergies: c.allergies || '',
      examination: c.examination || '', diagnosis: c.diagnosis, course: c.hospitalCourse || '', condition: c.dischargeCondition || '',
      advice: c.advice || '', followUp: c.followUpDate || '', medicines: c.medicines.map(m => ({ ...m })),
      status: c.status === 'Finalized' ? 'Finalized' : 'Draft', reviewed: c.status === 'Finalized',
      finalizedAt: c.finalizedAtUtc ? new Date(c.finalizedAtUtc).toLocaleString('en-IN') : '', finalizedBy: c.finalizedBy || '',
    };
  }

  private body(r: ClinicalRecord, status: 'Draft' | 'Finalized') {
    const doctor = this.doctors.list.find(d => d.name === r.doctor);
    const admission = this.inpatient.admissions.find(a => a.id === r.admissionId) as { apiId?: string } | undefined;
    return {
      kind: r.kind, admissionId: admission?.apiId ?? null, patientId: this.patients.apiIdFor(r.patient.id), doctorId: doctor?.apiId, status,
      chiefComplaint: r.complaint, history: r.history, allergies: r.allergies, examination: r.examination, diagnosis: r.diagnosis,
      hospitalCourse: r.course, dischargeCondition: r.condition, advice: r.advice, followUpDate: r.followUp || null, medicines: r.medicines,
    };
  }

  private settle(r: ClinicalRecord, what: string, call: Promise<ConsultationDto>, onFail: () => void) {
    call.then(saved => {
      const fresh = this.fromDto(saved);
      Object.assign(r, fresh);
    }).catch(e => { onFail(); ui.toast(what + ' was not saved: ' + errorMessage(e)); })
      .finally(() => { ui.redraw(); this.changed.next(); });
  }

  override created(r: ClinicalRecord): void {
    this.settle(r, 'The new record', this.api.request<ConsultationDto>('POST', '/clinical/consultations', this.body(r, 'Draft')),
      () => { this.list = this.list.filter(x => x !== r); r.id = 'Not saved'; });
  }

  override saved(r: ClinicalRecord): void {
    if (!r.apiId) return;
    this.settle(r, 'The draft', this.api.request<ConsultationDto>('PUT', '/clinical/consultations/' + r.apiId, this.body(r, 'Draft')), () => {});
  }

  override finalized(r: ClinicalRecord): void {
    if (!r.apiId) return;
    this.settle(r, 'Finalizing', this.api.request<ConsultationDto>('PUT', '/clinical/consultations/' + r.apiId, this.body(r, 'Finalized')),
      () => { this.changed.next(); });
  }
}
