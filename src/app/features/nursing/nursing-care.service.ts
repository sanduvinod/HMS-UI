import { Injectable, inject } from '@angular/core';
import { ApiSession } from '../../core/services/api-session';

export type PatientType = 'OP' | 'IP';
export type ServiceGroup = 'General' | 'Laboratory' | 'Radiology' | 'Pharmacy';

export interface NursingKpis {
  assigned: number; op: number; ip: number; pendingVitals: number; completedVitals: number; servicesToday: number; labOpen: number; radiologyOpen: number;
}
export interface FloorOverview {
  id: string; name: string; servesOutpatients: boolean; nurseEmployeeId: string | null; nurseName: string | null; ipPatients: number; opPatients: number; pendingVitals: number;
}
export interface NursingPatient {
  key: string; patientId: string; patientName: string; uhid: string | null; age: number | null; gender: string | null; type: PatientType;
  admissionId: string | null; appointmentId: string | null; invoiceId: string | null; reference: string; floor: string | null; floorId: string | null;
  location: string; doctorName: string | null; status: string; nurseName: string | null; nurseEmployeeId: string | null; nurseSource: string;
  vitalsStatus: 'Pending' | 'Done'; lastVitalsAtUtc: string | null; openLab: number; openRadiology: number;
}
export interface NursingBoard {
  kpis: NursingKpis; floors: FloorOverview[]; items: NursingPatient[]; totalCount: number; page: number; pageSize: number;
  scope: { restricted: boolean; employeeId: string | null; employeeName: string | null; floors: string[] };
}
export interface NursingBoardQuery { type?: string; floorId?: string; vitals?: string; search?: string; page?: number; pageSize?: number }

export interface Vital {
  id: string; patientId: string; patientName: string; patientType: PatientType; floorName: string | null; nurseEmployeeId: string; nurseName: string; recordedAtUtc: string;
  temperatureC: number | null; pulseRate: number | null; respiratoryRate: number | null; systolicBp: number | null; diastolicBp: number | null;
  spo2: number | null; weightKg: number | null; heightCm: number | null; bloodSugar: number | null; notes: string | null;
}
export interface Encounter { patientType: PatientType; admissionId: string | null; appointmentId: string | null }
export interface RecordVitals extends Encounter {
  nurseEmployeeId: string | null; temperatureC: number | null; pulseRate: number | null; respiratoryRate: number | null; systolicBp: number | null; diastolicBp: number | null;
  spo2: number | null; weightKg: number | null; heightCm: number | null; bloodSugar: number | null; notes: string | null;
}
export interface ServiceOption { id: string; name: string; category: string; group: ServiceGroup; price: number }
export interface ServiceRequest {
  id: string; patientId: string; patientType: PatientType; invoiceId: string | null; admissionId: string | null; category: string; group: ServiceGroup; serviceName: string;
  quantity: number; unitPrice: number; total: number; nurseName: string; note: string | null; createdAtUtc: string; orders: { orderNumber: string; department: string; status: string }[];
}
export interface NurseOption { employeeId: string; name: string; designation: string; onDutyFloor: string | null }
interface Page<T> { items: T[]; totalCount: number; page: number; pageSize: number }

@Injectable({ providedIn: 'root' })
export class NursingCare {
  private readonly api = inject(ApiSession);

  private qs(o: object): string {
    const p = Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`);
    return p.length ? '?' + p.join('&') : '';
  }

  board(q: NursingBoardQuery) { return this.api.request<NursingBoard>('GET', '/nursing/board' + this.qs(q)); }
  nurses() { return this.api.request<NurseOption[]>('GET', '/floors/nurses'); }
  vitals(q: { patientId?: string; page?: number; pageSize?: number }) { return this.api.request<Page<Vital>>('GET', '/nursing/vitals' + this.qs(q)); }
  recordVitals(body: RecordVitals) { return this.api.request<Vital>('POST', '/nursing/vitals', body); }
  assignVitals(body: Encounter & { nurseEmployeeId: string; note: string | null }) { return this.api.request<unknown>('POST', '/nursing/vitals/assign', body); }
  catalog() { return this.api.request<ServiceOption[]>('GET', '/nursing/services/catalog'); }
  serviceRequests(q: { patientId?: string; page?: number; pageSize?: number }) { return this.api.request<Page<ServiceRequest>>('GET', '/nursing/services' + this.qs(q)); }
  addServices(body: Encounter & { requestKey: string; nurseEmployeeId: string | null; note: string | null; allowRepeat: boolean; items: { serviceId: string; quantity: number }[] }) {
    return this.api.request<ServiceRequest[]>('POST', '/nursing/services', body);
  }
}
