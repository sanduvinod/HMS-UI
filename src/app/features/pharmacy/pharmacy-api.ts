import { ApiSession, errorMessage, ui } from '../../core/services/api-session';
import { DEFAULT_PAGE_SIZE, LazyStoreLoader, ListQueryParams, buildQueryPath, localDayOf, recentDateWindow, unwrapListResponse } from '../../shared/api-format';
import type { ApiPatientStore } from '../patients/patients-api';
import { Batch as StockBatch } from './pharmacy-model';
import { MedicineInfo, PharmacyStore, Sale } from './pharmacy-store';

interface MedicineDto { id: string; name: string; form: string; unit: string; reorderLevel: number; isActive: boolean }
interface MedicineBatchDto {
  id: string; medicineId: string; medicineName: string; form: string; unit: string; reorderLevel: number; batchNumber: string;
  expiryDate: string; quantity: number; receivedQuantity: number; rate: number; category: string; supplier: string | null; receivedAtUtc: string;
}
interface PharmacySaleLineDto { id: string; batchId: string; medicineName: string; form: string; unit: string; batchNumber: string; expiryDate: string; rate: number; quantity: number; returnedQuantity: number }
interface PharmacySaleDto {
  id: string; saleNumber: string; patientId: string | null; patientName: string; customerPhone?: string | null; prescriptionReference: string; subtotal: number; discountAmount: number;
  discountReason: string | null; total: number; soldAtUtc: string; lines: PharmacySaleLineDto[];
  saleType?: string; admissionId?: string | null; admissionNumber?: string | null; paymentMode?: string | null; paymentReference?: string | null;
  returns: { name: string; quantity: number; reason: string; returnedAtUtc: string }[];
}

export class ApiPharmacyStore extends PharmacyStore {
  private batches: StockBatch[] = [];
  private saleList: Sale[] = [];
  private catalogue: (MedicineInfo & { apiId: string })[] = [];
  totalCount = 0;
  page = 1;
  pageSize = DEFAULT_PAGE_SIZE;
  private readonly loader: LazyStoreLoader<ListQueryParams>;

  constructor(private api: ApiSession, private patients: ApiPatientStore) {
    super();
    this.loader = new LazyStoreLoader(
      cb => api.onSignedIn(cb),
      params => this.fetchPage(params),
      () => { this.batches = []; this.saleList = []; this.catalogue = []; this.totalCount = 0; this.page = 1; },
    );
  }

  override get stock(): StockBatch[] {
    if (this.api.ready && !this.loader.isLoaded) void this.loader.ensure();
    return this.batches ?? [];
  }
  override set stock(v: StockBatch[]) { this.batches = v; }
  override get sales(): Sale[] {
    if (this.api.ready && !this.loader.isLoaded) void this.loader.ensure();
    return this.saleList ?? [];
  }
  override set sales(v: Sale[]) { this.saleList = v; }
  override get receiptHistory(): string[] {
    if (this.api.ready && !this.loader.isLoaded) void this.loader.ensure();
    return [...(this.batches ?? [])].filter(b => (b as StockBatch & { receivedAt?: string }).receivedAt)
      .sort((a, b) => ((b as never as { receivedAt: string }).receivedAt).localeCompare((a as never as { receivedAt: string }).receivedAt))
      .map(b => { const x = b as StockBatch & { receivedAt: string; received: number; supplier: string }; return new Date(x.receivedAt).toLocaleString('en-IN') + ' · ' + x.received + ' ' + x.unit + ' · ' + x.medicine + ' · ' + x.batch + ' · ' + (x.supplier || ''); });
  }
  override set receiptHistory(_v: string[]) {  }

  override medicineCatalogue(): MedicineInfo[] {
    if (this.api.ready && !this.loader.isLoaded) void this.loader.ensure();
    return this.catalogue ?? [];
  }

  load(params?: ListQueryParams): Promise<void> {
    return this.loader.load(params);
  }

  private async fetchPage(params?: ListQueryParams) {
    await this.patients.ready;
    const page = params?.page ?? this.page;
    const pageSize = params?.pageSize ?? this.pageSize;
    const window = params?.from || params?.to || params?.date ? {} : recentDateWindow(30);
    try {
      if (this.api.can('medicines.read')) await Promise.all([this.loadCatalogue(), this.loadStock()]);
      if (this.api.can('pharmacy.dispense')) {
        const path = buildQueryPath('/pharmacy/sales', { page, pageSize, ...window, ...params });
        const res = unwrapListResponse<PharmacySaleDto>(await this.api.request<unknown>('GET', path), page, pageSize);
        this.saleList = res.items.map(s => this.fromDto(s));
        this.totalCount = res.totalCount;
        this.page = res.page;
        this.pageSize = res.pageSize;
      }
    } catch (e) {
      ui.toast('Pharmacy data could not be loaded: ' + errorMessage(e));
    }
    ui.redraw();
  }

  private async loadCatalogue() {
    const res = unwrapListResponse<MedicineDto>(await this.api.request<unknown>('GET', buildQueryPath('/medicines', { page: 1, pageSize: 200 })));
    this.catalogue = res.items.filter(m => m.isActive)
      .map(m => ({ apiId: m.id, name: m.name, form: m.form, unit: m.unit, threshold: m.reorderLevel }));
  }

  private async loadStock() {
    const res = unwrapListResponse<MedicineBatchDto>(await this.api.request<unknown>('GET', buildQueryPath('/pharmacy/stock', { page: 1, pageSize: 200 })));
    this.batches = res.items.map(b => ({
      id: b.id, medicineId: b.medicineId, medicine: b.medicineName, form: b.form, unit: b.unit, batch: b.batchNumber, expiry: b.expiryDate,
      stock: b.quantity, rate: b.rate, threshold: b.reorderLevel, category: b.category,
      receivedAt: b.receivedAtUtc, received: b.receivedQuantity, supplier: b.supplier || '',
    } as StockBatch));
  }

  private fromDto(s: PharmacySaleDto): Sale {
    const visibleId = s.patientId ? this.patients.visibleIdFor(s.patientId) : '';
    const patient = (visibleId ? this.patients.list().find(p => p.id === visibleId) : undefined)
      ?? { id: visibleId, name: s.patientName, dob: '', sex: '', title: '', phone: s.customerPhone ?? '', city: '', address: '', emergencyName: '', emergencyPhone: '', registered: '' };
    return {
      apiId: s.id, id: s.saleNumber, issuedDay: localDayOf(s.soldAtUtc), patient: { ...patient }, at: new Date(s.soldAtUtc).toLocaleString('en-IN'),
      prescription: s.prescriptionReference,
      lines: s.lines.map(l => ({ id: l.batchId, lineId: l.id, medicine: l.medicineName, form: l.form, unit: l.unit, batch: l.batchNumber, expiry: l.expiryDate,
        stock: 0, rate: l.rate, threshold: 0, quantity: l.quantity, returned: l.returnedQuantity })),
      subtotal: Math.round(s.subtotal * 100), discount: Math.round(s.discountAmount * 100), total: Math.round(s.total * 100),
      reason: s.discountReason || '', paymentMode: s.paymentMode || undefined, paymentReference: s.paymentReference || undefined,
      saleType: s.saleType || 'Walk-in', admissionId: s.admissionId || undefined, admissionNumber: s.admissionNumber || undefined,
      returns: s.returns.map(r => ({ name: r.name, quantity: r.quantity, reason: r.reason, at: new Date(r.returnedAtUtc).toLocaleString('en-IN') })),
    };
  }

  override medicineCreated(m: MedicineInfo): void {
    this.catalogue = [...this.catalogue, { ...m, apiId: '' }];
    this.api.request<MedicineDto>('POST', '/medicines', { name: m.name, form: m.form, unit: m.unit, reorderLevel: m.threshold, unitPrice: 0, stockQuantity: 0 })
      .then(() => this.loadCatalogue())
      .catch(e => { ui.toast(m.name + ' was not added: ' + errorMessage(e)); return this.loadCatalogue(); })
      .finally(() => ui.redraw());
  }

  override batchReceived(b: StockBatch, supplier: string): void {
    const medicine = this.catalogue.find(m => m.name === b.medicine);
    this.api.request<MedicineBatchDto>('POST', '/pharmacy/stock/receipts', {
      medicineId: medicine?.apiId, batchNumber: b.batch, expiryDate: b.expiry, quantity: b.stock, rate: b.rate, category: b.category || 'Pharmacy', supplier,
    }).catch(e => ui.toast('Batch ' + b.batch + ' was not received: ' + errorMessage(e)))
      .finally(async () => { await this.loadStock().catch(() => {}); ui.redraw(); });
  }

  override saleFromServer(dto: unknown): Sale | null { return this.fromDto(dto as PharmacySaleDto); }

  override saleCompleted(s: Sale): void {
    this.api.request<PharmacySaleDto>('POST', '/pharmacy/sales', {
      patientId: s.patient.id ? this.patients.apiIdFor(s.patient.id) : null, prescriptionReference: s.prescription,
      customerName: s.patient.id ? null : s.patient.name, customerPhone: s.patient.id ? null : (s.patient.phone || null),
      lines: s.lines.map(l => ({ batchId: l.id, quantity: l.quantity })),
      discountAmount: s.discount / 100, discountReason: s.reason || (s.membershipId ? 'Membership benefit ' + s.membershipId : null),
      paymentMode: s.paymentMode ?? 'Cash', paymentReference: s.paymentReference || null,
      saleType: s.saleType ?? 'Walk-in', admissionId: s.saleType === 'IP' ? s.admissionId : null,
      prescriptionId: s.prescriptionId ?? null,
    }).then(saved => new Promise<void>(done => setTimeout(() => { Object.assign(s, this.fromDto(saved)); ui.redraw(); done(); })))
      .catch(e => { this.saleList = this.saleList.filter(x => x !== s); s.id = 'Not saved'; ui.toast('The sale was not saved: ' + errorMessage(e)); })
      .finally(async () => { await this.loadStock().catch(() => {}); ui.redraw(); });
  }

  override returnRecorded(s: Sale, batchId: string, quantity: number, reason: string): void {
    const line = s.lines.find(l => l.id === batchId);
    if (!s.apiId || !line?.lineId) return;
    this.api.request<PharmacySaleDto>('POST', '/pharmacy/sales/' + s.apiId + '/returns', { saleLineId: line.lineId, quantity, reason })
      .then(saved => Object.assign(s, this.fromDto(saved)))
      .catch(async e => {
        ui.toast('The return was not saved: ' + errorMessage(e));
        this.saleList = (await this.api.request<PharmacySaleDto[]>('GET', '/pharmacy/sales')).map(x => this.fromDto(x));
      }).finally(() => ui.redraw());
  }
}
