import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { filter, timer } from 'rxjs';
import { Select } from 'primeng/select';
import { SelectButton } from 'primeng/selectbutton';
import { DatePicker } from 'primeng/datepicker';
import { Textarea } from 'primeng/textarea';
import { FloatLabel } from 'primeng/floatlabel';
import { ApiSession } from '../../../core/services/api-session';
import { HospitalConfig, localDay } from '../../../core/services/hospital-config';
import { Column, DataTable, HmsCell, PageRequest } from '../../../shared/ui/data-table';
import { hasAction } from '../../../shared/row-actions';
import { BulkInvoiceButton } from '../../../shared/bulk-invoice/bulk-invoice-button';
import { FilterBar } from '../../../shared/ui/filter-bar';
import { Kpi, KpiGrid } from '../../../shared/ui/kpi-grid';
import { StateBlock } from '../../../shared/ui/state-block';
import { StatusBadge } from '../../../shared/ui/status-badge';
import { exportToCsv } from '../../../shared/export-csv';
import { dateText } from '../../patients/patient-fields';
import { periodRange } from '../../patients/patient-list/patient-list';
import { AppointmentPeriod, AppointmentRow } from '../models/appointment.model';
import { APPOINTMENT_LABELS } from '../appointment-view/appointment-view';
import { AppointmentActions } from '../store/appointment.actions';
import {
  selectAppointmentFilters,
  selectAppointmentPeriodCount,
  selectAppointmentSaving,
  selectAppointmentTotal,
  selectAppointmentTotalAll,
  selectAppointments,
  selectAppointmentsError,
  selectAppointmentsLoading,
  selectStatusCounts,
} from '../store/appointment.selectors';

@Component({
  selector: 'app-appointment-list',
  standalone: true,
  imports: [BulkInvoiceButton, FormsModule, DecimalPipe, DataTable, HmsCell, FilterBar, KpiGrid, StateBlock, StatusBadge, Select, SelectButton, DatePicker, Textarea, FloatLabel],
  templateUrl: './appointment-list.html',
  styleUrls: ['./appointment-list.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppointmentList implements OnInit {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly api = inject(ApiSession);
  private readonly config = inject(HospitalConfig);

  readonly L = APPOINTMENT_LABELS;
  readonly dateText = dateText;
  readonly today = localDay();
  readonly todayDate = new Date();

  readonly has = hasAction;
  readonly rows = this.store.selectSignal(selectAppointments);
  /** Appointments ticked for the bulk Invoice button. */
  readonly picked = signal<string[]>([]);
  /** The OP invoices of the ticked appointments; an appointment that has not been billed has none yet. */
  readonly pickedInvoiceIds = computed(() => {
    const ticked = this.picked();
    return this.rows().filter(a => ticked.includes(a.apiId!) && a.invoiceId).map(a => a.invoiceId as string);
  });
  readonly unbilledPicked = computed(() => this.picked().length - this.pickedInvoiceIds().length);
  /** Opens the OPD papers of every ticked appointment (the paper itself says which ones are not completed yet). */
  opdSelected(): void { void this.router.navigate(['/appointments/opd-paper'], { queryParams: { ids: this.picked().join(',') } }); }
  onIssued(): void { this.picked.set([]); this.refresh(); }
  readonly totalRecords = this.store.selectSignal(selectAppointmentTotal);
  readonly totalAll = this.store.selectSignal(selectAppointmentTotalAll);
  readonly periodCount = this.store.selectSignal(selectAppointmentPeriodCount);
  readonly statusCounts = this.store.selectSignal(selectStatusCounts);
  readonly loading = this.store.selectSignal(selectAppointmentsLoading);
  readonly error = this.store.selectSignal(selectAppointmentsError);
  readonly filters = this.store.selectSignal(selectAppointmentFilters);
  readonly saving = this.store.selectSignal(selectAppointmentSaving);

  readonly period = computed(() => this.filters().period);
  readonly pageSize = computed(() => this.filters().pageSize);
  readonly firstRow = computed(() => (this.filters().page - 1) * this.filters().pageSize);

  readonly booked = computed(() => this.statusCounts()['Booked'] ?? 0);
  readonly checkedIn = computed(() => (this.statusCounts()['Checked in'] ?? 0) + (this.statusCounts()['In Consultation'] ?? 0));
  readonly completed = computed(() => this.statusCounts()['Completed'] ?? 0);
  readonly cancelled = computed(() => (this.statusCounts()['Cancelled'] ?? 0) + (this.statusCounts()['No Show'] ?? 0));

  search = '';
  doctorFilter = '';
  statusFilter = '';
  customFrom: string | null = null;
  customTo: string | null = null;

  cancelTarget: AppointmentRow | null = null;
  cancelReason = '';
  cancelSubmitted = false;

  readonly periodOptions: { label: string; value: AppointmentPeriod }[] = [
    { label: 'All', value: 'all' },
    { label: 'Today', value: 'today' },
    { label: 'This Week', value: 'week' },
    { label: 'This Month', value: 'month' },
    { label: 'This Year', value: 'year' },
    { label: 'Custom', value: 'custom' },
  ];

  readonly statusOptions = [
    { label: 'All statuses', value: '' },
    { label: 'Booked', value: 'Booked' },
    { label: 'Checked in', value: 'Checked in' },
    { label: 'Completed', value: 'Completed' },
    { label: 'Cancelled', value: 'Cancelled' },
  ];

  readonly pageSizeOptions = [10, 20, 50, 100];

  readonly columns: Column[] = [
    { field: 'patient', header: APPOINTMENT_LABELS.patient, sortable: true },
    { field: 'token', header: APPOINTMENT_LABELS.token, sortable: true },
    { field: 'doctor', header: APPOINTMENT_LABELS.doctor, sortable: true },
    { field: 'date', header: APPOINTMENT_LABELS.date, sortable: true },
    { field: 'time', header: APPOINTMENT_LABELS.time },
    { field: 'status', header: APPOINTMENT_LABELS.status, sortable: true },
  ];

  readonly kpis = computed<Kpi[]>(() => [
    { label: 'Appointment Directory', value: this.totalAll(), caption: 'Total Visits', icon: 'pi-calendar' },
    { label: 'Scheduled', value: this.periodCount(), caption: this.periodText(), icon: 'pi-clock' },
    { label: 'Current View', value: this.totalRecords(), caption: 'Visits Matching', icon: 'pi-search' },
    {
      label: `${APPOINTMENT_LABELS.status} split`, value: null, icon: 'pi-list-check',
      parts: [
        { label: 'Booked', value: this.booked(), tone: 'male' as const },
        { label: 'Checked in', value: this.checkedIn(), tone: 'other' as const },
        { label: 'Done', value: this.completed(), tone: 'done' as const },
        ...(this.cancelled() ? [{ label: 'Cancelled', value: this.cancelled(), tone: 'female' as const }] : []),
      ],
    },
  ]);

  readonly periodText = computed(() => {
    switch (this.period()) {
      case 'today': return 'Today';
      case 'week': return 'This Week';
      case 'month': return 'This Month';
      case 'year': return 'This Year';
      case 'custom': {
        const f = this.filters();
        return f.from || f.to ? `${dateText(f.from)} to ${dateText(f.to)}` : 'In The Chosen Dates';
      }
      default: return 'In Total';
    }
  });

  get doctorOptions() {
    return [
      { label: 'All doctors', value: '' },
      ...this.config.doctors.filter(d => d.active && d.apiId).map(d => ({ label: d.name, value: d.apiId as string })),
    ];
  }

  get canBook() { return this.api.can('appointments.create'); }
  get canChange() { return this.api.can('appointments.update_status'); }

  get hasFilters(): boolean {
    return !!(this.search || this.doctorFilter || this.statusFilter || this.period() !== 'all');
  }

  ngOnInit(): void {
    const f = this.filters();
    this.search = f.search;
    this.doctorFilter = f.doctorId;
    this.statusFilter = f.status;
    this.customFrom = f.period === 'custom' ? f.from || null : null;
    this.customTo = f.period === 'custom' ? f.to || null : null;
    this.store.dispatch(AppointmentActions.loadAppointments({ filters: { page: 1 } }));

    timer(60000, 60000)
      .pipe(
        filter(() => !this.loading() && !this.saving() && document.visibilityState === 'visible'),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(() => this.store.dispatch(AppointmentActions.refreshAppointments()));
  }

  onSearchInput(val: string): void {
    this.search = val;
    this.store.dispatch(AppointmentActions.searchChanged({ term: val }));
  }

  onDoctorChange(val: string): void {
    this.doctorFilter = val ?? '';
    this.store.dispatch(AppointmentActions.loadAppointments({ filters: { doctorId: this.doctorFilter, page: 1 } }));
  }

  onStatusChange(val: string): void {
    this.statusFilter = val ?? '';
    this.store.dispatch(AppointmentActions.loadAppointments({ filters: { status: this.statusFilter, page: 1 } }));
  }

  onPeriodChange(period: AppointmentPeriod | null): void {
    if (!period) return;
    if (period === 'custom') {
      this.store.dispatch(AppointmentActions.loadAppointments({ filters: { period: 'custom', page: 1 } }));
      return;
    }
    this.customFrom = this.customTo = null;
    const { from, to } = periodRange(period);
    this.store.dispatch(AppointmentActions.loadAppointments({ filters: { period, from, to, page: 1 } }));
  }

  onCustomDatesChange(): void {
    if (!this.customFrom && !this.customTo) return;
    this.store.dispatch(
      AppointmentActions.loadAppointments({
        filters: { period: 'custom', from: this.customFrom ?? '', to: this.customTo ?? '', page: 1 },
      })
    );
  }

  onPage(e: PageRequest): void {
    const page = Math.floor(e.first / e.rows) + 1;
    this.store.dispatch(
      AppointmentActions.loadAppointments({
        filters: { page, pageSize: e.rows, ...(e.sortField ? { sortField: e.sortField, sortOrder: e.sortOrder } : {}) },
      })
    );
  }

  resetFilters(): void {
    this.search = this.doctorFilter = this.statusFilter = '';
    this.customFrom = this.customTo = null;
    this.store.dispatch(AppointmentActions.resetFilters());
    this.store.dispatch(AppointmentActions.loadAppointments({}));
  }

  refresh(): void {
    if (this.loading()) return;
    this.store.dispatch(AppointmentActions.refreshAppointments());
  }

  initials(name: string): string {
    return name.split(' ').filter(Boolean).slice(0, 2).map(s => s[0]).join('').toUpperCase();
  }

  trackRow = (_: number, a: AppointmentRow) => a.apiId;

  get canBill() { return this.api.can('billing.create'); }
  get canOpenInvoice() { return this.api.can('billing.read'); }
  bill(a: AppointmentRow): void { void this.router.navigate(['/op-billing/new'], { queryParams: { appointment: a.apiId } }); }
  get canOpenOpd() { return this.api.can('appointments.read'); }
  opd(a: AppointmentRow): void { void this.router.navigate(['/appointments', a.apiId, 'opd-paper']); }
  invoice(a: AppointmentRow): void { if (a.invoiceId) void this.router.navigate(['/op-billing', a.invoiceId, 'view']); }
  billable(a: AppointmentRow): boolean { return !a.invoiceId && a.status !== 'Cancelled' && a.status !== 'No Show'; }
  view(a: AppointmentRow): void { void this.router.navigate(['/appointments', a.apiId, 'view']); }
  reschedule(a: AppointmentRow): void { void this.router.navigate(['/appointments', a.apiId, 'reschedule']); }
  book(): void { void this.router.navigate(['/appointments/book']); }

  advance(a: AppointmentRow): void {
    const next = a.status === 'Booked' ? 'Checked in' : a.status === 'Checked in' ? 'Completed' : '';
    if (next) this.store.dispatch(AppointmentActions.changeStatus({ apiId: a.apiId, status: next }));
  }

  requestCancel(a: AppointmentRow): void {
    this.cancelTarget = a;
    this.cancelReason = '';
    this.cancelSubmitted = false;
  }

  closeCancel(): void {
    if (this.saving()) return;
    this.cancelTarget = null;
  }

  confirmCancel(): void {
    this.cancelSubmitted = true;
    const a = this.cancelTarget;
    const reason = this.cancelReason.trim();
    if (!a || !reason) return;
    this.store.dispatch(AppointmentActions.changeStatus({ apiId: a.apiId, status: 'Cancelled', reason }));
    this.cancelTarget = null;
  }

  exportCsv(): void {
    exportToCsv(
      'appointments.csv',
      this.rows().map((a, i) => ({
        '#': this.firstRow() + i + 1,
        [APPOINTMENT_LABELS.token]: a.token,
        [APPOINTMENT_LABELS.patient]: a.patientName,
        [APPOINTMENT_LABELS.phone]: a.patientPhone,
        [APPOINTMENT_LABELS.doctor]: a.doctorName,
        [APPOINTMENT_LABELS.date]: a.date,
        [APPOINTMENT_LABELS.time]: a.time,
        [APPOINTMENT_LABELS.status]: a.status,
      }))
    );
  }
}
