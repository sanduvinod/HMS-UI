import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FloatLabel } from 'primeng/floatlabel';
import { InputText } from 'primeng/inputtext';
import { Textarea } from 'primeng/textarea';
import { Select } from 'primeng/select';
import { Column, DataTable, HmsCell } from '../../../shared/ui/data-table';
import { ApiSession, errorMessage, ui } from '../../../core/services/api-session';

interface Duty {
  id: string; floorId: string; floorName: string; nurseEmployeeId: string; nurseName: string;
  startedAtUtc: string; startedByName: string | null; receivedNotes: string | null;
  endedAtUtc: string | null; endedByName: string | null; handoverNotes: string | null; pendingTasks: string | null; handedOverToName: string | null;
}
interface Floor { id: string; name: string; description: string | null; sortOrder: number; isActive: boolean; servesOutpatients: boolean; currentDuty: Duty | null }
interface NurseOption { employeeId: string; name: string; designation: string; onDutyFloor: string | null }

type Mode = { kind: 'start' | 'handover'; floor: Floor } | null;

@Component({
  selector: 'app-floor-duty',
  standalone: true,
  imports: [FormsModule, Select, FloatLabel, InputText, Textarea, DataTable, HmsCell],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './floor-duty.html',
  styleUrl: './floor-duty.css',
})
export class FloorDuty implements OnInit {
  readonly floorColumns: Column[] = [
    { field: 'name', header: 'Floor', sortable: true }, { field: 'description', header: 'Description' }, { field: 'sortOrder', header: 'Order', sortable: true },
    { field: 'latest', header: 'Latest duty' }, { field: 'started', header: 'Started' }, { field: 'ended', header: 'Ended / status' },
  ];

  private readonly api = inject(ApiSession);
  private readonly cdr = inject(ChangeDetectorRef);

  tab: 'board' | 'history' | 'floors' = 'board';
  floors: Floor[] = [];
  nurses: NurseOption[] = [];
  history: Duty[] = [];
  recentDutyByFloor: Record<string, Duty> = {};
  recentDutyLoading = false;
  recentDutiesLoaded = false;
  viewingFloor: Floor | null = null;
  historyFloor = '';
  loading = false;
  error = '';
  notice = '';

  mode: Mode = null;
  nurseId = '';
  notes = '';
  pending = '';
  saving = false;

  editing: { id: string | null; name: string; description: string; sortOrder: number; isActive: boolean; servesOutpatients: boolean } | null = null;
  floorSubmitted = false;

  get canManageFloors() { return this.api.can('floors.manage'); }
  get canWrite() { return this.api.can('nursing.write'); }
  get activeFloors() { return this.floors.filter(f => f.isActive); }

  get nurseOptions() {
    const current = this.mode?.floor.currentDuty?.nurseEmployeeId;
    return this.nurses
      .filter(n => n.employeeId !== current)
      .map(n => ({ label: n.name + (n.onDutyFloor ? ' (on ' + n.onDutyFloor + ')' : ''), value: n.employeeId }));
  }
  get historyFloorOptions() {
    return [{ label: 'All floors', value: '' }, ...this.floors.map(f => ({ label: f.name, value: f.id }))];
  }

  ngOnInit() { void this.load(); }

  private redraw() { this.cdr.markForCheck(); ui.redraw(); }

  async load() {
    this.loading = true;
    this.error = '';
    this.redraw();
    try {
      [this.floors, this.nurses] = await Promise.all([
        this.api.request<Floor[]>('GET', '/floors'),
        this.api.request<NurseOption[]>('GET', '/floors/nurses'),
      ]);
      if (this.tab === 'history') await this.loadHistory();
      if (this.tab === 'floors') await this.loadRecentDuties();
    } catch (e) {
      this.error = errorMessage(e);
    }
    this.loading = false;
    this.redraw();
  }

  async loadHistory() {
    try {
      const q = this.historyFloor ? '?take=200&floorId=' + this.historyFloor : '?take=200';
      this.history = await this.api.request<Duty[]>('GET', '/floors/history' + q);
    } catch (e) {
      this.error = errorMessage(e);
    }
    this.redraw();
  }

  async loadRecentDuties() {
    this.recentDutyLoading = true;
    this.recentDutiesLoaded = false;
    this.redraw();
    try {
      const floors = this.floors;
      const rowsByFloor = await Promise.all(floors.map(floor =>
        this.api.request<Duty[]>('GET', '/floors/history?take=1&floorId=' + encodeURIComponent(floor.id)),
      ));
      const latestByFloor: Record<string, Duty> = {};
      rowsByFloor.forEach((rows, index) => {
        if (rows[0]) latestByFloor[floors[index].id] = rows[0];
      });
      this.recentDutyByFloor = latestByFloor;
      this.recentDutiesLoaded = true;
    } catch (e) {
      this.recentDutyByFloor = {};
      this.error = errorMessage(e);
    } finally {
      this.recentDutyLoading = false;
      this.redraw();
    }
  }

  setTab(t: 'board' | 'history' | 'floors') {
    this.tab = t;
    this.error = '';
    if (t === 'history') void this.loadHistory();
    if (t === 'floors') void this.loadRecentDuties();
    this.redraw();
  }

  viewFloor(floor: Floor) {
    this.viewingFloor = floor;
    this.redraw();
  }

  closeFloorView() {
    this.viewingFloor = null;
    this.redraw();
  }

  when(utc: string | null): string {
    if (!utc) return '';
    const d = new Date(utc.endsWith('Z') ? utc : utc + 'Z');
    return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  open(kind: 'start' | 'handover', floor: Floor) {
    this.mode = { kind, floor };
    this.nurseId = '';
    this.notes = '';
    this.pending = '';
    this.error = '';
    this.redraw();
  }
  cancel() { this.mode = null; this.redraw(); }

  async confirm(endOnly = false) {
    const m = this.mode;
    if (!m) return;
    if (m.kind === 'start' && !this.nurseId) { this.error = 'Choose the nurse taking this floor.'; this.redraw(); return; }
    if (m.kind === 'handover' && !endOnly && !this.nurseId) { this.error = 'Choose the incoming nurse, or use End duty.'; this.redraw(); return; }
    if (m.kind === 'handover' && !endOnly && !this.notes.trim()) { this.error = 'Write handover notes for the incoming nurse.'; this.redraw(); return; }
    this.saving = true;
    this.error = '';
    this.redraw();
    try {
      if (m.kind === 'start') {
        await this.api.request('POST', '/floors/' + m.floor.id + '/duty', { nurseEmployeeId: this.nurseId, notes: this.notes.trim() || null });
        this.notice = 'Duty started on ' + m.floor.name + '.';
      } else {
        await this.api.request('POST', '/floors/' + m.floor.id + '/handover', {
          toNurseEmployeeId: endOnly ? null : this.nurseId,
          handoverNotes: this.notes.trim() || null,
          pendingTasks: this.pending.trim() || null,
        });
        this.notice = endOnly ? 'Duty ended on ' + m.floor.name + '.' : m.floor.name + ' handed over.';
      }
      this.mode = null;
      await this.load();
    } catch (e) {
      this.error = errorMessage(e);
    }
    this.saving = false;
    this.redraw();
  }

  editFloor(f?: Floor) {
    this.viewingFloor = null;
    this.editing = f
      ? { id: f.id, name: f.name, description: f.description ?? '', sortOrder: f.sortOrder, isActive: f.isActive, servesOutpatients: f.servesOutpatients }
      : { id: null, name: '', description: '', sortOrder: (this.floors.at(-1)?.sortOrder ?? 0) + 1, isActive: true, servesOutpatients: false };
    this.floorSubmitted = false;
    this.error = '';
    this.redraw();
  }

  async saveFloor() {
    const e = this.editing;
    if (!e) return;
    this.floorSubmitted = true;
    if (!e.name.trim()) { this.error = 'Enter a floor name.'; this.redraw(); return; }
    this.saving = true;
    this.redraw();
    try {
      const body = { name: e.name.trim(), description: e.description.trim() || null, sortOrder: Number(e.sortOrder) || 0, isActive: e.isActive, servesOutpatients: e.servesOutpatients };
      if (e.id) await this.api.request('PUT', '/floors/' + e.id, body);
      else await this.api.request('POST', '/floors', body);
      this.notice = 'Floor saved.';
      this.editing = null;
      await this.load();
    } catch (err) {
      this.error = errorMessage(err);
    }
    this.saving = false;
    this.redraw();
  }
}
