import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Select } from 'primeng/select';
import { FloatLabel } from 'primeng/floatlabel';
import { DatePicker } from 'primeng/datepicker';
import { HospitalConfig, localDay } from '../../../core/services/hospital-config';
import { urlOf } from '../../../core/navigation';
import { PatientStore } from '../../patients/patient-store';
import { AppointmentStore } from '../../appointments/appointment-store';
import { InvoiceStore } from '../../op-billing/invoice-store';
import { InpatientStore } from '../../inpatient/inpatient-store';
import { PharmacyStore } from '../../pharmacy/pharmacy-store';
import { HousekeepingStore } from '../../housekeeping/housekeeping-store';
import { FinanceSources } from '../../../core/services/finance-sources';
import { Skeleton } from 'primeng/skeleton';
import { Column, DataTable, HmsCell } from '../../../shared/ui/data-table';
import { MembershipStore } from '../../memberships/membership-store';
import { membershipStatus } from '../../memberships/membership-model';
import { NursingStore } from '../../nursing/nursing-store';
import { OperationsStore } from '../../operations/operations-store';
import { paid } from '../../operations/operations-model';
import { EmployeeStore } from '../../employees/employee-store';
import { ApiSession, ui } from '../../../core/services/api-session';

export interface HistoryRow {
  module: string;
  id: string;
  description: string;
  status: string;
  date: string;
}
export type Period = 'today' | 'week' | 'month' | 'year' | 'custom';
interface Slice {
  label: string;
  value: number;
  color: string;
}
const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const shortDay = (day: string) => {
  const d = new Date(day + 'T00:00:00');
  return d.getDate() + ' ' + d.toLocaleString('en-IN', { month: 'short' });
};
const ageOf = (dob: string, today: string) => {
  const b = new Date(dob + 'T00:00:00'), t = new Date(today + 'T00:00:00');
  let a = t.getFullYear() - b.getFullYear();
  if (t.getMonth() < b.getMonth() || (t.getMonth() === b.getMonth() && t.getDate() < b.getDate())) {
    a--;
  }
  return a;
};
const pct = (part: number, total: number) => total ? Math.round(part / total * 100) : 0;
const conic = (slices: Slice[]) => {
  const total = slices.reduce((s, x) => s + x.value, 0);
  if (!total) {
    return 'conic-gradient(var(--chart-track) 0 100%)';
  }
  let at = 0;
  return 'conic-gradient(' + slices.filter(s => s.value > 0).map(s => {
    const from = at;
    at += s.value / total * 100;
    return `${s.color} ${from}% ${at}%`;
  }).join(',') + ')';
};

@Component({
  selector: 'app-dashboard',
  imports: [Select, FloatLabel, FormsModule, DatePicker, Skeleton, DataTable, HmsCell],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class Dashboard {
  readonly appointmentColumns: Column[] = [{ field: 'time', header: 'Time' }, { field: 'patientName', header: 'Patient' }, { field: 'doctorName', header: 'Doctor' }, { field: 'status', header: 'Status' }];
  readonly admissionColumns: Column[] = [{ field: 'patient', header: 'Patient' }, { field: 'bedId', header: 'Bed' }, { field: 'ward', header: 'Ward' }, { field: 'status', header: 'Status' }];

  readonly historyModuleOptions = ['Appointments', 'OP billing', 'Admissions', 'Pharmacy', 'Consultation', 'Discharge summary'];
  loading = false;
  private readonly config = inject(HospitalConfig);
  private readonly router = inject(Router);
  private readonly patientStore = inject(PatientStore);
  readonly appointmentStore = inject(AppointmentStore);
  readonly invoiceStore = inject(InvoiceStore);
  readonly inpatient = inject(InpatientStore);
  readonly pharmacy = inject(PharmacyStore);
  readonly housekeeping = inject(HousekeepingStore);
  private readonly finance = inject(FinanceSources);
  private readonly membershipStore = inject(MembershipStore);
  private readonly nursingStore = inject(NursingStore);
  private readonly operationsStore = inject(OperationsStore);
  private readonly employeeStore = inject(EmployeeStore);
  private readonly api = inject(ApiSession);

  constructor() {
    this.loadPharmacyTotals();
    this.api.onSignedIn(() => { this.pharmacyAsked = ''; this.pharmacyServer = null; this.loadPharmacyTotals(); });
  }

  get activeMemberships() { return this.membershipStore.memberships.filter(m => membershipStatus(m, this.today) === 'Active'); }
  get membershipsSold() { return this.membershipStore.memberships.filter(m => this.inRange(m.start)); }
  get openCareTasks() { return this.nursingStore.tasks.filter(t => !t.done); }
  get overdueCareTasks() { return this.openCareTasks.filter(t => t.due && t.due.slice(0, 10) < this.today); }
  get openCleaning() { return this.housekeeping.tasks.filter(t => t.status !== 'Approved'); }
  get cleaningToReview() { return this.housekeeping.tasks.filter(t => t.status === 'Awaiting review'); }
  get employeeCount() { return this.employeeStore.employees.length; }
  get openWorkTasks() { return this.operationsStore.tasks.filter(t => ['Assigned', 'In progress', 'Blocked'].includes(t.status)); }
  register(module: string, open: string[]) {
    const all = this.operationsStore.records.filter(r => r.module === module);
    return { total: all.length, open: all.filter(r => open.includes(r.status)).length };
  }
  get mrd() { return this.register('MRD', ['Pending']); }
  get insurance() { return this.register('Insurance / TPA', ['Draft', 'Submitted', 'Query']); }
  get theatre() { return this.register('Operation theatre', ['Scheduled', 'In progress']); }
  get equipment() { return this.register('Equipment', ['Maintenance', 'Out of service']); }

  get cashEntries() { return this.finance.cashEntries().filter(e => this.inRange(e.date)); }
  get cashIn() { return this.cashEntries.filter(e => e.direction === 'In').reduce((s, e) => s + e.amount, 0); }
  get cashOut() { return this.cashEntries.filter(e => e.direction === 'Out').reduce((s, e) => s + e.amount, 0); }

  mode: 'dashboard' | 'history' = 'dashboard';
  patientId = '';

  get patients() { return this.patientStore.list(); }
  get patientCount() { return this.patients.length; }
  get doctors() { return this.config.doctors; }
  get appointmentRows() { return this.appointmentStore.list(); }
  get invoices() { return this.invoiceStore.list(); }
  bedCount(state: string) { return this.inpatient.beds.filter(b => b.state === state).length; }
  billMoney(paise: number) { return Math.abs(paise) >= 1e9 ? this.crore(paise) : this.full(paise); }
  full(paise: number) { return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(paise / 100); }
  crore(paise: number) { return '₹ ' + (paise / 1e9).toFixed(2) + ' Cr'; }
  go(key: string) { void this.router.navigateByUrl(urlOf(key)); }

  module = '';
  get today() {
    return localDay();
  }
  period: Period = 'today';
  from = localDay();
  to = localDay();
  readonly periods: {
    id: Period;
    label: string;
  }[] = [{ id: 'today', label: 'Today' }, { id: 'week', label: 'Week' }, { id: 'month', label: 'Month' }, { id: 'year', label: 'Year' }, { id: 'custom', label: 'Custom' }];
  setPeriod(p: Period) {
    this.period = p;
    if (p === 'custom') {
      return;
    }
    const t = new Date();
    const end = iso(t);
    let start = end;
    if (p === 'week') {
      const s = new Date(t);
      s.setDate(s.getDate() - 6);
      start = iso(s);
    }
    if (p === 'month') {
      start = iso(new Date(t.getFullYear(), t.getMonth(), 1));
    }
    if (p === 'year') {
      start = iso(new Date(t.getFullYear(), 0, 1));
    }
    this.from = start;
    this.to = end;
    this.loadPharmacyTotals();
  }
  datesChanged() {
    this.period = 'custom';
    if (this.from && this.to && this.from > this.to) {
      [this.from, this.to] = [this.to, this.from];
    }
    this.loadPharmacyTotals();
  }
  inRange(day?: string) {
    return !!day && day >= this.from && day <= this.to;
  }
  get rangeLabel() {
    return this.period === 'today' ? 'today' : this.period === 'week' ? 'last 7 days' : this.period === 'month' ? 'this month' : this.period === 'year' ? 'this year' : 'in range';
  }
  money(paise: number) {
    return Math.abs(paise) >= 1e9 ? this.crore(paise) : '₹ ' + Math.round(paise / 100).toLocaleString('en-IN');
  }
  get visits() {
    return this.appointmentRows.filter(a => a.date === this.today && a.status !== 'Cancelled').sort((a, b) => a.time.localeCompare(b.time));
  }
  get rangeAppointments() {
    return this.appointmentRows.filter(a => this.inRange(a.date));
  }
  get activeAppointments() {
    return this.rangeAppointments.filter(a => a.status !== 'Cancelled');
  }
  get opInvoices() {
    return this.invoices.filter(i => this.inRange(i.issuedDay));
  }
  get ipBills() {
    return this.inpatient.admissions.filter(a => !!a.final && this.inRange(a.closedDay));
  }
  get pharmacySales() {
    return this.pharmacy.sales.filter(s => this.inRange(s.issuedDay));
  }
  get newAdmissions() {
    return this.inpatient.admissions.filter(a => this.inRange(a.admittedDay));
  }
  get discharges() {
    return this.inpatient.admissions.filter(a => a.status === 'Discharged' && this.inRange(a.closedDay));
  }
  sum<T>(rows: T[], value: (r: T) => number) {
    return rows.reduce((s, r) => s + value(r), 0);
  }
  get opTotal() {
    return this.sum(this.opInvoices, i => i.total);
  }
  get ipTotal() {
    return this.sum(this.ipBills, a => a.final!.total);
  }
  private pharmacyServer: { from: string; to: string; revenue: number; count: number } | null = null;
  private pharmacyAsked = '';
  private get pharmacyCounted() {
    const s = this.pharmacyServer;
    return s && s.from === this.from && s.to === this.to ? s : null;
  }
  get pharmacyBills() { return this.pharmacyCounted?.count ?? this.pharmacySales.length; }
  private loadPharmacyTotals() {
    const key = this.from + '|' + this.to;
    if (!this.api.ready || !this.api.can('pharmacy.dispense') || key === this.pharmacyAsked || !this.from || !this.to) { return; }
    this.pharmacyAsked = key;
    const [from, to] = [this.from, this.to];
    this.api.request<{ revenue: number; saleCount: number }>('GET', '/pharmacy/dashboard?from=' + from + '&to=' + to)
      .then(d => { this.pharmacyServer = { from, to, revenue: Math.round(d.revenue * 100), count: d.saleCount }; ui.redraw(); })
      .catch(() => { this.pharmacyAsked = ''; });
  }
  get pharmacyTotal() {
    return this.pharmacyCounted?.revenue ?? this.sum(this.pharmacySales, s => s.total);
  }
  get bedSlices(): Slice[] {
    const c = (s: string) => this.bedCount(s);
    return [{ label: 'Occupied', value: c('Occupied'), color: 'var(--chart-1)' }, { label: 'Available', value: c('Available'), color: 'var(--chart-3)' }, { label: 'Cleaning', value: c('Cleaning required'), color: 'var(--chart-4)' }, { label: 'Out of service', value: c('Out of service'), color: 'var(--muted)' }];
  }
  get occupancy() {
    const beds = this.inpatient.beds;
    const usable = beds.filter(b => b.state !== 'Out of service').length;
    return pct(beds.filter(b => b.state === 'Occupied').length, usable);
  }
  get bedRing() {
    const occupied = this.bedCount('Occupied');
    const total = this.inpatient.beds.length;
    return conic([{ label: '', value: occupied, color: 'var(--chart-1)' }, { label: '', value: total - occupied, color: 'var(--chart-track)' }]);
  }
  get statusSlices(): Slice[] {
    const n = (s: string) => this.rangeAppointments.filter(a => a.status === s).length;
    return [{ label: 'Booked', value: n('Booked'), color: 'var(--chart-2)' }, { label: 'Checked in', value: n('Checked in'), color: 'var(--chart-3)' }, { label: 'Completed', value: n('Completed'), color: 'var(--chart-4)' }, { label: 'Cancelled', value: n('Cancelled'), color: 'var(--chart-6)' }];
  }
  get statusRing() {
    return conic(this.statusSlices);
  }
  get trendDays() {
    const end = new Date((this.to || localDay()) + 'T00:00:00');
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(end);
      d.setDate(d.getDate() - 6 + i);
      return iso(d);
    });
  }
  dayRevenue(day: string) {
    return this.sum(this.invoices.filter(i => i.issuedDay === day), i => i.total) + this.sum(this.inpatient.admissions.filter(a => a.final && a.closedDay === day), a => a.final!.total) + this.sum(this.pharmacy.sales.filter(s => s.issuedDay === day), s => s.total);
  }
  get revenueBars() {
    const values = this.trendDays.map(d => ({ day: d, label: shortDay(d), value: this.dayRevenue(d) }));
    const max = Math.max(...values.map(v => v.value), 1);
    return values.map(v => ({ ...v, height: v.value ? Math.max(4, Math.round(v.value / max * 100)) : 2 }));
  }
  get opIpTrend() {
    const op = this.trendDays.map(d => this.appointmentRows.filter(a => a.date === d && a.status !== 'Cancelled').length);
    const ip = this.trendDays.map(d => this.inpatient.admissions.filter(a => a.admittedDay === d).length);
    const max = Math.max(...op, ...ip, 1);
    const pts = (v: number[]) => v.map((y, i) => `${Math.round(10 + i * (260 / 6))},${Math.round(90 - y / max * 76)}`).join(' ');
    const items = this.trendDays.map((d, i) => ({
      label: String(+d.slice(8)),
      opVal: op[i],
      ipVal: ip[i],
      opHeight: op[i] ? Math.max(8, Math.round(op[i] / max * 100)) : 2,
      ipHeight: ip[i] ? Math.max(8, Math.round(ip[i] / max * 100)) : 2,
    }));
    return { op: pts(op), ip: pts(ip), opArea: '10,90 ' + pts(op) + ' 270,90', labels: this.trendDays.map(d => String(+d.slice(8))), opTotal: op.reduce((a, b) => a + b, 0), ipTotal: ip.reduce((a, b) => a + b, 0), items };
  }
  get departmentVisits() {
    const counts = new Map<string, number>();
    for (const a of this.activeAppointments) {
      const d = this.doctors.find(x => x.id === a.doctorId);
      const k = d?.specialty || 'Other';
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    const rows = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 5);
    const max = Math.max(...rows.map(r => r[1]), 1);
    return rows.map(([name, value]) => ({ name, value, width: Math.round(value / max * 100) }));
  }
  get genderSlices(): Slice[] {
    const n = (f: (s: string) => boolean) => this.patients.filter(p => f(p.sex)).length;
    return [{ label: 'Male', value: n(s => s === 'Male'), color: 'var(--chart-2)' }, { label: 'Female', value: n(s => s === 'Female'), color: 'var(--chart-6)' }, { label: 'Other', value: n(s => s !== 'Male' && s !== 'Female'), color: 'var(--chart-5)' }];
  }
  get genderRing() {
    return conic(this.genderSlices);
  }
  get revenueSlices(): Slice[] {
    const colors = ['var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-6)', 'var(--chart-5)', 'var(--chart-1)'];
    const by = new Map<string, number>();
    for (const i of this.opInvoices) {
      let allocated = 0, gross = 0;
      i.lines.forEach((l, index) => {
        gross += Math.round(l.price * 100) * l.quantity;
        const v = (index === i.lines.length - 1 ? i.total : Math.round(gross * i.total / (i.subtotal || 1))) - allocated;
        allocated += v;
        const k = l.category === 'Consultation' ? 'OP Consultation' : l.category;
        by.set(k, (by.get(k) || 0) + v);
      });
    }
    if (this.ipTotal) {
      by.set('IP Billing', (by.get('IP Billing') || 0) + this.ipTotal);
    }
    if (this.pharmacyTotal) {
      by.set('Pharmacy', (by.get('Pharmacy') || 0) + this.pharmacyTotal);
    }
    const rows = [...by].sort((a, b) => b[1] - a[1]);
    const top = rows.slice(0, 5);
    const rest = rows.slice(5).reduce((s, r) => s + r[1], 0);
    if (rest) {
      top.push(['Others', rest]);
    }
    return top.map(([label, value], i) => ({ label, value, color: colors[i % colors.length] }));
  }
  get revenueTotal() {
    return this.revenueSlices.reduce((s, x) => s + x.value, 0);
  }
  get revenueRing() {
    return conic(this.revenueSlices);
  }
  get ageGroups() {
    const groups = [{ label: '0–18', min: 0, max: 18 }, { label: '19–30', min: 19, max: 30 }, { label: '31–45', min: 31, max: 45 }, { label: '46–60', min: 46, max: 60 }, { label: '60+', min: 61, max: 200 }];
    const ages = this.patients.filter(p => p.dob).map(p => ageOf(p.dob, this.today));
    const rows = groups.map(g => ({ label: g.label, share: pct(ages.filter(a => a >= g.min && a <= g.max).length, ages.length) }));
    const max = Math.max(...rows.map(r => r.share), 1);
    return rows.map(r => ({ ...r, height: r.share ? Math.max(8, Math.round(r.share / max * 100)) : 4 }));
  }
  get conversion() {
    const booked = this.activeAppointments.length;
    const done = this.activeAppointments.filter(a => a.status === 'Completed').length;
    return { booked, done, rate: pct(done, booked) };
  }
  get gauge() {
    return `conic-gradient(from 270deg at 50% 100%,var(--chart-success) 0deg,var(--chart-success-hover) ${this.conversion.rate * 1.8}deg,var(--chart-track) ${this.conversion.rate * 1.8}deg 180deg,transparent 180deg)`;
  }
  share(value: number, slices: Slice[]) {
    return pct(value, slices.reduce((s, x) => s + x.value, 0));
  }
  get recentAppointments() {
    return [...this.rangeAppointments].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).slice(0, 5);
  }
  get recentAdmissions() {
    return [...this.inpatient.admissions].reverse().slice(0, 5).map(a => ({ ...a, ward: this.inpatient.beds.find(b => b.id === a.bedId)?.ward || '—' }));
  }
  initials(name: string) {
    return name.split(' ').filter(Boolean).slice(0, 2).map(s => s[0]).join('');
  }
  get monthly() {
    const now = new Date();
    const m0 = iso(new Date(now.getFullYear(), now.getMonth(), 1)), m1 = iso(new Date(now.getFullYear(), now.getMonth() + 1, 0));
    const p0 = iso(new Date(now.getFullYear(), now.getMonth() - 1, 1)), p1 = iso(new Date(now.getFullYear(), now.getMonth(), 0));
    const inM = (d: string | undefined, a: string, b: string) => !!d && d >= a && d <= b;
    const measure = (a: string, b: string) => ({ op: this.appointmentRows.filter(x => x.status !== 'Cancelled' && inM(x.date, a, b)).length, adm: this.inpatient.admissions.filter(x => inM(x.admittedDay, a, b)).length,
      rev: this.sum(this.invoices.filter(i => inM(i.issuedDay, a, b)), i => i.total) + this.sum(this.inpatient.admissions.filter(x => x.final && inM(x.closedDay, a, b)), x => x.final!.total) + this.sum(this.pharmacy.sales.filter(s => inM(s.issuedDay, a, b)), s => s.total) });
    const cur = measure(m0, m1), prev = measure(p0, p1);
    const change = (c: number, p: number) => p ? { text: (c >= p ? '+' : '') + Math.round((c - p) / p * 100) + '%', up: c >= p } : c ? { text: 'New', up: true } : { text: '0%', up: true };
    return [{ icon: '↗', label: 'OP visits', ...change(cur.op, prev.op) }, { icon: '▣', label: 'Admissions', ...change(cur.adm, prev.adm) }, { icon: '₹', label: 'Revenue', ...change(cur.rev, prev.rev) }];
  }
  get records(): HistoryRow[] {
    const id = this.patientId;
    return [
      ...this.appointmentRows.filter(a => a.patientId === id).slice().reverse().map(a => ({ module: 'Appointments', id: a.id, description: a.doctorName, status: a.status, date: a.date + ' ' + a.time })),
      ...this.invoices.filter(b => b.patient.id === id).map(b => ({ module: 'OP billing', id: b.number, description: this.billMoney(b.total) + ' · Due ' + this.billMoney(b.due), status: b.due ? 'Balance due' : 'Paid', date: b.date })),
      ...this.inpatient.admissions.filter(a => a.patient.id === id).map(a => ({ module: 'Admissions', id: a.id, description: a.doctor + ' · Bed ' + a.bedId, status: a.status, date: a.at })),
      ...this.pharmacy.sales.filter(s => s.patient.id === id).map(s => ({ module: 'Pharmacy', id: s.id, description: this.billMoney(s.total) + ' · ' + s.lines.length + ' item(s)', status: s.returns.length ? 'Return recorded' : 'Dispensed', date: s.at }))
    ].filter(r => !this.module || r.module === this.module);
  }
}
