import { Injectable, inject } from '@angular/core';
import { ApiSession } from '../../core/services/api-session';

export type CareType = 'OP' | 'IP';
export type WorkspaceFilter = 'All' | 'OP' | 'IP' | 'Open' | 'Closed';

export interface WorkspaceMe { doctorId: string | null; doctorName: string | null; restricted: boolean; canOrderMedicines: boolean }
export interface WorkspaceKpis { totalAppointments: number; ipPatients: number; open: number; closed: number; treatedToday: number; pendingConsultations: number }
export interface WorkspaceOverview { scheduled: number; opWaiting: number; inConsultation: number; treated: number; pending: number; closed: number; ipNeedingAttention: number }
export interface WorkspaceDashboard { date: string; kpis: WorkspaceKpis; overview: WorkspaceOverview }

export interface WorkspaceVitals {
  recordedAtUtc: string; nurseName: string; temperatureC: number | null; pulseRate: number | null; respiratoryRate: number | null; systolicBp: number | null;
  diastolicBp: number | null; spo2: number | null; weightKg: number | null; heightCm: number | null; bloodSugar: number | null; notes: string | null; critical: boolean;
}
export interface WorkspaceRow {
  careType: CareType; patientId: string; patientName: string; uhid: string; ageYears: number | null; gender: string | null;
  appointmentId: string | null; appointmentNumber: string | null; appointmentTime: string | null; appointmentStatus: string | null;
  admissionId: string | null; admissionNumber: string | null; bed: string | null; doctorId: string; doctorName: string; nurseName: string | null;
  consultationStatus: 'None' | 'Draft' | 'Completed'; state: 'Open' | 'Closed'; priority: 'Urgent' | 'Attention' | 'Routine'; latestVitals: WorkspaceVitals | null;
}
export interface WorkspaceList { items: WorkspaceRow[]; total: number; page: number; pageSize: number; counts: Record<WorkspaceFilter, number> }

export interface ClinicalMedicine { name: string; dose: string | null; route: string | null; frequency: string | null; duration: string | null; instructions: string | null }
export interface Consultation {
  id: string; status: string; kind: string; chiefComplaint: string; history: string | null; allergies: string | null; examination: string | null; diagnosis: string; advice: string | null;
  followUpDate: string | null; medicines: ClinicalMedicine[]; finalizedAtUtc: string | null; finalizedBy: string | null; consultationDate: string;
}
export interface PreviousConsultation { id: string; consultationDate: string; doctorName: string; kind: string; status: string; chiefComplaint: string | null; diagnosis: string | null; advice: string | null; medicineCount: number }
export interface ResultLine { name: string; value: string | null; unit: string | null; range: string | null }
export interface DiagnosticRow {
  id: string; orderNumber: string; department: string; testName: string; status: string; priority: string; source: string | null; doctorName: string | null;
  createdAtUtc: string; releasedAtUtc: string | null; findings: string | null; impression: string | null; results: ResultLine[];
}
export interface PrescriptionRow {
  id: string; prescriptionNumber: string; prescriptionDate: string; doctorName: string; status: string;
  items: { medicineName: string; dose: string | null; route: string | null; frequency: string | null; duration: string | null; quantity: number; instructions: string | null }[];
}
export interface ServiceLine { source: string; category: string; name: string; quantity: number; total: number; at: string; paid: boolean }
export interface NursingNote { kind: string; text: string; nurseName: string; recordedAtUtc: string }
export interface WorkspacePatient {
  id: string; uhid: string; fullName: string; dob: string | null; ageYears: number | null; gender: string | null; bloodGroup: string | null; phone: string | null;
  email: string | null; address: string | null; emergencyContact: string | null;
}
export interface WorkspaceRecord {
  patient: WorkspacePatient; encounter: WorkspaceRow; admissionReason: string | null; consultation: Consultation | null; latestVitals: WorkspaceVitals | null;
  vitalsHistory: WorkspaceVitals[]; nursingNotes: NursingNote[]; previousConsultations: PreviousConsultation[]; diagnosticOrders: DiagnosticRow[];
  prescriptions: PrescriptionRow[]; services: ServiceLine[]; canOrder: boolean; canStart: boolean; canClose: boolean;
}
export interface EncounterRef { patientId: string; appointmentId: string | null; admissionId: string | null }
export interface CatalogItem { id: string; name: string; category: string; price: number }
export interface MedicineHit { name: string; form: string; unitPrice: number }
export interface OrderMedicine { medicineName: string; dose: string; form: string; route: string; frequency: string; duration: string; quantity: number; instructions: string }
export interface OrderLine { kind: string; name: string; quantity: number; status: string; reference: string | null }
export interface OrderResult {
  batchId: string; requestKey: string; consultationId: string; replayed: boolean; careType: CareType; invoiceNumber: string | null; prescriptionNumber: string | null;
  heldForPayment: number; lines: OrderLine[];
}
export interface SubmitOrders extends EncounterRef {
  requestKey: string; services: { serviceId: string; quantity: number }[]; medicines: OrderMedicine[]; priority: 'Routine' | 'Urgent'; allowRepeat: boolean;
}
export interface SaveConsultationBody {
  chiefComplaint: string; history: string | null; allergies: string | null; examination: string | null; diagnosis: string | null; advice: string | null; followUpDate: string | null;
  bloodPressureSystolic: number | null; bloodPressureDiastolic: number | null; pulseRate: number | null; bodyTemperature: number | null; respiratoryRate: number | null;
  oxygenSaturation: number | null; weightKg: number | null; heightCm: number | null; bmi: number | null; isAdmittedToIp: boolean;
}

@Injectable({ providedIn: 'root' })
export class DoctorWorkspaceApi {
  private readonly api = inject(ApiSession);
  private readonly base = '/doctor-workspace';

  private qs(o: object): string {
    const p = Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`);
    return p.length ? '?' + p.join('&') : '';
  }

  me() { return this.api.request<WorkspaceMe>('GET', `${this.base}/me`); }
  dashboard(doctorId?: string) { return this.api.request<WorkspaceDashboard>('GET', `${this.base}/dashboard` + this.qs({ doctorId })); }
  patients(q: { filter?: WorkspaceFilter; search?: string; doctorId?: string; page?: number; pageSize?: number }) {
    return this.api.request<WorkspaceList>('GET', `${this.base}/patients` + this.qs(q));
  }
  record(ref: EncounterRef) { return this.api.request<WorkspaceRecord>('POST', `${this.base}/record`, ref); }
  start(ref: EncounterRef) { return this.api.request<WorkspaceRecord>('POST', `${this.base}/start`, ref); }
  complete(ref: EncounterRef) { return this.api.request<WorkspaceRecord>('POST', `${this.base}/complete`, ref); }
  close(ref: EncounterRef) { return this.api.request<WorkspaceRecord>('POST', `${this.base}/close`, ref); }
  saveConsultation(ref: EncounterRef, consultation: SaveConsultationBody) { return this.api.request<Consultation>('PUT', `${this.base}/consultation`, { ...ref, consultation }); }
  categories() { return this.api.request<string[]>('GET', `${this.base}/catalog/categories`); }
  catalog(q: string, category?: string) { return this.api.request<CatalogItem[]>('GET', `${this.base}/catalog` + this.qs({ q, category })); }
  medicines(q: string) { return this.api.request<MedicineHit[]>('GET', `${this.base}/medicines` + this.qs({ q })); }
  orders(body: SubmitOrders) { return this.api.request<OrderResult>('POST', `${this.base}/orders`, body); }
}
