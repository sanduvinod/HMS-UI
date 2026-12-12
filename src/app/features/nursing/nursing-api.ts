import { ApiSession, errorMessage, ui } from '../../core/services/api-session';
import { indentStore } from '../../shared/indents/indent-store';
import type { Indent } from '../../shared/indents/indent-store';
import type { ApiEmployeeStore } from '../employees/employees-api';
import { DEFAULT_PAGE_SIZE, LazyStoreLoader, ListQueryParams, buildQueryPath, recentDateWindow, toLocalInput, unwrapListResponse } from '../../shared/api-format';
import type { ApiInpatientStore } from '../inpatient/inpatient-api';
import { CareTask, NursingEntry, NursingStore } from './nursing-store';

interface NursingEntryDto { id: string; admissionId: string; nurseEmployeeId: string; nurseName: string; kind: string; text: string; recordedAtUtc: string }
interface CareTaskDto { id: string; admissionId: string; name: string; assigneeEmployeeId: string; assigneeName: string; priority: string; dueAtUtc: string | null; done: boolean }
interface NurseAssignmentDto { admissionId: string; nurseEmployeeId: string; nurseName: string }
interface IndentDto {
  id: string; indentNumber: string; admissionId: string; patientName: string; bedNumber: string; nurseName: string; department: string;
  item: string; quantity: number; priority: string; reference: string; note: string | null; status: string; history: string[];
}

class IdMaps {
  constructor(private inpatient: ApiInpatientStore, private employees: ApiEmployeeStore) {}
  admissionApiId(visible: string) { return (this.inpatient.admissions.find(a => a.id === visible) as { apiId?: string } | undefined)?.apiId; }
  admissionVisible(apiId: string) { return this.inpatient.admissions.find(a => (a as { apiId?: string }).apiId === apiId)?.id ?? apiId; }
  employeeApiId(visible: string) { return (this.employees.employees.find(e => e.id === visible) as { apiId?: string } | undefined)?.apiId; }
  employeeVisible(apiId: string) { return this.employees.employees.find(e => (e as { apiId?: string }).apiId === apiId)?.id ?? apiId; }
}

export class ApiNursingStore extends NursingStore {
  private entryList: NursingEntry[] = [];
  private taskList: CareTask[] = [];
  private assignments: Record<string, string> = {};
  private ids: IdMaps;
  private readonly loader: LazyStoreLoader<ListQueryParams>;

  constructor(private api: ApiSession, private inpatient: ApiInpatientStore, employees: ApiEmployeeStore) {
    super();
    this.ids = new IdMaps(inpatient, employees);
    this.loader = new LazyStoreLoader(
      cb => api.onSignedIn(cb),
      params => this.fetchPage(params),
      () => { this.entryList = []; this.taskList = []; this.assignments = {}; },
    );
  }

  override get entries(): NursingEntry[] {
    if (this.api.ready && !this.loader.isLoaded) void this.loader.ensure();
    return this.entryList ?? [];
  }
  override set entries(v: NursingEntry[]) { this.entryList = v; }
  override get tasks(): CareTask[] {
    if (this.api.ready && !this.loader.isLoaded) void this.loader.ensure();
    return this.taskList ?? [];
  }
  override set tasks(v: CareTask[]) { this.taskList = v; }
  override get assignedNurses(): Record<string, string> {
    if (this.api.ready && !this.loader.isLoaded) void this.loader.ensure();
    return this.assignments ?? {};
  }
  override set assignedNurses(v: Record<string, string>) { this.assignments = v; }

  load(params?: ListQueryParams): Promise<void> {
    return this.loader.load(params);
  }

  private async fetchPage(params?: ListQueryParams) {
    if (!this.api.can('nursing.read')) return;
    await this.inpatient.ready;
    const page = params?.page ?? 1;
    const pageSize = params?.pageSize ?? DEFAULT_PAGE_SIZE;
    const window = params?.from || params?.to || params?.date ? {} : recentDateWindow(30);
    try {
      const [entriesRaw, tasksRaw, assignmentsRaw] = await Promise.all([
        this.api.request<unknown>('GET', buildQueryPath('/nursing/entries', { page, pageSize, ...window, ...params })),
        this.api.request<unknown>('GET', buildQueryPath('/nursing/tasks', { page, pageSize, ...params })),
        this.api.request<unknown>('GET', '/nursing/assignments'),
      ]);
      const entries = unwrapListResponse<NursingEntryDto>(entriesRaw, page, pageSize).items;
      const tasks = unwrapListResponse<CareTaskDto>(tasksRaw, page, pageSize).items;
      const assignments = unwrapListResponse<NurseAssignmentDto>(assignmentsRaw, 1, 200).items;
      this.entryList = entries.map(e => ({
        id: e.id, admissionId: this.ids.admissionVisible(e.admissionId), at: new Date(e.recordedAtUtc).toLocaleString('en-IN'),
        nurse: e.nurseName, kind: e.kind, text: e.text,
      }));
      this.taskList = tasks.map(t => this.taskFromDto(t));
      this.assignments = Object.fromEntries(assignments.map(a => [this.ids.admissionVisible(a.admissionId), a.nurseName]));
    } catch (e) {
      ui.toast('Nursing records could not be loaded: ' + errorMessage(e));
    }
    ui.redraw();
  }

  private taskFromDto(t: CareTaskDto): CareTask {
    return {
      apiId: t.id, id: t.id, admissionId: this.ids.admissionVisible(t.admissionId), name: t.name, assignee: t.assigneeName,
      assigneeId: this.ids.employeeVisible(t.assigneeEmployeeId), priority: t.priority,
      due: t.dueAtUtc ? toLocalInput(t.dueAtUtc) : '', done: t.done,
    };
  }

  private fail(what: string) {
    return (e: unknown) => { ui.toast(what + ' was not saved: ' + errorMessage(e)); void this.load(); };
  }

  override entryAdded(e: NursingEntry, nurseId: string): void {
    if (e.kind === 'Care task completed') return;
    this.api.request<NursingEntryDto>('POST', '/nursing/entries', {
      admissionId: this.ids.admissionApiId(e.admissionId), nurseEmployeeId: this.ids.employeeApiId(nurseId), kind: e.kind, text: e.text,
    }).then(saved => { e.id = saved.id; }).catch(this.fail('The nursing entry')).finally(() => ui.redraw());
  }

  override taskAdded(t: CareTask): void {
    this.api.request<CareTaskDto>('POST', '/nursing/tasks', {
      admissionId: this.ids.admissionApiId(t.admissionId), name: t.name, assigneeEmployeeId: this.ids.employeeApiId(t.assigneeId),
      priority: t.priority, dueAtUtc: t.due ? new Date(t.due).toISOString() : null,
    }).then(saved => Object.assign(t, this.taskFromDto(saved))).catch(this.fail('The care task')).finally(() => ui.redraw());
  }

  override taskCompleted(t: CareTask, nurseId: string): void {
    if (!t.apiId) return;
    this.api.request<CareTaskDto>('POST', '/nursing/tasks/' + t.apiId + '/complete', { nurseEmployeeId: this.ids.employeeApiId(nurseId) })
      .catch(this.fail('Completing the task')).finally(() => ui.redraw());
  }

  override nurseAssigned(admissionId: string, nurseId: string): void {
    this.api.request<NurseAssignmentDto>('PUT', '/nursing/assignments/' + this.ids.admissionApiId(admissionId), { nurseEmployeeId: this.ids.employeeApiId(nurseId) })
      .catch(this.fail('The nurse assignment')).finally(() => ui.redraw());
  }
}

export function connectIndents(api: ApiSession, inpatient: ApiInpatientStore) {
  const store = indentStore;
  const apiIds = new Map<Indent, string>();
  const visible = (apiId: string) => inpatient.admissions.find(a => (a as { apiId?: string }).apiId === apiId)?.id ?? apiId;
  const fromDto = (d: IndentDto): Indent => ({
    id: d.indentNumber, admissionId: visible(d.admissionId), patient: d.patientName, bed: d.bedNumber, nurse: d.nurseName, department: d.department,
    item: d.item, quantity: d.quantity, priority: d.priority, reference: d.reference, note: d.note || '', status: d.status, history: d.history,
  });
  const load = async () => {
    if (!api.can('nursing.read', 'pharmacy.dispense')) { store.items = []; return; }
    await inpatient.ready;
    try {
      const path = buildQueryPath('/nursing/indents', { page: 1, pageSize: DEFAULT_PAGE_SIZE, ...recentDateWindow(30) });
      const res = unwrapListResponse<IndentDto>(await api.request<unknown>('GET', path), 1, DEFAULT_PAGE_SIZE);
      apiIds.clear();
      store.items = res.items.map(d => { const i = fromDto(d); apiIds.set(i, d.id); return i; });
    } catch (e) { ui.toast('Indents could not be loaded: ' + errorMessage(e)); }
    ui.redraw();
  };
  const create = store.create.bind(store);
  store.create = d => {
    const i = create(d);
    api.request<IndentDto>('POST', '/nursing/indents', {
      admissionId: (inpatient.admissions.find(a => a.id === d.admissionId) as { apiId?: string } | undefined)?.apiId,
      nurseName: d.nurse, department: d.department, item: d.item, quantity: d.quantity, priority: d.priority, reference: d.reference, note: d.note || null,
    }).then(saved => { Object.assign(i, fromDto(saved)); apiIds.set(i, saved.id); })
      .catch(e => { ui.toast('The indent was not saved: ' + errorMessage(e)); void load(); })
      .finally(() => ui.redraw());
    return i;
  };
  const transition = store.transition.bind(store);
  store.transition = (i, status, note) => {
    transition(i, status, note);
    const id = apiIds.get(i);
    if (!id) return;
    api.request<IndentDto>('POST', '/nursing/indents/' + id + '/transition', { status, note: note || null })
      .then(saved => Object.assign(i, fromDto(saved)))
      .catch(e => { ui.toast(i.id + ' · ' + status + ' was not saved: ' + errorMessage(e)); void load(); })
      .finally(() => ui.redraw());
  };
  store.items = [];
  api.onSignedIn(() => void load());
}
