import { ChangeDetectionStrategy, Component, DestroyRef, OnDestroy, OnInit, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Store } from '@ngrx/store';
import { filter, timer } from 'rxjs';
import { Select } from 'primeng/select';
import { Skeleton } from 'primeng/skeleton';
import { Dialog } from 'primeng/dialog';
import { Checkbox } from 'primeng/checkbox';
import { Textarea } from 'primeng/textarea';
import { InputText } from 'primeng/inputtext';
import { FloatLabel } from 'primeng/floatlabel';
import { ApiSession, ui } from '../../../core/services/api-session';
import { askThen } from '../../../shared/confirm';
import { exportToCsv } from '../../../shared/export-csv';
import { Column, DataTable, HmsCell, PageRequest } from '../../../shared/ui/data-table';
import { FilterBar } from '../../../shared/ui/filter-bar';
import { Kpi, KpiGrid } from '../../../shared/ui/kpi-grid';
import { StateBlock } from '../../../shared/ui/state-block';
import { HK_COMMON_AREAS, HK_KINDS, HK_PRIORITIES, HK_STATUSES, HkTask, hkTimeline } from '../models/hk.model';
import { HkHttpService } from '../services/hk-http.service';
import { HkActions } from '../store/hk.actions';
import { PageHeader } from '../../../shared/ui/page-header';
import {
  selectHkError, selectHkFilters, selectHkHighPending, selectHkLoading, selectHkSaving, selectHkSelected, selectHkStaff, selectHkStatusCounts,
  selectHkTasks, selectHkTotal, selectHkTotalAll,
} from '../store/hk.selectors';

export const HK_LABELS = { task: 'Task', location: 'Location', kind: 'Cleaning Type', priority: 'Priority', staff: 'Assigned Staff', status: 'Status' } as const;

type PhotoKind = 'before' | 'after';

@Component({
  selector: 'app-housekeeping',
  standalone: true,
  imports: [PageHeader, Skeleton, FormsModule, DecimalPipe, Select, Dialog, Checkbox, Textarea, InputText, FloatLabel, DataTable, HmsCell, FilterBar, KpiGrid, StateBlock],
  templateUrl: './housekeeping.html',
  styleUrls: ['../../patients/patient-view/patient-view.css', './housekeeping.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Housekeeping implements OnInit, OnDestroy {
  private readonly store = inject(Store);
  private readonly destroyRef = inject(DestroyRef);
  private readonly api = inject(ApiSession);
  private readonly http = inject(HkHttpService);
  private readonly route = inject(ActivatedRoute);

  readonly L = HK_LABELS;

  readonly tasks = this.store.selectSignal(selectHkTasks);
  readonly totalRecords = this.store.selectSignal(selectHkTotal);
  readonly totalAll = this.store.selectSignal(selectHkTotalAll);
  readonly counts = this.store.selectSignal(selectHkStatusCounts);
  readonly highPending = this.store.selectSignal(selectHkHighPending);
  readonly loading = this.store.selectSignal(selectHkLoading);
  readonly error = this.store.selectSignal(selectHkError);
  readonly filters = this.store.selectSignal(selectHkFilters);
  readonly staff = this.store.selectSignal(selectHkStaff);
  readonly selected = this.store.selectSignal(selectHkSelected);
  readonly saving = this.store.selectSignal(selectHkSaving);

  readonly pageSize = computed(() => this.filters()?.pageSize ?? 10);
  readonly page = computed(() => this.filters()?.page ?? 1);
  readonly firstRow = computed(() => (this.page() - 1) * this.pageSize());
  readonly columns: Column[] = [
    { field: 'area', header: this.L.location, sortable: true }, { field: 'kind', header: this.L.kind, sortable: true },
    { field: 'priority', header: this.L.priority, sortable: true }, { field: 'assignee', header: this.L.staff, sortable: true },
    { field: 'status', header: this.L.status, sortable: true },
  ];
  readonly kpis = computed<Kpi[]>(() => [
    { label: 'Open', value: this.openCount(), caption: 'Waiting to start', icon: 'pi-inbox', tone: 'coral' },
    { label: 'In Progress', value: this.progressCount(), caption: 'Being cleaned', icon: 'pi-sync', tone: 'blue' },
    { label: 'Awaiting Review', value: this.reviewCount(), caption: 'Needs a supervisor', icon: 'pi-verified', tone: 'purple' },
    { label: 'Approved', value: this.approvedCount(), caption: `Cleared of ${this.totalAll()} tasks`, icon: 'pi-check-circle', tone: 'teal' },
    { label: 'High Priority', value: this.highPending(), caption: 'Not approved yet', icon: 'pi-exclamation-circle', tone: 'coral' },
  ]);
  readonly openCount = computed(() => this.counts()['Open'] ?? 0);
  readonly progressCount = computed(() => this.counts()['In progress'] ?? 0);
  readonly reviewCount = computed(() => this.counts()['Awaiting review'] ?? 0);
  readonly approvedCount = computed(() => this.counts()['Approved'] ?? 0);

  readonly staffOptions = computed(() => this.staff().map(s => ({ label: `${s.name} · ${s.code}`, value: s.id })));
  readonly staffFilterOptions = computed(() => [{ label: 'All staff', value: '' }, ...this.staffOptions()]);
  readonly statusOptions = [{ label: 'All statuses', value: '' }, ...HK_STATUSES.map(s => ({ label: s, value: s }))];
  readonly priorityOptions = [{ label: 'All priorities', value: '' }, ...HK_PRIORITIES.map(s => ({ label: s, value: s }))];
  readonly kindOptions = [{ label: 'All types', value: '' }, ...HK_KINDS.map(s => ({ label: s, value: s }))];
  readonly kindChoices = HK_KINDS.map(s => ({ label: s, value: s }));
  readonly priorityChoices = HK_PRIORITIES.map(s => ({ label: s, value: s }));
  readonly areaChoices = HK_COMMON_AREAS.map(s => ({ label: s, value: s }));
  readonly pageSizeOptions = [10, 20, 50, 100];
  readonly photoKinds: PhotoKind[] = ['before', 'after'];

  search = '';
  statusFilter = '';
  priorityFilter = '';
  kindFilter = '';
  staffFilter = '';

  readonly showCreate = signal(false);
  readonly createSubmitted = signal(false);
  readonly addingArea = signal(false);
  draft = { area: '', kind: 'Routine cleaning', priority: 'Normal', assigneeId: '' };

  readonly assignTask = signal<HkTask | null>(null);
  assignTo = '';

  readonly reviewNote = signal('');
  readonly reviewSubmitted = signal(false);
  readonly taskError = signal('');
  readonly photoUrls = signal<Record<string, string>>({});
  private readonly urlCache = new Map<string, string>();
  private readonly loadingPhotos = new Set<string>();

  readonly historyTask = signal<HkTask | null>(null);
  readonly timeline = computed(() => hkTimeline(this.historyTask()?.history ?? []));
  readonly taskTimeline = computed(() => hkTimeline(this.selected()?.history ?? []));

  private openBed = '';

  get canCreate() { return this.api.can('housekeeping.write'); }
  get canWrite() { return this.api.can('housekeeping.write'); }
  get canReview() { return this.api.can('housekeeping.review'); }
  get editable() { return this.canWrite && this.selected()?.status === 'In progress'; }
  get hasFilters(): boolean { return !!(this.search || this.statusFilter || this.priorityFilter || this.kindFilter || this.staffFilter); }

  constructor() {
    effect(() => {
      const rows = this.tasks();
      if (!this.openBed || this.loading()) return;
      const bed = this.openBed;
      this.openBed = '';
      const mine = rows.filter(t => t.bedNumber.toLowerCase() === bed.toLowerCase());
      const pending = mine.find(t => t.status !== 'Approved') ?? mine[0];
      if (pending) this.openTask(pending);
    });
    effect(() => {
      const t = this.selected();
      if (!t) return;
      for (const kind of this.photoKinds) {
        const p = t[kind];
        if (!p) continue;
        const key = `${t.id}:${kind}:${p.name}`;
        if (this.urlCache.has(key) || this.loadingPhotos.has(key)) continue;
        this.loadingPhotos.add(key);
        this.http.photo(t.id, kind).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: blob => { const url = URL.createObjectURL(blob); this.urlCache.set(key, url); this.loadingPhotos.delete(key); this.photoUrls.update(m => ({ ...m, [key]: url })); },
          error: () => { this.loadingPhotos.delete(key); ui.toast(`The ${kind} photo could not be loaded.`, 'error'); },
        });
      }
    });
  }

  ngOnInit(): void {
    const bed = this.route.snapshot.queryParamMap.get('bed')?.trim() ?? '';
    const current = this.filters();
    this.search = bed || (current?.search ?? '');
    this.statusFilter = bed ? '' : current?.status ?? '';
    this.priorityFilter = bed ? '' : current?.priority ?? '';
    this.kindFilter = bed ? '' : current?.kind ?? '';
    this.staffFilter = bed ? '' : current?.assigneeId ?? '';
    this.openBed = bed;
    this.store.dispatch(HkActions.loadStaff());
    this.store.dispatch(HkActions.loadTasks({ filters: { search: this.search, status: this.statusFilter, priority: this.priorityFilter, kind: this.kindFilter, assigneeId: this.staffFilter, page: 1 } }));

    timer(60000, 60000)
      .pipe(filter(() => !this.loading() && !this.selected() && document.visibilityState === 'visible'), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.store.dispatch(HkActions.refreshTasks()));
  }

  ngOnDestroy(): void {
    for (const url of this.urlCache.values()) URL.revokeObjectURL(url);
    this.urlCache.clear();
  }

  onSearchInput(val: string): void { this.search = val; this.store.dispatch(HkActions.searchChanged({ term: val })); }
  onStatusChange(val: string): void { this.statusFilter = val ?? ''; this.store.dispatch(HkActions.loadTasks({ filters: { status: this.statusFilter, page: 1 } })); }
  onPriorityChange(val: string): void { this.priorityFilter = val ?? ''; this.store.dispatch(HkActions.loadTasks({ filters: { priority: this.priorityFilter, page: 1 } })); }
  onKindChange(val: string): void { this.kindFilter = val ?? ''; this.store.dispatch(HkActions.loadTasks({ filters: { kind: this.kindFilter, page: 1 } })); }
  onStaffChange(val: string): void { this.staffFilter = val ?? ''; this.store.dispatch(HkActions.loadTasks({ filters: { assigneeId: this.staffFilter, page: 1 } })); }

  onPage(e: PageRequest): void {
    this.store.dispatch(HkActions.loadTasks({ filters: { page: Math.floor(e.first / e.rows) + 1, pageSize: e.rows, ...(e.sortField ? { sortField: e.sortField, sortOrder: e.sortOrder } : {}) } }));
  }

  resetFilters(): void {
    this.search = this.statusFilter = this.priorityFilter = this.kindFilter = this.staffFilter = '';
    this.store.dispatch(HkActions.resetFilters());
    this.store.dispatch(HkActions.loadTasks({}));
  }

  refresh(): void { if (!this.loading()) this.store.dispatch(HkActions.refreshTasks()); }
  trackTask = (_: number, t: HkTask) => t.id;

  openCreate(): void {
    this.draft = { area: '', kind: 'Routine cleaning', priority: 'Normal', assigneeId: '' };
    this.createSubmitted.set(false);
    this.addingArea.set(false);
    this.showCreate.set(true);
  }
  startNewArea(): void { this.draft.area = ''; this.addingArea.set(true); setTimeout(() => document.getElementById('hkNewArea')?.focus(), 50); }
  pickExistingArea(): void { this.draft.area = ''; this.addingArea.set(false); }
  get areaInvalid(): boolean { return !this.draft.area.trim(); }
  saveTask(): void {
    this.createSubmitted.set(true);
    if (this.areaInvalid) return;
    this.store.dispatch(HkActions.createTask({ form: { area: this.draft.area.trim(), kind: this.draft.kind, priority: this.draft.priority, assigneeId: this.draft.assigneeId || null } }));
    this.showCreate.set(false);
  }

  openAssign(t: HkTask): void { this.assignTask.set(t); this.assignTo = t.assigneeId ?? ''; }
  confirmAssign(): void {
    const t = this.assignTask();
    if (!t || !this.assignTo) return;
    this.store.dispatch(HkActions.assignTask({ id: t.id, assigneeId: this.assignTo }));
    this.assignTask.set(null);
  }
  start(t: HkTask): void {
    if (!t.assigneeId) { this.openAssign(t); return; }
    askThen(`Start cleaning ${t.area}? It will be marked In progress for ${t.assignee}.`, () => this.store.dispatch(HkActions.startTask({ id: t.id })));
  }

  openTask(t: HkTask): void {
    this.reviewNote.set('');
    this.reviewSubmitted.set(false);
    this.taskError.set('');
    this.store.dispatch(HkActions.selectTask({ task: t }));
  }
  closeTask(): void { this.store.dispatch(HkActions.selectTask({ task: null })); }
  changeAssignee(t: HkTask, id: string | null): void {
    if ((id ?? null) !== t.assigneeId) this.store.dispatch(HkActions.assignTask({ id: t.id, assigneeId: id || null }));
  }
  toggleCheck(t: HkTask, i: number, v: boolean): void {
    const checks = t.checks.slice();
    checks[i] = v;
    this.store.dispatch(HkActions.changeChecks({ id: t.id, checks }));
  }
  photoUrl(t: HkTask, kind: PhotoKind): string {
    const p = t[kind];
    return p ? this.photoUrls()[`${t.id}:${kind}:${p.name}`] ?? '' : '';
  }
  pickPhoto(event: Event, t: HkTask, kind: PhotoKind): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) { this.taskError.set('Choose a JPEG, PNG or WebP image up to 5 MB.'); return; }
    this.taskError.set('');
    this.store.dispatch(HkActions.uploadPhoto({ id: t.id, kind, file }));
  }
  removePhoto(t: HkTask, kind: PhotoKind): void { this.store.dispatch(HkActions.removePhoto({ id: t.id, kind })); }
  submitForReview(t: HkTask): void {
    if (!t.checks.length || !t.checks.every(Boolean) || !t.before || !t.after) { this.taskError.set('Complete every checklist item and attach before and after photos.'); return; }
    this.taskError.set('');
    this.store.dispatch(HkActions.submitTask({ id: t.id }));
  }
  review(t: HkTask, approved: boolean): void {
    this.reviewSubmitted.set(true);
    const note = this.reviewNote().trim();
    if (!note) { this.taskError.set('Enter a supervisor review note.'); return; }
    this.taskError.set('');
    this.store.dispatch(HkActions.reviewTask({ id: t.id, approved, note }));
    this.reviewNote.set('');
    this.reviewSubmitted.set(false);
  }

  openHistory(t: HkTask): void { this.historyTask.set(t); }

  primary(t: HkTask): { label: string; icon: string; run: () => void } | null {
    if (t.status === 'Open') {
      if (!this.canWrite) return null;
      return t.assigneeId ? { label: 'Start', icon: 'pi-play', run: () => this.start(t) } : { label: 'Assign', icon: 'pi-user-plus', run: () => this.openAssign(t) };
    }
    if (t.status === 'In progress') return this.canWrite ? { label: 'Continue', icon: 'pi-pencil', run: () => this.openTask(t) } : null;
    if (t.status === 'Awaiting review') return this.canReview ? { label: 'Review', icon: 'pi-verified', run: () => this.openTask(t) } : null;
    return null;
  }

  exportCsv(): void {
    exportToCsv('housekeeping-tasks.csv', this.tasks().map((t, n) => ({
      '#': this.firstRow() + n + 1,
      [HK_LABELS.task]: t.number, [HK_LABELS.location]: t.area, [HK_LABELS.kind]: t.kind, [HK_LABELS.priority]: t.priority,
      [HK_LABELS.staff]: t.assignee || 'Unassigned', [HK_LABELS.status]: t.status,
    })));
  }
}
