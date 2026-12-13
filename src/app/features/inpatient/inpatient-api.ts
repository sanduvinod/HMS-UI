import { ApiSession, errorMessage, ui } from '../../core/services/api-session';
import { DEFAULT_PAGE_SIZE, LazyStoreLoader, ListQueryParams, buildQueryPath, localDayOf, recentDateWindow, unwrapListResponse } from '../../shared/api-format';
import type { ApiDoctorSync } from '../settings/doctors-api';
import type { ApiPatientStore } from '../patients/patients-api';
import { Bed, BedState, Charge } from './inpatient-model';
import { Admission, InpatientStore } from './inpatient-store';

interface BedDto { id: string; wardId: string; wardName: string; bedNumber: string; dailyRate: number; status: string }
interface WardDto { id: string; name: string }
interface AdmissionChargeDto { id: string; category: string; description: string; unitPrice: number; quantity: number; totalPrice: number; chargeDate: string }
interface AdmissionPaymentDto { id: string; amount: number; paymentMode: string; transactionReference: string | null; paymentDate: string; receiptNumber: string }
interface AdmissionDto {
  id: string; admissionNumber: string; patientId: string; patientName: string; patientUhid: string; doctorId: string; doctorName: string;
  doctorSpecialization: string; bedId: string; bedNumber: string; admissionDate: string; dischargeDate: string | null; admissionReason: string;
  status: string; grossTotal: number; discountAmount: number; netTotal: number; advancePaid: number; balanceDue: number;
  history: string[]; charges: AdmissionChargeDto[]; payments: AdmissionPaymentDto[];
}

const BED_STATES: BedState[] = ['Available', 'Occupied', 'Cleaning required', 'Out of service'];

export class ApiInpatientStore extends InpatientStore {
  private bedRows: Bed[] = [];
  private admissionRows: Admission[] = [];
  totalCount = 0;
  page = 1;
  pageSize = DEFAULT_PAGE_SIZE;
  ready: Promise<void> = Promise.resolve();
  private readonly loader: LazyStoreLoader<ListQueryParams>;

  constructor(private api: ApiSession, private patients: ApiPatientStore, private doctors: ApiDoctorSync) {
    super();
    this.loader = new LazyStoreLoader(
      cb => api.onSignedIn(cb),
      params => this.fetchPage(params),
      () => { this.bedRows = []; this.admissionRows = []; this.totalCount = 0; this.page = 1; this.ready = Promise.resolve(); },
    );
  }

  override get beds(): Bed[] {
    if (this.api.ready && !this.loader.isLoaded) void this.loader.ensure();
    return this.bedRows ?? [];
  }
  override set beds(v: Bed[]) { this.bedRows = v; }
  override get admissions(): Admission[] {
    if (this.api.ready && !this.loader.isLoaded) void this.loader.ensure();
    return this.admissionRows ?? [];
  }
  override set admissions(v: Admission[]) { this.admissionRows = v; }

  load(params?: ListQueryParams): Promise<void> {
    this.ready = this.loader.load(params);
    return this.ready;
  }

  private async fetchPage(params?: ListQueryParams) {
    await Promise.all([this.patients.ready, this.doctors.ready]);
    const page = params?.page ?? this.page;
    const pageSize = params?.pageSize ?? this.pageSize;
    const window = params?.from || params?.to || params?.date ? {} : recentDateWindow(30);
    try {
      if (this.api.can('beds.read')) await this.loadBeds();
      if (this.api.can('admissions.read')) {
        const path = buildQueryPath('/admissions', { page, pageSize, ...window, ...params });
        const res = unwrapListResponse<AdmissionDto>(await this.api.request<unknown>('GET', path), page, pageSize);
        this.admissionRows = res.items.map(a => this.fromDto(a));
        this.totalCount = res.totalCount;
        this.page = res.page;
        this.pageSize = res.pageSize;
      }
    } catch (e) {
      ui.toast('Admissions could not be loaded: ' + errorMessage(e));
    }
    ui.redraw();
  }

  private bedListeners: Array<() => void> = [];
  onBedsLoaded(listener: () => void) { this.bedListeners.push(listener); }

  private async loadBeds() {
    const res = unwrapListResponse<BedDto>(await this.api.request<unknown>('GET', buildQueryPath('/beds', { page: 1, pageSize: 200 })));
    this.bedRows = res.items.map(b => ({
      apiId: b.id, id: b.bedNumber, ward: b.wardName, rate: b.dailyRate,
      state: (BED_STATES.includes(b.status as BedState) ? b.status : 'Out of service') as BedState,
    }));
    this.bedListeners.forEach(l => l());
  }

  private fromDto(a: AdmissionDto): Admission {
    const visibleId = this.patients.visibleIdFor(a.patientId);
    const patient = this.patients.list().find(p => p.id === visibleId)
      ?? { id: a.patientUhid || visibleId, name: a.patientName, dob: '', sex: '', title: '', phone: '', city: '', address: '', emergencyName: '', emergencyPhone: '', registered: '' };
    const due = Math.round(a.balanceDue * 100);
    const final = a.status === 'Discharged' ? {
      total: Math.round(a.netTotal * 100), paid: Math.round(a.advancePaid * 100), due: Math.max(due, 0), refund: Math.max(-due, 0),
      subtotal: Math.round(a.grossTotal * 100), discount: Math.round(a.discountAmount * 100), membershipId: '',
    } : undefined;
    return {
      apiId: a.id, id: a.admissionNumber, patient: { ...patient }, doctor: a.doctorName + (a.doctorSpecialization ? ' · ' + a.doctorSpecialization : ''),
      reason: a.admissionReason, bedId: a.bedNumber, at: new Date(a.admissionDate).toLocaleString('en-IN'), admittedDay: localDayOf(a.admissionDate),
      status: a.status === 'Discharged' ? 'Discharged' : 'Admitted',
      charges: a.charges.map((c, i) => ({ apiId: c.id, id: i + 1, name: c.description, rate: c.unitPrice, units: c.quantity, date: c.chargeDate, category: c.category })),
      deposits: a.payments.map(p => p.amount),
      payments: a.payments.map((p, i) => ({ id: i + 1, date: localDayOf(p.paymentDate), amount: p.amount, mode: p.paymentMode, reference: p.transactionReference || '' })),
      history: a.history, final,
      closed: a.dischargeDate ? new Date(a.dischargeDate).toLocaleString('en-IN') : undefined,
      closedDay: a.dischargeDate ? localDayOf(a.dischargeDate) : undefined,
    };
  }

  private save(a: Admission, what: string, call: () => Promise<AdmissionDto>) {
    call().then(async saved => {
      Object.assign(a, this.fromDto(saved));
      if (this.api.can('beds.read')) await this.loadBeds();
    }).catch(e => {
      ui.toast(what + ' was not saved: ' + errorMessage(e));
      void this.load();
    }).finally(() => ui.redraw());
  }

  private bedApiId(bedNumber: string) { return this.bedRows.find(b => b.id === bedNumber)?.apiId; }

  override admitted(a: Admission): void {
    const doctor = this.doctors.list.find(d => a.doctor === d.name + ' · ' + d.specialty || a.doctor === d.name);
    const payment = a.payments[0];
    this.save(a, 'Admission of ' + a.patient.name, () => this.api.request<AdmissionDto>('POST', '/admissions', {
      patientId: this.patients.apiIdFor(a.patient.id), doctorId: doctor?.apiId, bedId: this.bedApiId(a.bedId),
      admissionReason: a.reason, initialDeposit: payment?.amount ?? 0, initialPaymentMode: payment?.mode ?? 'Cash',
      initialPaymentReference: payment?.reference || null,
    }));
  }

  override transferred(a: Admission, fromBedId: string): void {
    const note = (a.history[a.history.length - 1] || '').includes(fromBedId) ? 'Transferred from the admissions screen' : '';
    this.save(a, 'Transfer of ' + a.patient.name, () => this.api.request<AdmissionDto>('POST', '/admissions/' + a.apiId + '/transfer', {
      newBedId: this.bedApiId(a.bedId), reason: note || null,
    }));
  }

  override chargeAdded(a: Admission, c: Charge): void {
    this.save(a, 'The charge', () => this.api.request<AdmissionDto>('POST', '/admissions/' + a.apiId + '/charges', {
      category: (c.category || 'Other').slice(0, 50), description: c.name, unitPrice: c.rate, quantity: c.units, chargeDate: c.date,
    }));
  }

  override chargeUpdated(a: Admission, c: Charge): void {
    if (!c.apiId) return;
    this.save(a, 'The quantity change', () => this.api.request<AdmissionDto>('PUT', '/admissions/' + a.apiId + '/charges/' + c.apiId, { quantity: c.units }));
  }

  override chargeRemoved(a: Admission, c: Charge): void {
    if (!c.apiId) return;
    this.save(a, 'Removing the charge', () => this.api.request<AdmissionDto>('DELETE', '/admissions/' + a.apiId + '/charges/' + c.apiId));
  }

  override paymentAdded(a: Admission): void {
    const p = a.payments[a.payments.length - 1];
    this.save(a, 'The payment', () => this.api.request<AdmissionDto>('POST', '/admissions/' + a.apiId + '/payments', {
      amount: p.amount, paymentMode: p.mode, transactionReference: p.reference || null, paymentDate: p.date,
    }));
  }

  override opened(a: Admission): void {
    if (a.status !== 'Admitted' || !a.apiId || !this.api.can('billing.create')) return;
    this.save(a, 'Updating the bed-days', () => this.api.request<AdmissionDto>('POST', '/admissions/' + a.apiId + '/calculate-bill'));
  }

  override discharged(a: Admission): void {
    this.save(a, 'The discharge of ' + a.patient.name, () => this.api.request<AdmissionDto>('POST', '/admissions/' + a.apiId + '/discharge'));
  }

  override bedCreated(b: Bed): void {
    (async () => {
      const wards = await this.api.request<WardDto[]>('GET', '/beds/wards');
      const ward = wards.find(w => w.name.toLowerCase() === b.ward.toLowerCase())
        ?? await this.api.request<WardDto>('POST', '/beds/wards', { name: b.ward });
      await this.api.request<BedDto>('POST', '/beds', { wardId: ward.id, bedNumber: b.id, dailyRate: b.rate });
      await this.loadBeds();
    })().catch(e => {
      this.bedRows = this.bedRows.filter(x => x !== b);
      ui.toast('Bed ' + b.id + ' was not created: ' + errorMessage(e));
    }).finally(() => ui.redraw());
  }

  override bedStateChanged(b: Bed): void {
    const apiId = b.apiId ?? this.bedApiId(b.id);
    if (!apiId) return;
    this.api.request<unknown>('PUT', '/beds/' + apiId + '/status', { status: b.state })
      .then(() => this.loadBeds())
      .catch(e => { ui.toast('Bed ' + b.id + ' status was not saved: ' + errorMessage(e)); return this.loadBeds(); })
      .finally(() => ui.redraw());
  }
}
