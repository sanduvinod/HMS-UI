import { ApiSession, errorMessage, ui } from '../../core/services/api-session';
import { activityCenter } from '../../core/services/activity-center';
import { DEFAULT_PAGE_SIZE, LazyStoreLoader, ListQueryParams, buildQueryPath, localDayOf, paise, recentDateWindow, unwrapListResponse } from '../../shared/api-format';
import type { ApiDoctorSync } from '../settings/doctors-api';
import type { ApiPatientStore } from '../patients/patients-api';
import { Service } from './billing-model';
import { Invoice, InvoiceStore } from './invoice-store';

interface OpReceiptDto { id: string; receiptNumber: string; paymentDate: string; amount: number; paymentMode: string; paymentReference: string | null }
interface OpInvoiceLineDto { category: string; itemName: string; price: number; quantity: number; lineTotal: number }
interface OpInvoiceDto {
  id: string; invoiceNumber: string; patientId: string; patientName: string; doctorName: string; invoiceDate: string;
  grossSubtotal: number; discountAmount: number; netTotal: number; totalPaid: number; balanceDue: number; paymentStatus: string;
  paymentMode: string; paymentReference: string | null; discountReason: string | null; payments: OpReceiptDto[]; lines: OpInvoiceLineDto[];
}

type ApiInvoice = Invoice & { apiId?: string };

interface BillableServiceDto { id: string; name: string; category: string; price: number; isActive: boolean }

export class ApiInvoiceStore extends InvoiceStore {
  private rows: ApiInvoice[] = [];
  private serviceList: Service[] = [];
  totalCount = 0;
  page = 1;
  pageSize = DEFAULT_PAGE_SIZE;
  private readonly loader: LazyStoreLoader<ListQueryParams>;
  private readonly servicesLoader: LazyStoreLoader<void>;

  constructor(private api: ApiSession, private patients: ApiPatientStore, private doctors: ApiDoctorSync) {
    super();
    this.loader = new LazyStoreLoader(
      cb => api.onSignedIn(cb),
      params => this.fetchPage(params),
      () => { this.rows = []; this.totalCount = 0; this.page = 1; },
    );
    this.servicesLoader = new LazyStoreLoader(
      cb => api.onSignedIn(cb),
      () => this.loadServices(),
      () => { this.serviceList = []; },
    );
  }

  override services(): Service[] | null {
    if (this.api.ready && !this.servicesLoader.isLoaded) void this.servicesLoader.ensure();
    return this.serviceList ?? [];
  }

  private async loadServices() {
    if (!this.api.can('billing.read', 'billing.create', 'billing.services.manage')) { this.serviceList = []; return; }
    try {
      const res = unwrapListResponse<BillableServiceDto>(await this.api.request<unknown>('GET', '/billing/services'));
      this.serviceList = res.items.filter(r => r.isActive).map(r => ({ apiId: r.id, id: r.id, name: r.name, category: r.category, price: r.price }));
    } catch (e) {
      ui.toast('The service list could not be loaded: ' + errorMessage(e));
    }
    ui.redraw();
  }

  override serviceCreated(s: Service): void {
    if (!this.serviceList.includes(s)) this.serviceList = [...this.serviceList, s];
    this.api.request<BillableServiceDto>('POST', '/billing/services', { name: s.name, category: s.category, price: s.price, isActive: true })
      .then(saved => { s.apiId = saved.id; })
      .catch(e => { this.serviceList = this.serviceList.filter(x => x !== s); ui.toast('The service was not saved: ' + errorMessage(e)); })
      .finally(() => ui.redraw());
  }

  private serviceApiId(line: { id: string; name: string }) {
    return this.serviceList.find(s => s.id === line.id || s.apiId === line.id)?.apiId ?? this.serviceList.find(s => s.name === line.name)?.apiId;
  }

  private doctorApiId(doctor: string) {
    return this.doctors.list.find(d => doctor === d.name + ' · ' + d.specialty || doctor === d.name)?.apiId;
  }

  override list(): Invoice[] {
    if (this.api.ready && !this.loader.isLoaded) void this.loader.ensure();
    return this.rows;
  }

  load(params?: ListQueryParams): Promise<void> {
    if (this.api.ready && !this.servicesLoader.isLoaded) void this.servicesLoader.ensure();
    return this.loader.load(params);
  }

  private async fetchPage(params?: ListQueryParams) {
    if (!this.api.can('billing.read')) { this.rows = []; this.totalCount = 0; return; }
    await this.patients.ready;
    const page = params?.page ?? this.page;
    const pageSize = params?.pageSize ?? this.pageSize;
    const window = params?.from || params?.to || params?.date ? {} : recentDateWindow(30);
    try {
      const path = buildQueryPath('/billing/op-invoices', { page, pageSize, ...window, ...params });
      const res = unwrapListResponse<OpInvoiceDto>(await this.api.request<unknown>('GET', path), page, pageSize);
      this.rows = res.items.map(i => this.fromDto(i));
      this.totalCount = res.totalCount;
      this.page = res.page;
      this.pageSize = res.pageSize;
    } catch (e) {
      ui.toast('OP invoices could not be loaded: ' + errorMessage(e));
    }
    ui.redraw();
  }

  private fromDto(i: OpInvoiceDto): ApiInvoice {
    const visibleId = this.patients.visibleIdFor(i.patientId);
    const patient = this.patients.list().find(p => p.id === visibleId)
      ?? { id: visibleId, name: i.patientName, dob: '', sex: '', title: '', phone: '', city: '', address: '', emergencyName: '', emergencyPhone: '', registered: '' };
    return {
      apiId: i.id, number: i.invoiceNumber, issuedDay: localDayOf(i.invoiceDate), date: new Date(i.invoiceDate).toLocaleString('en-IN'),
      patient: { ...patient }, doctor: i.doctorName,
      lines: i.lines.map((l, index) => ({ id: 'L' + (index + 1), name: l.itemName, category: l.category, price: l.price, quantity: l.quantity })),
      subtotal: paise(i.grossSubtotal), discount: paise(i.discountAmount), total: paise(i.netTotal), paid: paise(i.totalPaid), due: paise(i.balanceDue),
      mode: i.paymentMode, reference: i.paymentReference || '', reason: i.discountReason || '',
      receipts: i.payments.map(p => ({ id: p.receiptNumber, date: p.paymentDate, amount: paise(p.amount), mode: p.paymentMode, reference: p.paymentReference || '' })),
    };
  }

  override replaceAll(items: Invoice[]): void {
    const previous = this.rows;
    this.rows = items as ApiInvoice[];
    for (const item of this.rows) if (!item.apiId && !previous.includes(item)) this.create(item);
  }

  private create(item: ApiInvoice) {
    const reason = item.reason || (item.membershipId ? 'Membership benefit ' + item.membershipId : '');
    this.api.request<OpInvoiceDto>('POST', '/billing/op-invoices', {
      patientId: this.patients.apiIdFor(item.patient.id), patientName: item.patient.name, doctorName: item.doctor,
      discountAmount: item.discount / 100, discountReason: reason || null, totalPaid: item.paid / 100,
      paymentMode: item.mode === 'No payment' ? 'Cash' : item.mode, paymentReference: item.reference || null,
      lines: item.lines.map(l => l.id === 'DOCTOR-CONSULTATION'
        ? { consultationDoctorId: this.doctorApiId(item.doctor) ?? null, quantity: l.quantity }
        : { serviceId: this.serviceApiId(l) ?? null, quantity: l.quantity }),
    }).then(saved => {
      Object.assign(item, this.fromDto(saved));
      activityCenter.push('OP billing', item.number + ' saved.');
    }).catch(e => {
      this.rows = this.rows.filter(r => r !== item);
      item.number = 'Not saved';
      ui.toast('The invoice was not saved: ' + errorMessage(e));
    }).finally(() => ui.redraw());
  }

  override paymentAdded(invoice: Invoice): void {
    const item = invoice as ApiInvoice;
    const receipt = item.receipts[item.receipts.length - 1];
    if (!item.apiId || !receipt) return;
    this.api.request<OpInvoiceDto>('POST', '/billing/op-invoices/' + item.apiId + '/payments', {
      amount: receipt.amount / 100, paymentMode: receipt.mode, paymentReference: receipt.reference || null, paymentDate: receipt.date,
    }).then(saved => Object.assign(item, this.fromDto(saved)))
      .catch(e => {
        item.receipts = item.receipts.filter(r => r !== receipt);
        item.paid -= receipt.amount;
        item.due += receipt.amount;
        ui.toast('The payment was not saved: ' + errorMessage(e));
      }).finally(() => ui.redraw());
  }
}
