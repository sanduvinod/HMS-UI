import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Select } from 'primeng/select';
import { ApiError, ApiSession, errorMessage } from '../../core/services/api-session';
import { Overlay } from '../../shared/ui/overlay';
import { StatusBadge } from '../../shared/ui/status-badge';
import { StateBlock } from '../../shared/ui/state-block';
import { askThen, confirmAsk } from '../../shared/confirm';
import {
  CatalogItem, DoctorWorkspaceApi, EncounterRef, MedicineHit, OrderMedicine, OrderResult, SaveConsultationBody, WorkspaceRecord,
} from './doctor-workspace-api';

type VisitTab = 'overview' | 'consult' | 'orders' | 'history';
interface CartLine { item: CatalogItem; quantity: number }

/**
 * One patient visit, from the doctor's side: review the record and vitals, write the consultation, order from the
 * departments in one submit, read the history, then complete the consultation and (for OP) close the appointment.
 */
@Component({
  selector: 'app-doctor-visit',
  standalone: true,
  imports: [FormsModule, DatePipe, DecimalPipe, Select, StatusBadge, StateBlock],
  templateUrl: './visit.html',
  styleUrl: './visit.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DoctorVisit implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(DoctorWorkspaceApi);
  private readonly session = inject(ApiSession);
  private readonly overlay = inject(Overlay);

  ref!: EncounterRef;
  readonly record = signal<WorkspaceRecord | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly busy = signal(false);
  readonly tab = signal<VisitTab>('overview');

  // consultation form
  readonly dirty = signal(false);
  f = { chiefComplaint: '', history: '', allergies: '', examination: '', diagnosis: '', advice: '', followUpDate: '' };

  // order cart
  readonly cart = signal<CartLine[]>([]);
  readonly meds = signal<OrderMedicine[]>([]);
  readonly catalog = signal<CatalogItem[]>([]);
  readonly categories = signal<{ label: string; value: string }[]>([]);
  readonly medicineHits = signal<MedicineHit[]>([]);
  readonly searching = signal(false);
  readonly submitting = signal(false);
  readonly orderError = signal('');
  readonly lastResult = signal<OrderResult | null>(null);
  serviceSearch = '';
  category = '';
  medicineSearch = '';
  priority: 'Routine' | 'Urgent' = 'Routine';
  private requestKey = crypto.randomUUID();
  private timer: ReturnType<typeof setTimeout> | null = null;

  readonly canWrite = computed(() => this.session.can('consultations.write'));
  readonly canPrescribe = computed(() => this.session.can('prescriptions.create'));
  readonly enc = computed(() => this.record()?.encounter ?? null);
  readonly locked = computed(() => this.record()?.consultation?.status === 'Finalized' || !this.canWrite() || this.enc()?.state === 'Closed');
  readonly canOrder = computed(() => !!this.record()?.canOrder && this.canWrite());
  readonly cartTotal = computed(() => this.cart().reduce((s, l) => s + l.item.price * l.quantity, 0));
  readonly cartCount = computed(() => this.cart().length + this.meds().length);
  readonly priorityOptions = [{ label: 'Routine', value: 'Routine' }, { label: 'Urgent', value: 'Urgent' }];
  readonly tabs: { key: VisitTab; label: string; icon: string }[] = [
    { key: 'overview', label: 'Overview & vitals', icon: 'pi-id-card' }, { key: 'consult', label: 'Consultation', icon: 'pi-pencil' },
    { key: 'orders', label: 'Orders', icon: 'pi-shopping-cart' }, { key: 'history', label: 'History', icon: 'pi-history' },
  ];

  ngOnInit() {
    const q = this.route.snapshot.queryParamMap;
    const patientId = q.get('patientId');
    if (!patientId || (!q.get('appointmentId') && !q.get('admissionId'))) { this.error.set('Open a patient from today’s list.'); this.loading.set(false); return; }
    this.ref = { patientId, appointmentId: q.get('appointmentId'), admissionId: q.get('admissionId') };
    void this.load();
    void this.api.categories().then(c => this.categories.set([{ label: 'All categories', value: '' }, ...c.map(x => ({ label: x, value: x }))])).catch(() => undefined);
  }

  ngOnDestroy() { if (this.timer) clearTimeout(this.timer); }

  async load(keepTab = true) {
    this.loading.set(true); this.error.set('');
    try { this.apply(await this.api.record(this.ref)); if (!keepTab) this.tab.set('overview'); }
    catch (e) { this.error.set(errorMessage(e)); }
    finally { this.loading.set(false); }
  }

  private apply(r: WorkspaceRecord) {
    this.record.set(r);
    const c = r.consultation;
    this.f = {
      chiefComplaint: c?.chiefComplaint ?? '', history: c?.history ?? '', allergies: c?.allergies ?? '', examination: c?.examination ?? '',
      diagnosis: c?.diagnosis ?? '', advice: c?.advice ?? '', followUpDate: c?.followUpDate ?? '',
    };
    this.dirty.set(false);
  }

  back() { void this.router.navigate(['/doctor-workspace']); }
  markDirty() { this.dirty.set(true); }

  private fail(e: unknown) { this.overlay.toast(errorMessage(e), 'error'); }

  async run(work: () => Promise<void>) {
    if (this.busy()) return;
    this.busy.set(true);
    try { await work(); } catch (e) { this.fail(e); } finally { this.busy.set(false); }
  }

  // ───────── lifecycle ─────────
  start() { void this.run(async () => { this.apply(await this.api.start(this.ref)); this.tab.set('consult'); this.overlay.toast('Consultation started.', 'success'); }); }

  private body(): SaveConsultationBody {
    const v = this.record()?.latestVitals;
    const bmi = v?.weightKg && v?.heightCm ? Math.round((v.weightKg / Math.pow(v.heightCm / 100, 2)) * 10) / 10 : null;
    const t = (s: string) => s.trim() || null;
    return {
      chiefComplaint: this.f.chiefComplaint.trim(), history: t(this.f.history), allergies: t(this.f.allergies), examination: t(this.f.examination),
      diagnosis: t(this.f.diagnosis), advice: t(this.f.advice), followUpDate: this.f.followUpDate || null,
      bloodPressureSystolic: v?.systolicBp ?? null, bloodPressureDiastolic: v?.diastolicBp ?? null, pulseRate: v?.pulseRate ?? null, bodyTemperature: v?.temperatureC ?? null,
      respiratoryRate: v?.respiratoryRate ?? null, oxygenSaturation: v?.spo2 ?? null, weightKg: v?.weightKg ?? null, heightCm: v?.heightCm ?? null, bmi, isAdmittedToIp: false,
    };
  }

  saveDraft() {
    void this.run(async () => { await this.api.saveConsultation(this.ref, this.body()); await this.load(); this.overlay.toast('Draft saved.', 'success'); });
  }

  complete() {
    const missing = [!this.f.chiefComplaint.trim() && 'complaint', !this.f.diagnosis.trim() && 'diagnosis', !this.f.allergies.trim() && 'allergy review', !this.f.advice.trim() && 'treatment instructions'].filter(Boolean);
    if (missing.length) { this.overlay.toast('Complete the ' + missing.join(', ') + ' first.', 'error'); this.tab.set('consult'); return; }
    askThen('Complete this consultation? The notes will be locked and can no longer be edited. The appointment stays open until you close it.', () => {
      void this.run(async () => { await this.api.saveConsultation(this.ref, this.body()); this.apply(await this.api.complete(this.ref)); this.overlay.toast('Consultation completed.', 'success'); });
    });
  }

  closeAppointment() {
    askThen('Close this appointment? It moves to Closed and no more orders can be added. All history is kept.', () => {
      void this.run(async () => { this.apply(await this.api.close(this.ref)); this.overlay.toast('Appointment closed.', 'success'); });
    });
  }

  // ───────── catalogue and cart ─────────
  onServiceSearch() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.searchCatalog(), 250);
  }

  async searchCatalog() {
    if (!this.serviceSearch.trim() && !this.category) { this.catalog.set([]); return; }
    this.searching.set(true);
    try { this.catalog.set(await this.api.catalog(this.serviceSearch.trim(), this.category || undefined)); }
    catch (e) { this.fail(e); } finally { this.searching.set(false); }
  }

  addService(item: CatalogItem) {
    const cart = this.cart();
    const hit = cart.find(l => l.item.id === item.id);
    this.cart.set(hit ? cart.map(l => l === hit ? { ...l, quantity: Math.min(99, l.quantity + 1) } : l) : [...cart, { item, quantity: 1 }]);
  }
  setQty(line: CartLine, q: number | string) {
    const n = Math.max(1, Math.min(99, Math.floor(Number(q)) || 1));
    this.cart.set(this.cart().map(l => l === line ? { ...l, quantity: n } : l));
  }
  removeService(line: CartLine) { this.cart.set(this.cart().filter(l => l !== line)); }
  inCart(item: CatalogItem) { return this.cart().some(l => l.item.id === item.id); }

  async searchMedicines() {
    const q = this.medicineSearch.trim();
    if (q.length < 2) { this.medicineHits.set([]); return; }
    try { this.medicineHits.set(await this.api.medicines(q)); } catch { this.medicineHits.set([]); }
  }
  addMedicine(name: string, form = 'Tablet') {
    const n = name.trim();
    if (!n) return;
    this.meds.set([...this.meds(), { medicineName: n, dose: '', form, route: 'Oral', frequency: '1-0-1', duration: '5 days', quantity: 10, instructions: '' }]);
    this.medicineSearch = ''; this.medicineHits.set([]);
  }
  patchMed(i: number, patch: Partial<OrderMedicine>) { this.meds.set(this.meds().map((m, k) => k === i ? { ...m, ...patch } : m)); }
  removeMed(i: number) { this.meds.set(this.meds().filter((_, k) => k !== i)); }

  async submit(allowRepeat = false): Promise<void> {
    if (this.submitting() || this.cartCount() === 0) return;
    const bad = this.meds().find(m => !m.dose.trim() || !m.frequency.trim() || !m.duration.trim() || m.quantity < 1);
    if (bad) { this.orderError.set(`Enter dose, frequency, duration and quantity for ${bad.medicineName}.`); return; }
    this.submitting.set(true); this.orderError.set('');
    try {
      const res = await this.api.orders({
        ...this.ref, requestKey: this.requestKey, priority: this.priority, allowRepeat,
        services: this.cart().map(l => ({ serviceId: l.item.id, quantity: l.quantity })), medicines: this.meds(),
      });
      this.lastResult.set(res);
      this.cart.set([]); this.meds.set([]); this.catalog.set([]); this.serviceSearch = ''; this.requestKey = crypto.randomUUID();
      this.overlay.toast(res.replayed ? 'These orders were already placed.' : 'Orders placed.', 'success');
      await this.load();
    } catch (e) {
      const err = e as ApiError;
      if (err?.code === 'DUPLICATE_ORDER') {
        this.submitting.set(false);
        if (await confirmAsk(err.message)) return this.submit(true);
        return;
      }
      this.orderError.set(errorMessage(e));
    } finally { this.submitting.set(false); }
  }

  // ───────── display helpers ─────────
  statusTone(s: string) { return s === 'Completed' ? 'success' : s === 'AwaitingPayment' ? 'warning' : s === 'Cancelled' ? 'danger' : 'info'; }
  statusLabel(s: string) { return s === 'AwaitingPayment' ? 'Awaiting payment' : s === 'ExternalSent' ? 'Sent out' : s === 'Ordered' ? 'Ordered' : s; }
  isIp() { return this.enc()?.careType === 'IP'; }
}
