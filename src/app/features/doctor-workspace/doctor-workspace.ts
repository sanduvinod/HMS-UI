import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Select } from 'primeng/select';
import { FloatLabel } from 'primeng/floatlabel';
import { ApiSession, errorMessage } from '../../core/services/api-session';
import { Kpi, KpiGrid } from '../../shared/ui/kpi-grid';
import { FilterBar } from '../../shared/ui/filter-bar';
import { exportToCsv } from '../../shared/export-csv';
import { Column, DataTable, HmsCell, PageRequest } from '../../shared/ui/data-table';
import { StatusBadge } from '../../shared/ui/status-badge';
import { StateBlock } from '../../shared/ui/state-block';
import { Clinical } from '../clinical/clinical/clinical';
import { DoctorWorkspaceApi, WorkspaceDashboard, WorkspaceFilter, WorkspaceList, WorkspaceMe, WorkspaceRow } from './doctor-workspace-api';

interface DoctorOption { label: string; value: string }

/**
 * The doctor's day: KPI cards and status overview from live records, today's patient list (OP and IP) with filters, and the
 * old consultation-records screen under its own tab. Opening a row opens the patient workspace.
 */
@Component({
  selector: 'app-doctor-workspace',
  standalone: true,
  imports: [FormsModule, Select, FloatLabel, KpiGrid, FilterBar, DataTable, HmsCell, StatusBadge, StateBlock, Clinical],
  templateUrl: './doctor-workspace.html',
  styleUrl: './doctor-workspace.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DoctorWorkspace implements OnInit {
  private readonly api = inject(DoctorWorkspaceApi);
  private readonly session = inject(ApiSession);
  private readonly router = inject(Router);

  readonly tab = signal<'today' | 'records'>('today');
  readonly me = signal<WorkspaceMe | null>(null);
  readonly dashboard = signal<WorkspaceDashboard | null>(null);
  readonly list = signal<WorkspaceList | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly doctors = signal<DoctorOption[]>([]);

  filter: WorkspaceFilter = 'All';
  search = '';
  doctorId: string | null = null;
  page = 1;
  pageSize = 20;
  private seq = 0;

  readonly filters: { key: WorkspaceFilter; label: string }[] = [
    { key: 'All', label: 'All' }, { key: 'OP', label: 'OP' }, { key: 'IP', label: 'IP' }, { key: 'Open', label: 'Open' }, { key: 'Closed', label: 'Closed' },
  ];
  readonly columns: Column[] = [
    { field: 'patient', header: 'Patient' }, { field: 'number', header: 'Appointment no.' }, { field: 'type', header: 'Type' }, { field: 'time', header: 'Time' },
    { field: 'nurse', header: 'Assigned nurse' }, { field: 'consultation', header: 'Consultation' }, { field: 'priority', header: 'Priority' },
  ];
  readonly picker = computed(() => !!this.me() && !this.me()!.restricted && this.doctors().length > 0);
  readonly rows = computed(() => this.list()?.items ?? []);
  readonly total = computed(() => this.list()?.total ?? 0);
  readonly firstRow = computed(() => (this.page - 1) * this.pageSize);
  readonly counts = computed(() => this.list()?.counts ?? { All: 0, OP: 0, IP: 0, Open: 0, Closed: 0 });

  readonly kpis = computed<Kpi[]>(() => {
    const k = this.dashboard()?.kpis;
    return [
      { label: 'Appointments today', value: k?.totalAppointments, icon: 'pi-calendar', tone: 'blue', caption: 'Outpatient bookings, excluding cancelled' },
      { label: 'IP patients', value: k?.ipPatients, icon: 'pi-home', tone: 'purple', caption: 'Currently admitted under you' },
      { label: 'Open', value: k?.open, icon: 'pi-folder-open', tone: 'amber', caption: 'Appointments and admissions still open' },
      { label: 'Closed', value: k?.closed, icon: 'pi-check-circle', tone: 'green', caption: 'Appointments closed today' },
      { label: 'Treated today', value: k?.treatedToday, icon: 'pi-heart', tone: 'teal', caption: 'Patients with a completed consultation' },
      { label: 'Pending consultations', value: k?.pendingConsultations, icon: 'pi-clock', tone: 'rose', caption: 'Open visits not yet completed' },
    ];
  });
  readonly overview = computed<Kpi[]>(() => {
    const o = this.dashboard()?.overview;
    return [
      { label: 'Scheduled', value: o?.scheduled, icon: 'pi-calendar-plus', tone: 'blue', caption: 'Booked, not yet checked in' },
      { label: 'OP waiting', value: o?.opWaiting, icon: 'pi-users', tone: 'amber', caption: 'Checked in, waiting for you' },
      { label: 'In consultation', value: o?.inConsultation, icon: 'pi-comments', tone: 'teal' },
      { label: 'Treated', value: o?.treated, icon: 'pi-check', tone: 'green' },
      { label: 'Pending', value: o?.pending, icon: 'pi-hourglass', tone: 'rose' },
      { label: 'Closed', value: o?.closed, icon: 'pi-lock', tone: 'green' },
      { label: 'IP needing attention', value: o?.ipNeedingAttention, icon: 'pi-exclamation-triangle', tone: 'rose', caption: 'Critical vitals or not yet seen today' },
    ];
  });

  ngOnInit() {
    void this.api.me().then(m => {
      this.me.set(m);
      if (!m.restricted) {
        if (m.doctorId) this.doctorId = m.doctorId;
        void this.session.request<{ id: string; fullName: string }[]>('GET', '/doctors').then(d =>
          this.doctors.set(d.map(x => ({ label: x.fullName, value: x.id })))).catch(() => this.doctors.set([]));
      }
      void this.refresh();
    }).catch(e => { this.error.set(errorMessage(e)); this.loading.set(false); });
  }

  async refresh() {
    const seq = ++this.seq;
    this.loading.set(true); this.error.set('');
    const doctorId = this.doctorId ?? undefined;
    try {
      const [dash, list] = await Promise.all([
        this.api.dashboard(doctorId),
        this.api.patients({ filter: this.filter, search: this.search.trim(), doctorId, page: this.page, pageSize: this.pageSize }),
      ]);
      if (seq !== this.seq) return;
      this.dashboard.set(dash); this.list.set(list);
    } catch (e) { if (seq === this.seq) this.error.set(errorMessage(e)); }
    finally { if (seq === this.seq) this.loading.set(false); }
  }

  setFilter(f: WorkspaceFilter) { this.filter = f; this.page = 1; void this.refresh(); }
  onSearch(v: string) { this.search = v; this.page = 1; void this.refresh(); }
  onDoctor() { this.page = 1; void this.refresh(); }
  reset() { this.search = ''; this.filter = 'All'; this.page = 1; void this.refresh(); }
  onPage(e: PageRequest) { this.pageSize = e.rows; this.page = Math.floor(e.first / e.rows) + 1; void this.refresh(); }
  get hasFilters() { return !!this.search || this.filter !== 'All'; }

  exportCsv() {
    exportToCsv('doctor-workspace-patients.csv', this.rows().map((r, i) => ({
      '#': this.firstRow() + i + 1, 'Patient': r.patientName, 'UHID': r.uhid, 'Age': r.ageYears ?? '', 'Gender': r.gender ?? '', 'Type': r.careType,
      'Appointment / admission no.': (r.careType === 'IP' ? r.admissionNumber : r.appointmentNumber) ?? '',
      'Time / bed': r.careType === 'IP' ? (r.bed ? 'Bed ' + r.bed : '') : (r.appointmentTime ?? ''), 'Doctor': r.doctorName, 'Assigned nurse': r.nurseName ?? '',
      'Consultation': this.consultLabel(r), 'Priority': r.priority, 'State': r.state,
    })));
  }

  open(r: WorkspaceRow) {
    void this.router.navigate(['/doctor-workspace/visit'], { queryParams: { patientId: r.patientId, appointmentId: r.appointmentId ?? undefined, admissionId: r.admissionId ?? undefined } });
  }

  consultTone(r: WorkspaceRow) { return r.consultationStatus === 'Completed' ? 'success' : r.consultationStatus === 'Draft' ? 'info' : 'warning'; }
  consultLabel(r: WorkspaceRow) { return r.consultationStatus === 'None' ? 'Not started' : r.consultationStatus === 'Draft' ? 'In progress' : 'Completed'; }
  actionLabel(r: WorkspaceRow) {
    if (r.state === 'Closed') return 'View record';
    if (r.consultationStatus === 'Completed') return r.careType === 'OP' ? 'Review & close' : 'Open';
    return r.consultationStatus === 'None' && r.careType === 'OP' ? 'Start' : 'Continue';
  }
}
