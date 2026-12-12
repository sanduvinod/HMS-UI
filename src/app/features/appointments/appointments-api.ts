import { ApiSession, errorMessage, ui } from '../../core/services/api-session';
import { DEFAULT_PAGE_SIZE, LazyStoreLoader, ListQueryParams, buildQueryPath, recentDateWindow, unwrapListResponse } from '../../shared/api-format';
import type { ApiDoctorSync } from '../settings/doctors-api';
import type { ApiPatientStore } from '../patients/patients-api';
import { Appointment, AppointmentStore } from './appointment-store';

interface AppointmentDto {
  id: string; tokenNumber: string; patientId: string; patientName: string; patientPhone: string; doctorId: string; doctorName: string;
  appointmentDate: string; appointmentTime: string; consultationFee: number; paymentMode: string; status: string; notes: string | null;
}

type ApiAppointment = Appointment & { apiId?: string };

export class ApiAppointmentStore extends AppointmentStore {
  private rows: ApiAppointment[] = [];
  totalCount = 0;
  page = 1;
  pageSize = DEFAULT_PAGE_SIZE;
  private readonly loader: LazyStoreLoader<ListQueryParams>;

  constructor(private api: ApiSession, private patients: ApiPatientStore, private doctors: ApiDoctorSync) {
    super();
    this.loader = new LazyStoreLoader(
      cb => api.onSignedIn(cb),
      params => this.fetchPage(params),
      () => { this.rows = []; this.totalCount = 0; this.page = 1; },
    );
  }

  override list(): Appointment[] {
    if (this.api.ready && !this.loader.isLoaded) void this.loader.ensure();
    return this.rows;
  }

  load(params?: ListQueryParams): Promise<void> {
    return this.loader.load(params);
  }

  private async fetchPage(params?: ListQueryParams) {
    if (!this.api.can('appointments.read')) { this.rows = []; this.totalCount = 0; return; }
    await Promise.all([this.patients.ready, this.doctors.ready]);
    const page = params?.page ?? this.page;
    const pageSize = params?.pageSize ?? this.pageSize;
    const window = params?.date || params?.from || params?.to ? {} : recentDateWindow(30);
    try {
      const path = buildQueryPath('/appointments', { page, pageSize, ...window, ...params });
      const res = unwrapListResponse<AppointmentDto>(await this.api.request<unknown>('GET', path), page, pageSize);
      this.rows = res.items.map(a => this.fromDto(a));
      this.totalCount = res.totalCount;
      this.page = res.page;
      this.pageSize = res.pageSize;
    } catch (e) {
      ui.toast('Appointments could not be loaded: ' + errorMessage(e));
    }
    ui.redraw();
  }

  private fromDto(a: AppointmentDto): ApiAppointment {
    const doctorCode = this.doctors.codeFor(a.doctorId);
    const history = (a.notes || '').split('\n').filter(Boolean);
    const cancelled = [...history].reverse().find(h => h.includes('· Cancelled · '));
    return {
      apiId: a.id, id: a.tokenNumber + ' · ' + a.appointmentDate.slice(8, 10) + '/' + a.appointmentDate.slice(5, 7),
      patientId: this.patients.visibleIdFor(a.patientId), patientName: a.patientName, doctorId: doctorCode, doctorName: a.doctorName,
      date: a.appointmentDate, time: a.appointmentTime,
      duration: this.doctors.list.find(d => d.id === doctorCode)?.minutes ?? 15,
      status: (['Booked', 'Checked in', 'Completed', 'Cancelled'].includes(a.status) ? a.status : 'Booked') as Appointment['status'],
      reason: cancelled ? cancelled.split('· Cancelled · ')[1] : '', history,
    };
  }

  override replaceAll(items: Appointment[]): void {
    const previous = this.rows;
    this.rows = items as ApiAppointment[];
    for (const item of this.rows) {
      const known = item.apiId ? previous.find(p => p.apiId === item.apiId) : undefined;
      if (!item.apiId) this.book(item, previous);
      else if (known && (known.date !== item.date || known.time !== item.time || known.doctorId !== item.doctorId)) this.reschedule(item, previous);
    }
  }

  private book(item: ApiAppointment, previous: ApiAppointment[]) {
    const doctor = this.doctors.list.find(d => d.id === item.doctorId);
    const mode = /Payment mode: (.+)$/.exec(item.history[0] || '')?.[1] || 'Cash';
    this.settle(item, previous, 'Booking for ' + item.patientName, this.api.request<AppointmentDto>('POST', '/appointments', {
      patientId: this.patients.apiIdFor(item.patientId), doctorId: doctor?.apiId, appointmentDate: item.date, appointmentTime: item.time,
      consultationFee: doctor?.opConsultationFee ?? doctor?.consultationFee ?? 0, paymentReceived: false, paymentMode: mode,
    }));
  }

  private reschedule(item: ApiAppointment, previous: ApiAppointment[]) {
    const reason = (item.history[item.history.length - 1] || '').split(' · ').slice(1).join(' · ') || 'Rescheduled';
    this.settle(item, previous, 'Rescheduling ' + item.id, this.api.request<AppointmentDto>('PUT', '/appointments/' + item.apiId + '/reschedule', {
      appointmentDate: item.date, appointmentTime: item.time, doctorId: this.doctors.apiIdFor(item.doctorId), reason,
    }));
  }

  override statusChanged(item: Appointment): void {
    const row = item as ApiAppointment;
    if (!row.apiId) return;
    const query = '?status=' + encodeURIComponent(row.status) + (row.status === 'Cancelled' ? '&reason=' + encodeURIComponent(row.reason) : '');
    this.settle(row, this.rows, row.patientName + ' · ' + row.status, this.api.request<AppointmentDto>('PUT', '/appointments/' + row.apiId + '/status' + query), true);
  }

  private settle(item: ApiAppointment, rollback: ApiAppointment[], what: string, call: Promise<AppointmentDto>, reloadOnFailure = false) {
    call.then(saved => {
      const fresh = this.fromDto(saved);
      this.rows = this.rows.map(r => (r === item ? fresh : r));
    }).catch(e => {
      if (reloadOnFailure) void this.load(); else this.rows = rollback;
      ui.toast(what + ' was not saved: ' + errorMessage(e));
    }).finally(() => ui.redraw());
  }
}
