import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { FloatLabel } from 'primeng/floatlabel';
import { Select } from 'primeng/select';
import { ApiSession, errorMessage } from '../../../core/services/api-session';
import { exportToCsv } from '../../../shared/export-csv';
import { Column, DataTable, HmsCell, PageRequest } from '../../../shared/ui/data-table';
import { FilterBar } from '../../../shared/ui/filter-bar';
import { Kpi, KpiGrid } from '../../../shared/ui/kpi-grid';
import { StateBlock } from '../../../shared/ui/state-block';
import { FloorDuty } from '../floor-duty/floor-duty';
import { NurseOption, NursingBoard as Board, NursingCare, NursingPatient } from '../nursing-care.service';
import { NursingCareDialog } from './nursing-care-dialog';

type Tab = 'patients' | 'floors';

@Component({
  selector: 'app-nursing-board',
  standalone: true,
  imports: [FormsModule, DatePipe, DecimalPipe, Select, FloatLabel, DataTable, HmsCell, FilterBar, KpiGrid, StateBlock, FloorDuty, NursingCareDialog],
  templateUrl: './nursing-board.html',
  styleUrls: ['../../patients/patient-view/patient-view.css', './nursing-board.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NursingBoard implements OnInit, OnDestroy {
  private readonly care = inject(NursingCare);
  private readonly router = inject(Router);
  readonly api = inject(ApiSession);

  readonly tab = signal<Tab>('patients');
  readonly board = signal<Board | null>(null);
  readonly nurses = signal<NurseOption[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly target = signal<{ patient: NursingPatient; tab: 'vitals' | 'services' | 'activity' } | null>(null);

  search = '';
  type = '';
  floorId = '';
  vitals = '';
  page = 1;
  pageSize = 25;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private seq = 0;

  readonly pageSizeOptions = [10, 25, 50];
  readonly typeOptions = [{ label: 'OP and IP', value: '' }, { label: 'OP patients', value: 'OP' }, { label: 'IP patients', value: 'IP' }];
  readonly vitalsOptions = [{ label: 'All vitals', value: '' }, { label: 'Pending', value: 'Pending' }, { label: 'Done today', value: 'Done' }];
  readonly floorOptions = computed(() => [{ label: 'All floors', value: '' }, ...(this.board()?.floors ?? []).map(f => ({ label: f.name, value: f.id }))]);

  readonly columns: Column[] = [
    { field: 'patient', header: 'Patient' }, { field: 'type', header: 'Type' }, { field: 'location', header: 'Floor / Location' },
    { field: 'nurse', header: 'Assigned nurse' }, { field: 'vitals', header: 'Vitals' }, { field: 'requests', header: 'Requests' },
  ];

  readonly rows = computed(() => this.board()?.items ?? []);
  readonly total = computed(() => this.board()?.totalCount ?? 0);
  readonly firstRow = computed(() => (this.page - 1) * this.pageSize);

  readonly patientKpis = computed<Kpi[]>(() => {
    const k = this.board()?.kpis;
    return [
      { label: 'Assigned patients', value: k?.assigned ?? 0, caption: 'On your floors today', icon: 'pi-users', tone: 'teal' },
      { label: 'OP patients', value: k?.op ?? 0, caption: 'Appointments today', icon: 'pi-user', tone: 'blue' },
      { label: 'IP patients', value: k?.ip ?? 0, caption: 'Currently admitted', icon: 'pi-home', tone: 'purple' },
      { label: 'Services added', value: k?.servicesToday ?? 0, caption: 'By nursing today', icon: 'pi-plus-circle', tone: 'sand' },
    ];
  });
  readonly workKpis = computed<Kpi[]>(() => {
    const k = this.board()?.kpis;
    return [
      { label: 'Pending vitals', value: k?.pendingVitals ?? 0, caption: 'Not recorded today', icon: 'pi-clock', tone: 'coral' },
      { label: 'Completed vitals', value: k?.completedVitals ?? 0, caption: 'Recorded today', icon: 'pi-check-circle', tone: 'teal' },
      { label: 'Laboratory requests', value: k?.labOpen ?? 0, caption: 'Awaiting results', icon: 'pi-filter', tone: 'blue' },
      { label: 'Radiology requests', value: k?.radiologyOpen ?? 0, caption: 'Awaiting reports', icon: 'pi-image', tone: 'purple' },
    ];
  });

  get canWrite() { return this.api.can('nursing.write'); }
  get restricted() { return !!this.board()?.scope.restricted; }
  get hasFilters() { return !!(this.search || this.type || this.floorId || this.vitals); }

  ngOnInit(): void {
    void this.load();
    void this.care.nurses().then(n => this.nurses.set(n)).catch(() => this.nurses.set([]));
  }
  ngOnDestroy(): void { if (this.timer) clearTimeout(this.timer); }

  async load(): Promise<void> {
    const seq = ++this.seq;
    this.loading.set(true); this.error.set('');
    try {
      const b = await this.care.board({ type: this.type, floorId: this.floorId, vitals: this.vitals, search: this.search.trim(), page: this.page, pageSize: this.pageSize });
      if (seq === this.seq) this.board.set(b);
    } catch (e) { if (seq === this.seq) this.error.set(errorMessage(e)); }
    finally { if (seq === this.seq) this.loading.set(false); }
  }

  setTab(t: Tab) { this.tab.set(t); if (t === 'patients') void this.load(); }
  onSearch(v: string) {
    this.search = v;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.page = 1; void this.load(); }, 300);
  }
  onFilter() { this.page = 1; void this.load(); }
  pickFloor(id: string) { this.floorId = this.floorId === id ? '' : id; this.onFilter(); }
  onPage(e: PageRequest) { this.page = Math.floor(e.first / e.rows) + 1; this.pageSize = e.rows; void this.load(); }
  reset() { this.search = this.type = this.floorId = this.vitals = ''; this.page = 1; void this.load(); }
  refresh() { if (!this.loading()) void this.load(); }

  open(p: NursingPatient, tab: 'vitals' | 'services' | 'activity' = 'vitals') { this.target.set({ patient: p, tab }); }
  closeCare() { this.target.set(null); }
  workspace() { void this.router.navigate(['/nursing', 'workspace']); }

  nurseNote(p: NursingPatient): string {
    return p.nurseSource === 'Vitals' ? 'Assigned for vitals' : p.nurseSource === 'Patient' ? 'Assigned to patient' : p.nurseSource === 'Floor' ? 'Floor duty' : '';
  }

  exportCsv() {
    exportToCsv('nursing-patients.csv', this.rows().map((p, i) => ({
      '#': this.firstRow() + i + 1, Patient: p.patientName, UHID: p.uhid ?? '', Type: p.type, Reference: p.reference, Floor: p.floor ?? '', Location: p.location,
      Doctor: p.doctorName ?? '', 'Assigned nurse': p.nurseName ?? '', Vitals: p.vitalsStatus, 'Open lab': p.openLab, 'Open radiology': p.openRadiology,
    })));
  }
}
