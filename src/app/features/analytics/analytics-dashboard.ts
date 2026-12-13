import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DatePicker } from 'primeng/datepicker';
import { Select } from 'primeng/select';
import { Skeleton } from 'primeng/skeleton';
import { errorMessage } from '../../core/services/api-session';
import { BarChart } from '../../shared/charts/bar-chart';
import { DonutChart } from '../../shared/charts/donut-chart';
import { RankBars } from '../../shared/charts/rank-bars';
import { PageHeader } from '../../shared/ui/page-header';
import { StateBlock } from '../../shared/ui/state-block';
import { Column, DataTable, HmsCell } from '../../shared/ui/data-table';
import { CHART_SLICE_COLORS, compactMoney, fullMoney } from '../../shared/charts/chart-model';
import { exportToCsv } from '../../shared/export-csv';
import { urlOf } from '../../core/navigation';
import { AnalyticsApi, AnalyticsInsights, AnalyticsOverview, LiveDashboard, PeriodCompare } from './analytics-api';

type Preset = '7' | '30' | '90' | '365' | 'custom';
// "Today" is the hospital's Asia/Kolkata calendar day, whatever the browser's own time zone is.
const istDay = (): string => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const daysAgo = (n: number) => { const d = new Date(istDay() + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
const dayCount = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;

@Component({
  selector: 'app-analytics-dashboard',
  imports: [FormsModule, RouterLink, DatePicker, Select, Skeleton, PageHeader, StateBlock, BarChart, DonutChart, RankBars],
  templateUrl: './analytics-dashboard.html',
  styleUrl: './analytics-dashboard.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AnalyticsDashboard {
  private readonly api = inject(AnalyticsApi);
  private readonly destroyRef = inject(DestroyRef);

  readonly presets: { id: Preset; label: string }[] = [
    { id: '7', label: '7 days' }, { id: '30', label: '30 days' }, { id: '90', label: '90 days' }, { id: '365', label: '12 months' },
  ];
  readonly preset = signal<Preset>('30');
  readonly from = signal(daysAgo(29));
  readonly to = signal(istDay());
  readonly data = signal<AnalyticsOverview | null>(null);
  readonly live = signal<LiveDashboard | null>(null);
  readonly liveError = signal('');
  readonly liveLoading = signal(true);
  readonly department = signal<string | null>(null);
  readonly apptStatus = signal<string | null>(null);
  readonly insights = signal<AnalyticsInsights | null>(null);
  readonly insightsError = signal('');
  readonly doctorId = signal<string | null>(null);
  readonly paymentMode = signal<string | null>(null);
  readonly modeOptions = ['Cash', 'Card', 'UPI', 'Bank transfer'].map(m => ({ label: m, value: m }));
  readonly loading = signal(true);
  readonly error = signal('');
  private sequence = 0;

  readonly money = fullMoney;
  readonly compact = compactMoney;

  readonly rangeError = computed(() => {
    const f = this.from(), t = this.to();
    if (!f || !t) return 'Choose both dates.';
    if (f > t) return 'The start date must be on or before the end date.';
    if (dayCount(f, t) > 400) return 'Choose a range of up to 400 days.';
    return '';
  });

  readonly regLabels = computed(() => this.data()?.patients?.registrations.map(p => p.bucket) ?? []);
  readonly regSeries = computed(() => [{ name: 'New patients', color: 'var(--chart-2)', values: this.data()?.patients?.registrations.map(p => p.value) ?? [] }]);
  readonly ipOpLabels = computed(() => this.data()?.ipOpTrend?.map(p => p.bucket) ?? []);
  readonly ipOpSeries = computed(() => {
    const t = this.data()?.ipOpTrend ?? [];
    return [
      { name: 'OP visits', color: 'var(--chart-2)', values: t.map(p => p.outpatient) },
      { name: 'IP admissions', color: 'var(--chart-5)', values: t.map(p => p.inpatient) },
      { name: 'Discharges', color: 'var(--chart-3)', values: t.map(p => p.discharges) },
    ];
  });
  readonly revLabels = computed(() => this.data()?.revenue?.trend.map(p => p.bucket) ?? []);
  readonly revSeries = computed(() => {
    const t = this.data()?.revenue?.trend ?? [];
    return [
      { name: 'OP billing', color: 'var(--chart-2)', values: t.map(p => p.opBilling) },
      { name: 'IP billing', color: 'var(--chart-5)', values: t.map(p => p.ipBilling) },
      { name: 'Pharmacy', color: 'var(--chart-3)', values: t.map(p => p.pharmacy) },
    ];
  });
  readonly statusSlices = computed(() => (this.data()?.appointments?.byStatus ?? []).map((s, i) => ({ label: s.label, value: s.count, color: CHART_SLICE_COLORS[i % CHART_SLICE_COLORS.length] })));
  readonly genderSlices = computed(() => (this.data()?.patients?.byGender ?? []).map((s, i) => ({ label: s.label, value: s.count, color: CHART_SLICE_COLORS[i % CHART_SLICE_COLORS.length] })));
  readonly bedSlices = computed(() => (this.data()?.beds?.byStatus ?? []).map((s, i) => ({ label: s.label, value: s.count, color: CHART_SLICE_COLORS[i % CHART_SLICE_COLORS.length] })));
  readonly modeSlices = computed(() => (this.data()?.revenue?.byPaymentMode ?? []).map((s, i) => ({ label: s.label, value: s.amount, color: CHART_SLICE_COLORS[i % CHART_SLICE_COLORS.length] })));
  readonly doctorRows = computed(() => (this.data()?.appointments?.topDoctors ?? []).map(d => ({ label: d.name, value: d.appointments, hint: `${d.name} · ${d.specialization} · ${d.completed} completed` })));
  readonly specialityRows = computed(() => (this.data()?.appointments?.bySpecialization ?? []).map(s => ({ label: s.label, value: s.count })));
  readonly wardRows = computed(() => (this.data()?.beds?.byWard ?? []).map(w => ({ label: w.ward, value: w.occupied, hint: `${w.ward}: ${w.occupied} of ${w.total} beds occupied` })));
  readonly nothingAllowed = computed(() => { const d = this.data(); return !!d && !d.patients && !d.appointments && !d.admissions && !d.beds && !d.revenue && !d.outstanding; });
  readonly doctorOptions = computed(() => (this.insights()?.doctorOptions ?? []).map(d => ({ label: d.name, value: d.id })));
  readonly filtered = computed(() => !!this.doctorId() || !!this.paymentMode() || !!this.department() || !!this.apptStatus());
  readonly departmentOptions = computed(() => (this.live()?.departments ?? []).map(d => ({ label: d, value: d })));
  readonly statusOptions = ['Booked', 'Checked in', 'In consultation', 'Completed', 'Cancelled', 'No Show'].map(v => ({ label: v, value: v }));
  readonly todayColumns: Column[] = [{ field: 'time', header: 'Time' }, { field: 'patientName', header: 'Patient' }, { field: 'doctor', header: 'Doctor' }, { field: 'department', header: 'Department' }, { field: 'status', header: 'Status' }];
  readonly todayRows = computed(() => { const st = this.apptStatus(); return (this.live()?.appointments?.today ?? []).filter(a => !st || a.status === st); });
  readonly opRev = computed(() => this.data()?.revenue?.bySource.find(r => r.label === 'OP billing')?.amount ?? 0);
  readonly ipRev = computed(() => this.data()?.revenue?.bySource.find(r => r.label === 'IP billing')?.amount ?? 0);
  readonly bedOccupied = computed(() => this.live()?.beds?.byStatus.find(b => b.label === 'Occupied')?.count ?? 0);
  readonly bedAvailable = computed(() => this.live()?.beds?.byStatus.find(b => b.label === 'Available')?.count ?? 0);
  readonly bedSlicesLive = computed(() => (this.live()?.beds?.byStatus ?? []).map((s, i) => ({ label: s.label, value: s.count, color: CHART_SLICE_COLORS[i % CHART_SLICE_COLORS.length] })));
  readonly statusCount = (label: string) => this.live()?.appointments?.todayByStatus.find(s => s.label === label)?.count ?? 0;
  readonly todayLabel = computed(() => { const t = this.live()?.today ?? this.to(); return new Date(t + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); });
  readonly updatedAt = computed(() => { const g = this.live()?.generatedAtUtc; return g ? new Date(g).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : ''; });
  readonly activityIcon: Record<string, string> = { patient: 'pi-user-plus', appointment: 'pi-calendar', admission: 'pi-building', discharge: 'pi-sign-out', billing: 'pi-receipt', pharmacy: 'pi-box' };
  readonly url = urlOf;
  readonly dischargeValues = computed(() => this.data()?.ipOpTrend?.map(p => p.discharges) ?? []);
  readonly weekdayLabels = computed(() => this.insights()?.operations?.byWeekday.map(w => w.label) ?? []);
  readonly weekdaySeries = computed(() => [{ name: 'Appointments', color: 'var(--chart-2)', values: this.insights()?.operations?.byWeekday.map(w => w.count) ?? [] }]);
  readonly hourLabels = computed(() => this.insights()?.operations?.byHour.map(h => h.label) ?? []);
  readonly hourSeries = computed(() => [{ name: 'Appointments', color: 'var(--chart-5)', values: this.insights()?.operations?.byHour.map(h => h.count) ?? [] }]);
  readonly modeTrendLabels = computed(() => this.insights()?.financial?.paymentModeTrend.map(p => p.bucket) ?? []);
  readonly modeTrendSeries = computed(() => {
    const f = this.insights()?.financial;
    return (f?.paymentModes ?? []).map((m, i) => ({ name: m, color: CHART_SLICE_COLORS[i % CHART_SLICE_COLORS.length], values: f!.paymentModeTrend.map(p => p.byMode[m] ?? 0) }));
  });
  readonly categoryRows = computed(() => (this.insights()?.financial?.opRevenueByCategory ?? []).map(r => ({ label: r.label, value: r.amount, hint: `${r.label}: ${r.count} item(s)` })));
  readonly serviceRows = computed(() => (this.insights()?.financial?.topServices ?? []).map(r => ({ label: r.label, value: r.amount, hint: `${r.label}: ${r.count} sold` })));
  readonly billedDoctorRows = computed(() => (this.insights()?.financial?.opBilledByDoctor ?? []).map(r => ({ label: r.label, value: r.amount, hint: `${r.label}: ${r.count} invoice(s)` })));
  readonly medicineRows = computed(() => (this.insights()?.financial?.topMedicines ?? []).map(r => ({ label: r.label, value: r.amount, hint: `${r.label}: ${r.count} unit(s)` })));
  readonly ageingRows = computed(() => (this.insights()?.financial?.outstandingAgeing ?? []).map(r => ({ label: r.label, value: r.amount, hint: `${r.label}: ${r.count} bill(s)` })));
  readonly ageingTotal = computed(() => (this.insights()?.financial?.outstandingAgeing ?? []).reduce((n, r) => n + r.amount, 0));
  readonly hasInsights = computed(() => { const i = this.insights(); return !!i && (!!i.operations || !!i.stays || !!i.financial); });
  readonly revenueEmpty = computed(() => (this.data()?.revenue?.totalCollected ?? 0) === 0);

  constructor() {
    void this.load();
    const timer = setInterval(() => { if (typeof document === 'undefined' || !document.hidden) void this.loadLive(); }, 60_000);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }

  refresh() { void this.load(); }

  choose(p: Preset) {
    this.preset.set(p);
    this.from.set(daysAgo(Number(p) - 1));
    this.to.set(istDay());
    void this.load();
  }

  filterChanged() { void this.loadInsights(); void this.loadLive(); }

  clearFilters() { this.doctorId.set(null); this.paymentMode.set(null); this.department.set(null); this.apptStatus.set(null); this.filterChanged(); }

  delta(c: PeriodCompare | null | undefined): { text: string; dir: 'up' | 'down' | 'flat' | 'none' } {
    if (!c) return { text: '', dir: 'none' };
    if (c.changePercent === null) return { text: c.current > 0 ? 'new this period' : 'no change', dir: c.current > 0 ? 'up' : 'none' };
    const p = c.changePercent;
    return { text: `${p > 0 ? '+' : ''}${p}% vs previous`, dir: p > 0 ? 'up' : p < 0 ? 'down' : 'flat' };
  }

  exportInsights() {
    const o = this.data(), i = this.insights();
    if (!o && !i) return;
    const rows: { Section: string; Item: string; Value: string | number; Detail: string }[] = [];
    const add = (Section: string, Item: string, Value: string | number, Detail = '') => rows.push({ Section, Item, Value, Detail });
    const range = `${this.from()} to ${this.to()}`;
    add('Report', 'Range', range, i ? `Previous period ${i.comparison.previousFrom} to ${i.comparison.previousTo}` : '');
    if (this.filtered()) add('Report', 'Filters', [this.doctorLabel(), this.paymentMode()].filter(Boolean).join(' / '));
    const cmp = i?.comparison;
    const pairs: [string, PeriodCompare | null | undefined][] = [['New patients', cmp?.newPatients], ['Appointments', cmp?.appointments], ['Completed appointments', cmp?.completedAppointments], ['Admissions', cmp?.admissions], ['Discharges', cmp?.discharges], ['Collected', cmp?.collected]];
    for (const [n, c] of pairs) if (c) add('Comparison', n, c.current, `previous ${c.previous}${c.changePercent === null ? '' : `, change ${c.changePercent}%`}`);
    const op = i?.operations;
    if (op) {
      add('Operations', 'Completion rate %', op.completionRate); add('Operations', 'No-show rate %', op.noShowRate);
      add('Operations', 'Cancellation rate %', op.cancellationRate); add('Operations', 'Repeat-visit rate %', op.repeatVisitRate);
      op.byWeekday.forEach(w => add('Appointments by weekday', w.label, w.count));
      op.byHour.forEach(h => add('Appointments by hour', h.label, h.count));
    }
    if (i?.stays) { add('Stays', 'Average stay (days)', i.stays.averageStayDays ?? ''); add('Stays', 'Bed turnover', i.stays.bedTurnover ?? ''); }
    const f = i?.financial;
    f?.opRevenueByCategory.forEach(r => add('OP revenue by category', r.label, r.amount, `${r.count} item(s)`));
    f?.topServices.forEach(r => add('Top services', r.label, r.amount, `${r.count} sold`));
    f?.opBilledByDoctor.forEach(r => add('OP billed by doctor', r.label, r.amount, `${r.count} invoice(s)`));
    f?.outstandingAgeing.forEach(r => add('Outstanding ageing', r.label, r.amount, `${r.count} bill(s)`));
    f?.topMedicines?.forEach(r => add('Top medicines', r.label, r.amount, `${r.count} unit(s)`));
    f?.paymentModeTrend.forEach(p => Object.entries(p.byMode).forEach(([m, v]) => add('Collections by payment mode', `${p.bucket} ${m}`, v)));
    o?.revenue?.bySource.forEach(r => add('Collections by source', r.label, r.amount));
    exportToCsv(`analytics-${this.from()}-to-${this.to()}`, rows);
  }

  private doctorLabel() { return this.doctorOptions().find(d => d.value === this.doctorId())?.label ?? ''; }

  datesChanged() {
    this.preset.set('custom');
    if (!this.rangeError()) void this.load();
  }

  async load() {
    void this.loadInsights();
    void this.loadLive();
    const mine = ++this.sequence;
    this.loading.set(true);
    this.error.set('');
    try {
      const d = await this.api.overview(this.from(), this.to());
      if (mine !== this.sequence) return;
      this.data.set(d);
    } catch (e) {
      if (mine !== this.sequence) return;
      this.error.set(errorMessage(e));
    } finally {
      if (mine === this.sequence) this.loading.set(false);
    }
  }

  private liveSequence = 0;
  async loadLive() {
    const mine = ++this.liveSequence;
    this.liveError.set('');
    this.liveLoading.set(true);
    try {
      const r = await this.api.live({ doctorId: this.doctorId() ?? undefined, department: this.department() ?? undefined });
      if (mine === this.liveSequence) this.live.set(r);
    } catch (e) {
      if (mine === this.liveSequence) this.liveError.set(errorMessage(e));
    } finally {
      if (mine === this.liveSequence) this.liveLoading.set(false);
    }
  }

  private insightSequence = 0;
  async loadInsights() {
    const mine = ++this.insightSequence;
    this.insightsError.set('');
    try {
      const r = await this.api.insights(this.from(), this.to(), { doctorId: this.doctorId() ?? undefined, paymentMode: this.paymentMode() ?? undefined });
      if (mine === this.insightSequence) this.insights.set(r);
    } catch (e) {
      if (mine === this.insightSequence) this.insightsError.set(errorMessage(e));
    }
  }
}
