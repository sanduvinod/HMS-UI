import { ApiSession, errorMessage, ui } from '../../core/services/api-session';
import { DEFAULT_PAGE_SIZE, LazyStoreLoader, ListQueryParams, buildQueryPath, unwrapListResponse } from '../../shared/api-format';
import type { ApiInpatientStore } from '../inpatient/inpatient-api';
import { CleaningTask, HousekeepingStore } from './housekeeping-store';

interface HousekeepingTaskDto {
  id: string; taskNumber: string; area: string; kind: string; priority: string; assigneeEmployeeId: string | null; assigneeName: string;
  status: CleaningTask['status']; checklist: string[]; checks: boolean[]; before: { name: string } | null; after: { name: string } | null;
  bedId: string | null; bedNumber: string | null; cleaningCycle: number | null; history: string[];
}
interface HousekeepingStaffDto { id: string; employeeCode: string; name: string }

const HOUSEKEEPING_AREAS = ['Reception'];

export class ApiHousekeepingStore extends HousekeepingStore {
  private taskRows: CleaningTask[] = [];
  private staff: { id: string; label: string }[] = [];
  private photoUrls = new Map<string, string>();
  totalCount = 0;
  page = 1;
  pageSize = DEFAULT_PAGE_SIZE;
  private readonly loader: LazyStoreLoader<ListQueryParams>;

  constructor(private api: ApiSession, private inpatient: ApiInpatientStore) {
    super();
    this.serverManaged = true;
    this.loader = new LazyStoreLoader(
      cb => api.onSignedIn(cb),
      params => this.fetchPage(params),
      () => { this.taskRows = []; this.staff = []; this.totalCount = 0; this.page = 1; },
    );
    inpatient.onBedsLoaded(() => { if (this.loader.isLoaded) void this.load(); });
  }

  override get tasks(): CleaningTask[] {
    if (this.api.ready && !this.loader.isLoaded) void this.loader.ensure();
    return this.taskRows ?? [];
  }
  override set tasks(v: CleaningTask[]) { this.taskRows = v; }
  override get staffLabels(): string[] | null {
    if (this.api.ready && !this.loader.isLoaded) void this.loader.ensure();
    return (this.staff ?? []).map(s => s.label);
  }
  override set staffLabels(_v: string[] | null) {}
  override get areaLabels(): string[] | null {
    return [...this.inpatient.beds.map(b => b.ward + ' · ' + b.id), ...HOUSEKEEPING_AREAS];
  }
  override set areaLabels(_v: string[] | null) {}
  override canReview() { return this.api.can('housekeeping.review'); }

  load(params?: ListQueryParams): Promise<void> {
    return this.loader.load(params);
  }

  private async fetchPage(params?: ListQueryParams) {
    if (!this.api.can('housekeeping.read')) { this.taskRows = []; this.totalCount = 0; return; }
    const page = params?.page ?? this.page;
    const pageSize = params?.pageSize ?? this.pageSize;
    try {
      const [tasksRaw, staffRaw] = await Promise.all([
        this.api.request<unknown>('GET', buildQueryPath('/housekeeping/tasks', { page, pageSize, ...params })),
        this.api.request<unknown>('GET', '/housekeeping/staff'),
      ]);
      const tasksRes = unwrapListResponse<HousekeepingTaskDto>(tasksRaw, page, pageSize);
      const staffRes = unwrapListResponse<HousekeepingStaffDto>(staffRaw, 1, 200);
      this.staff = staffRes.items.map(s => ({ id: s.id, label: s.name + ' · ' + s.employeeCode }));
      this.taskRows = tasksRes.items.map(d => {
        const existing = this.taskRows.find(t => t.apiId === d.id);
        return existing ? Object.assign(existing, this.fromDto(d, existing)) : this.fromDto(d);
      });
      this.totalCount = tasksRes.totalCount;
      this.page = tasksRes.page;
      this.pageSize = tasksRes.pageSize;
    } catch (e) {
      ui.toast('Cleaning tasks could not be loaded: ' + errorMessage(e));
    }
    ui.redraw();
  }

  private fromDto(d: HousekeepingTaskDto, existing?: CleaningTask): CleaningTask {
    const photo = (kind: 'before' | 'after') => {
      const p = d[kind];
      if (!p) return null;
      const known = existing?.[kind];
      return { name: p.name, url: known && known.name === p.name && known.url ? known.url : this.photoUrls.get(d.id + ':' + kind + ':' + p.name) ?? '' };
    };
    const assignee = this.staff.find(s => s.id === d.assigneeEmployeeId)?.label ?? d.assigneeName;
    return {
      apiId: d.id, id: d.taskNumber, area: d.area, kind: d.kind, priority: d.priority, assignee, status: d.status,
      checks: d.checks.slice(), before: photo('before'), after: photo('after'), note: existing?.note ?? '', history: d.history.slice(),
      bedId: d.bedNumber ?? undefined, cycle: d.cleaningCycle ?? undefined,
    };
  }

  private staffId(label: string) { return this.staff.find(s => s.label === label)?.id ?? null; }

  private save(t: CleaningTask, what: string, call: () => Promise<HousekeepingTaskDto>, after?: () => void) {
    call().then(saved => { Object.assign(t, this.fromDto(saved, t)); after?.(); })
      .catch(e => { ui.toast(what + ' was not saved: ' + errorMessage(e)); void this.load(); })
      .finally(() => ui.redraw());
  }

  override created(t: CleaningTask): void {
    this.save(t, 'The cleaning task', () => this.api.request<HousekeepingTaskDto>('POST', '/housekeeping/tasks', {
      area: t.area, kind: t.kind, priority: t.priority, assigneeEmployeeId: t.assignee ? this.staffId(t.assignee) : null,
    }));
  }

  override assigned(t: CleaningTask): void {
    if (!t.apiId) return;
    this.save(t, 'The staff assignment', () => this.api.request<HousekeepingTaskDto>('PUT', '/housekeeping/tasks/' + t.apiId + '/assignee', {
      assigneeEmployeeId: t.assignee ? this.staffId(t.assignee) : null,
    }));
  }

  override started(t: CleaningTask): void {
    if (!t.apiId) return;
    this.save(t, 'Starting the task', () => this.api.request<HousekeepingTaskDto>('POST', '/housekeeping/tasks/' + t.apiId + '/start'));
  }

  override checksChanged(t: CleaningTask): void {
    if (!t.apiId) return;
    const checks = t.checks.slice();
    this.api.request<HousekeepingTaskDto>('PUT', '/housekeeping/tasks/' + t.apiId + '/checks', { checks })
      .catch(e => { ui.toast('The checklist was not saved: ' + errorMessage(e)); void this.load(); })
      .finally(() => ui.redraw());
  }

  override photoChosen(t: CleaningTask, kind: 'before' | 'after', file: File): void {
    if (!t.apiId) return;
    const form = new FormData();
    form.append('file', file, file.name);
    const url = URL.createObjectURL(file);
    this.save(t, 'The ' + kind + ' photo', () => this.api.request<HousekeepingTaskDto>('POST', '/housekeeping/tasks/' + t.apiId + '/photos/' + kind, form), () => {
      const photo = t[kind];
      if (photo) { this.photoUrls.set(t.apiId + ':' + kind + ':' + photo.name, url); photo.url = url; } else URL.revokeObjectURL(url);
    });
  }

  override photoRemoved(t: CleaningTask, kind: 'before' | 'after'): void {
    if (!t.apiId) return;
    this.save(t, 'Removing the photo', () => this.api.request<HousekeepingTaskDto>('DELETE', '/housekeeping/tasks/' + t.apiId + '/photos/' + kind));
  }

  override submitted(t: CleaningTask): void {
    if (!t.apiId) return;
    this.save(t, 'Submitting the task', () => this.api.request<HousekeepingTaskDto>('POST', '/housekeeping/tasks/' + t.apiId + '/submit'));
  }

  override reviewed(t: CleaningTask, approved: boolean, note: string): void {
    if (!t.apiId) return;
    this.save(t, 'The review', () => this.api.request<HousekeepingTaskDto>('POST', '/housekeeping/tasks/' + t.apiId + '/review', { approved, note }),
      () => { if (approved && t.bedId) void this.inpatient.load(); });
  }

  override opened(t: CleaningTask): void {
    for (const kind of ['before', 'after'] as const) {
      const photo = t[kind];
      if (!t.apiId || !photo || photo.url) continue;
      const key = t.apiId + ':' + kind + ':' + photo.name;
      this.api.blob('/housekeeping/tasks/' + t.apiId + '/photos/' + kind).then(blob => {
        const url = URL.createObjectURL(blob);
        this.photoUrls.set(key, url);
        if (t[kind] === photo) photo.url = url;
      }).catch(e => ui.toast('The ' + kind + ' photo could not be loaded: ' + errorMessage(e))).finally(() => ui.redraw());
    }
  }

  override refresh(): void { void this.load(); }
}
