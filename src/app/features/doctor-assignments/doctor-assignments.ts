import { Kpi, KpiGrid } from '../../shared/ui/kpi-grid';
import { exportToCsv } from '../../shared/export-csv';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Select } from 'primeng/select';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { FloatLabel } from 'primeng/floatlabel';
import { ApiSession, errorMessage, ui } from '../../core/services/api-session';
import { HospitalConfig } from '../../core/services/hospital-config';
import { Column, DataTable, HmsCell, PageRequest } from '../../shared/ui/data-table';
import { PageHeader } from '../../shared/ui/page-header';
import { StateBlock } from '../../shared/ui/state-block';

interface AssignmentDto {
  id: string; patientId: string; patientName: string; patientUhid: string; doctorId: string; doctorName: string; specialization: string;
  careType: 'OP' | 'IP'; source: string; reason: string | null; assignedAtUtc: string; assignedBy: string;
  endedAtUtc: string | null; endedBy: string | null; endReason: string | null; isActive: boolean;
}
interface AssignmentPage { items: AssignmentDto[]; totalCount: number; page: number; pageSize: number }
interface PatientHit { id: string; uhid: string; fullName: string; phone: string }

const SOURCES: Record<string, string> = {
  Manual: 'Assigned by staff', Appointment: 'Booked appointment', Admission: 'Admission', NursingHandOff: 'Nursing hand-off', Migration: 'Existing record',
};

/** Administrators and authorised staff decide which doctor looks after which patient; a doctor only ever sees the patients assigned to them. */
@Component({
  selector: 'app-doctor-assignments',
  standalone: true,
  imports: [FormsModule, Select, Dialog, InputText, FloatLabel, DataTable, HmsCell, PageHeader, StateBlock, KpiGrid],
  templateUrl: './doctor-assignments.html',
  styleUrls: ['../patients/patient-view/patient-view.css', './doctor-assignments.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DoctorAssignments implements OnInit {
  private readonly session = inject(ApiSession);
  private readonly config = inject(HospitalConfig);

  readonly canManage = computed(() => this.session.can('doctorassignments.manage'));
  readonly columns: Column[] = [
    { field: 'patient', header: 'Patient' }, { field: 'doctor', header: 'Doctor' }, { field: 'careType', header: 'Care' },
    { field: 'assigned', header: 'Assigned' }, { field: 'status', header: 'Status' },
  ];
  readonly pageSizeOptions = [10, 25, 50];
  readonly careOptions = [{ label: 'OP and IP', value: '' }, { label: 'Outpatient (OP)', value: 'OP' }, { label: 'Inpatient (IP)', value: 'IP' }];
  readonly scopeOptions = [{ label: 'Current assignments', value: true }, { label: 'Full history', value: false }];
  readonly careChoices = this.careOptions.slice(1);

  readonly rows = signal<AssignmentDto[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly pageSize = signal(25);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly saving = signal(false);

  doctorFilter = '';
  careFilter = '';
  activeOnly = true;

  readonly doctors = computed(() => this.config.doctors.filter(d => !!d.apiId && d.active !== false)
    .map(d => ({ label: `${d.name} · ${d.specialty}`, value: d.apiId as string })));
  readonly doctorFilterOptions = computed(() => [{ label: 'All doctors', value: '' }, ...this.doctors()]);
  readonly firstRow = computed(() => (this.page() - 1) * this.pageSize());

  readonly kpis = signal<Kpi[]>(this.figures(null));
  private figures(n: number[] | null): Kpi[] {
    const [all, op, ip, history] = n ?? [];
    return [
      { label: 'Current assignments', value: all, caption: 'Active now', icon: 'pi-users' },
      { label: 'Outpatient', value: op, caption: 'Active OP', icon: 'pi-user' },
      { label: 'Inpatient', value: ip, caption: 'Active IP', icon: 'pi-home' },
      { label: 'Ended', value: n ? history - all : undefined, caption: 'Closed or reassigned', icon: 'pi-history' },
    ];
  }
  private async loadFigures() {
    const count = async (query: string) => (await this.session.request<AssignmentPage>('GET', `/doctor-assignments?page=1&pageSize=1&${query}`)).totalCount;
    try {
      this.kpis.set(this.figures(await Promise.all([count('activeOnly=true'), count('activeOnly=true&careType=OP'), count('activeOnly=true&careType=IP'), count('activeOnly=false')])));
    } catch { this.kpis.set(this.figures(null)); }
  }

  // Assign / reassign dialog
  readonly dialog = signal<'assign' | 'reassign' | null>(null);
  readonly pickedPatient = signal<PatientHit | null>(null);
  readonly patientHits = signal<PatientHit[]>([]);
  readonly searching = signal(false);
  patientTerm = '';
  formDoctor = '';
  formCare = 'OP';
  formReason = '';
  fromDoctorId: string | null = null;
  private searchSeq = 0;
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  // End dialog
  readonly ending = signal<AssignmentDto | null>(null);
  endReason = '';

  // History dialog
  readonly historyFor = signal<{ id: string; name: string } | null>(null);
  readonly history = signal<AssignmentDto[]>([]);
  readonly historyLoading = signal(false);
  readonly historyError = signal('');

  ngOnInit(): void { void this.load(); void this.loadFigures(); }

  async load() {
    this.loading.set(true); this.error.set('');
    const qs = new URLSearchParams({ page: String(this.page()), pageSize: String(this.pageSize()), activeOnly: String(this.activeOnly) });
    if (this.doctorFilter) qs.set('doctorId', this.doctorFilter);
    if (this.careFilter) qs.set('careType', this.careFilter);
    try {
      const r = await this.session.request<AssignmentPage>('GET', `/doctor-assignments?${qs}`);
      this.rows.set(r.items); this.total.set(r.totalCount);
    } catch (e) { this.error.set(errorMessage(e)); }
    finally { this.loading.set(false); }
  }

  applyFilters() { this.page.set(1); void this.load(); }
  resetFilters() { this.doctorFilter = ''; this.careFilter = ''; this.activeOnly = true; this.applyFilters(); }
  onPage(e: PageRequest) { this.pageSize.set(e.rows); this.page.set(Math.floor(e.first / e.rows) + 1); void this.load(); }

  exportCsv() {
    exportToCsv('doctor-assignments.csv', this.rows().map((r, i) => ({
      '#': this.firstRow() + i + 1, 'Patient': r.patientName, 'UHID': r.patientUhid, 'Doctor': r.doctorName, 'Specialization': r.specialization ?? '', 'Care': r.careType,
      'Assigned': this.when(r.assignedAtUtc), 'Source': this.sourceLabel(r.source), 'Assigned by': r.assignedBy ?? '', 'Reason': r.reason ?? '',
      'Status': r.isActive ? 'Active' : 'Ended', 'Ended': r.isActive ? '' : this.when(r.endedAtUtc), 'Ended by': r.endedBy ?? '', 'End reason': r.endReason ?? '',
    })));
  }
  sourceLabel(s: string) { return SOURCES[s] ?? s; }
  when(utc: string | null): string {
    if (!utc) return '—';
    const d = new Date(utc.endsWith('Z') ? utc : utc + 'Z');
    return isNaN(d.getTime()) ? '—' : d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  // ---- assign / reassign ----
  openAssign() {
    this.resetForm(); this.dialog.set('assign');
  }
  openReassign(r: AssignmentDto) {
    this.resetForm();
    this.pickedPatient.set({ id: r.patientId, uhid: r.patientUhid, fullName: r.patientName, phone: '' });
    this.formCare = r.careType; this.fromDoctorId = r.doctorId;
    this.dialog.set('reassign');
  }
  private resetForm() {
    this.pickedPatient.set(null); this.patientHits.set([]); this.patientTerm = ''; this.formDoctor = ''; this.formCare = 'OP'; this.formReason = ''; this.fromDoctorId = null;
  }
  closeDialog() { this.dialog.set(null); }

  onPatientTerm(v: string) {
    this.patientTerm = v;
    clearTimeout(this.searchTimer);
    const term = v.trim();
    if (term.length < 2) { this.patientHits.set([]); return; }
    this.searchTimer = setTimeout(() => void this.searchPatients(term), 250);
  }
  private async searchPatients(term: string) {
    const seq = ++this.searchSeq;
    this.searching.set(true);
    try {
      const r = await this.session.request<{ items: PatientHit[] }>('GET', `/patients?page=1&pageSize=8&search=${encodeURIComponent(term)}`);
      if (seq === this.searchSeq) this.patientHits.set(r.items);
    } catch { if (seq === this.searchSeq) this.patientHits.set([]); }
    finally { if (seq === this.searchSeq) this.searching.set(false); }
  }
  pick(p: PatientHit) { this.pickedPatient.set(p); this.patientHits.set([]); this.patientTerm = ''; }
  clearPatient() { this.pickedPatient.set(null); }

  get canSubmit() { return !!this.pickedPatient() && !!this.formDoctor && !this.saving(); }

  async submit() {
    const p = this.pickedPatient();
    if (!p || !this.formDoctor) return;
    this.saving.set(true);
    try {
      const reason = this.formReason.trim() || null;
      if (this.dialog() === 'reassign') {
        await this.session.request('POST', '/doctor-assignments/reassign', { patientId: p.id, toDoctorId: this.formDoctor, careType: this.formCare, fromDoctorId: this.fromDoctorId, reason });
        ui.success('Patient reassigned. The previous doctor no longer sees this patient.');
      } else {
        await this.session.request('POST', '/doctor-assignments', { patientId: p.id, doctorId: this.formDoctor, careType: this.formCare, reason });
        ui.success('Patient assigned to the doctor.');
      }
      this.dialog.set(null); void this.loadFigures(); await this.load();
    } catch (e) { ui.error(errorMessage(e)); }
    finally { this.saving.set(false); }
  }

  // ---- end ----
  openEnd(r: AssignmentDto) { this.endReason = ''; this.ending.set(r); }
  async confirmEnd() {
    const r = this.ending();
    if (!r) return;
    this.saving.set(true);
    try {
      await this.session.request('POST', `/doctor-assignments/${r.id}/end`, { reason: this.endReason.trim() || null });
      ui.success('Assignment ended. The doctor no longer sees this patient.');
      this.ending.set(null); void this.loadFigures(); await this.load();
    } catch (e) { ui.error(errorMessage(e)); }
    finally { this.saving.set(false); }
  }

  // ---- history ----
  async openHistory(r: AssignmentDto) {
    this.historyFor.set({ id: r.patientId, name: r.patientName }); this.history.set([]); this.historyError.set(''); this.historyLoading.set(true);
    try { this.history.set(await this.session.request<AssignmentDto[]>('GET', `/doctor-assignments/patient/${r.patientId}/history`)); }
    catch (e) { this.historyError.set(errorMessage(e)); }
    finally { this.historyLoading.set(false); }
  }
  closeHistory() { this.historyFor.set(null); }
}
