import { ApiSession, errorMessage, ui } from '../../core/services/api-session';
import { Doctor, HospitalConfig } from '../../core/services/hospital-config';

interface DoctorScheduleDto { dayOfWeek: number; startTime: string; endTime: string; maxTokens: number; roomNumber: string | null }
interface DoctorDto {
  id: string; doctorCode: string; fullName: string; phone: string; email: string | null; specialization: string; qualification: string;
  medicalCouncilRegNo: string; slotDurationMinutes: number; isActive: boolean;
  currentOpConsultationFee: number; currentIpVisitFee: number; currentEmergencyFee: number;
  currentHospitalOpSharePercentage: number; currentHospitalIpSharePercentage: number;
  currentHospitalDiagnosticSharePercentage: number; currentHospitalPharmacySharePercentage: number;
  schedules: DoctorScheduleDto[];
  nationalId: string | null; panNumber: string | null; bankName: string | null; bankAccountNumber: string | null; bankIfsc: string | null; licenceFileKeys: string[];
}

const hhmm = (t: string) => t.slice(0, 5);

function doctorFromDto(d: DoctorDto): Doctor {
  const starts = d.schedules.map(s => hhmm(s.startTime)).sort();
  const ends = d.schedules.map(s => hhmm(s.endTime)).sort();
  return {
    apiId: d.id,
    id: (d.doctorCode && d.doctorCode.trim()) ? d.doctorCode.trim() : (d.id || ('doc-' + Math.random().toString(36).substring(2, 9))),
    name: d.fullName, specialty: d.specialization,
    start: starts[0] || '09:00', end: ends[ends.length - 1] || '17:00', minutes: d.slotDurationMinutes, active: d.isActive,
    consultationFee: d.currentOpConsultationFee, opConsultationFee: d.currentOpConsultationFee, ipConsultationFee: d.currentIpVisitFee,
    emergencyFee: d.currentEmergencyFee,
    opShare: 100 - d.currentHospitalOpSharePercentage, ipShare: 100 - d.currentHospitalIpSharePercentage,
    diagnosticShare: 100 - d.currentHospitalDiagnosticSharePercentage, pharmacyShare: 100 - d.currentHospitalPharmacySharePercentage,
    aadhaar: d.nationalId || '', pan: d.panNumber || '', bankName: d.bankName || '', bankAccount: d.bankAccountNumber || '',
    bankIfsc: d.bankIfsc || '', licences: d.licenceFileKeys || [],
  };
}

export class ApiDoctorSync {
  ready: Promise<void> = Promise.resolve();

  constructor(private api: ApiSession, private config: HospitalConfig) {
    config.doctors = [];
    api.onSignedIn(() => { this.ready = this.load(); });
    if (api.ready) this.ready = this.load();
  }

  get list() { return this.config.doctors; }

  async load() {
    if (!this.api.can('doctors.read')) { this.config.doctors = []; return; }
    try {
      this.config.doctors = (await this.api.request<DoctorDto[]>('GET', '/doctors')).map(doctorFromDto);
    } catch (e) {
      ui.toast('Doctors could not be loaded: ' + errorMessage(e));
    }
    ui.redraw();
  }

  apiIdFor(code: string) { return this.config.doctors.find(d => d.id === code)?.apiId; }
  codeFor(apiId: string) { return this.config.doctors.find(d => d.apiId === apiId)?.id ?? apiId; }
}
