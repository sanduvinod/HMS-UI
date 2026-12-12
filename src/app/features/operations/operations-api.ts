import { ApiSession, errorMessage, ui } from '../../core/services/api-session';
import { DEFAULT_PAGE_SIZE, LazyStoreLoader, ListQueryParams, buildQueryPath, localDayOf, recentDateWindow, unwrapListResponse } from '../../shared/api-format';
import type { ApiDoctorSync } from '../settings/doctors-api';
import type { ApiEmployeeStore } from '../employees/employees-api';
import type { ApiPatientStore } from '../patients/patients-api';
import { Earning, Payment, RegisterRecord, WorkTask } from './operations-model';
import { EquipmentCheckRow, OperationsStore } from './operations-store';

interface OpsPaymentDto { id: string; paymentDate: string; amount: number; mode: string; reference: string }
interface DoctorEarningDto {
  id: string; earningNumber: string; sourceNumber: string; sourceType: string; doctorId: string; doctorName: string; entitledOn: string;
  total: number; breakdown: string; payments: OpsPaymentDto[];
}
interface WorkTaskDto {
  id: string; taskNumber: string; title: string; employeeId: string; employeeName: string; floor: string; dueDate: string; priority: string;
  status: string; note: string; createdAtUtc: string; history: string[];
}
interface RegisterRecordDto { id: string; recordNumber: string; module: string; fields: Record<string, string>; status: string; createdAtUtc: string; history: string[] }
interface EquipmentCheckDto { id: string; recordId: string; checkDate: string; present: boolean; note: string }

const REGISTER_LINKS: Record<string, 'patient' | 'employee' | 'doctor'> = { patient: 'patient', owner: 'employee', doctor: 'doctor' };

export class ApiOperationsStore extends OperationsStore {
  private taskRows: WorkTask[] = [];
  private recordRows: RegisterRecord[] = [];
  private earningRows: Earning[] = [];
  private checkRows: EquipmentCheckRow[] = [];
  private ownEmployee: string | null = null;
  private readonly loader: LazyStoreLoader<ListQueryParams>;

  constructor(private api: ApiSession, private patients: ApiPatientStore, private staff: ApiEmployeeStore, private doctors: ApiDoctorSync) {
    super();
    this.serverManaged = true;
    this.loader = new LazyStoreLoader(
      cb => api.onSignedIn(cb),
      params => this.fetchPage(params),
      () => {
        this.taskRows = [];
        this.recordRows = []; this.earningRows = []; this.checkRows = []; this.ownEmployee = null;
      },
    );
  }

  override get tasks(): WorkTask[] {
    if (this.api.ready && !this.loader.isLoaded) void this.loader.ensure();
    return this.taskRows ?? [];
  }
  override set tasks(v: WorkTask[]) { this.taskRows = v; }
  override get records(): RegisterRecord[] {
    if (this.api.ready && !this.loader.isLoaded) void this.loader.ensure();
    return this.recordRows ?? [];
  }
  override set records(v: RegisterRecord[]) { this.recordRows = v; }
  override get earnings(): Earning[] {
    if (this.api.ready && !this.loader.isLoaded) void this.loader.ensure();
    return this.earningRows ?? [];
  }
  override set earnings(v: Earning[]) { this.earningRows = v; }
  override get equipmentChecks(): EquipmentCheckRow[] {
    if (this.api.ready && !this.loader.isLoaded) void this.loader.ensure();
    return this.checkRows ?? [];
  }
  override set equipmentChecks(v: EquipmentCheckRow[]) { this.checkRows = v; }
  override lockedEmployee() {
    if (this.api.ready && !this.loader.isLoaded) void this.loader.ensure();
    return this.ownEmployee;
  }

  private employeeApi(id: string) { return (this.staff.employees.find(e => e.id === id) as { apiId?: string } | undefined)?.apiId; }
  private employeeVisible(apiId: string) { return this.staff.employees.find(e => (e as { apiId?: string }).apiId === apiId)?.id ?? apiId; }
  private doctorApi(id: string) { return this.doctors.list.find(d => d.id === id)?.apiId; }
  private doctorVisible(apiId: string) { return this.doctors.list.find(d => d.apiId === apiId)?.id ?? apiId; }
  private linkToApi(kind: string, id: string) {
    return kind === 'patient' ? this.patients.apiIdFor(id) : kind === 'employee' ? this.employeeApi(id) : this.doctorApi(id);
  }
  private linkToVisible(kind: string, apiId: string) {
    return kind === 'patient' ? this.patients.visibleIdFor(apiId) : kind === 'employee' ? this.employeeVisible(apiId) : this.doctorVisible(apiId);
  }

  load(params?: ListQueryParams): Promise<void> {
    return this.loader.load(params);
  }

  private async fetchPage(params?: ListQueryParams) {
    const a = this.api;
    await Promise.all([this.patients.ready, this.doctors.ready, this.staff.ready]);
    const page = params?.page ?? 1;
    const pageSize = params?.pageSize ?? DEFAULT_PAGE_SIZE;
    const window = params?.from || params?.to || params?.date ? {} : recentDateWindow(30);
    const getList = async <T>(path: string, allowed: boolean, paged = true) => {
      if (!allowed) return [] as T[];
      const target = paged ? buildQueryPath(path, { page, pageSize, ...window, ...params }) : path;
      return unwrapListResponse<T>(await a.request<unknown>('GET', target), page, pageSize).items;
    };
    const getObj = <T>(path: string, allowed: boolean) => (allowed ? a.request<T>('GET', path) : Promise.resolve(null));
    try {
      const [earnings, tasks, scope, records] = await Promise.all([
        getList<DoctorEarningDto>('/doctor-payments', a.can('doctor_payments.read')),
        getList<WorkTaskDto>('/work-tasks', a.can('work_tasks.manage', 'work_tasks.own')),
        getObj<{ canManage: boolean; ownEmployeeId: string | null }>('/work-tasks/scope', a.can('work_tasks.manage', 'work_tasks.own')),
        getList<RegisterRecordDto>('/registers', a.can('mrd.read', 'mrd.manage', 'insurance.read', 'insurance.manage', 'theatre.read', 'theatre.manage', 'equipment.read', 'equipment.manage')),
      ]);
      this.earningRows = earnings.map(e => this.earningFromDto(e));
      this.taskRows = tasks.map(t => this.taskFromDto(t));
      this.ownEmployee = !scope || scope.canManage ? null : scope.ownEmployeeId ? this.employeeVisible(scope.ownEmployeeId) : '(no linked employee)';
      this.recordRows = records.map(r => this.recordFromDto(r));
      await this.loadChecks();
    } catch (e) {
      ui.toast('Operations data could not be loaded: ' + errorMessage(e));
    }
    ui.redraw();
  }

  private async loadChecks() {
    this.checkRows.forEach(c => { if (c.photo.startsWith('blob:')) URL.revokeObjectURL(c.photo); });
    this.checkRows = [];
    if (!this.api.can('equipment.read', 'equipment.manage')) return;
    for (const r of this.recordRows.filter(x => x.module === 'Equipment' && x.apiId)) {
      const checks = unwrapListResponse<EquipmentCheckDto>(await this.api.request<unknown>('GET', '/registers/' + r.apiId + '/checks')).items;
      for (const c of checks) {
        const row: EquipmentCheckRow = { apiId: c.id, recordId: r.id, date: c.checkDate, present: c.present, note: c.note, photo: '' };
        this.checkRows.push(row);
        this.api.blob('/registers/' + r.apiId + '/checks/' + c.id + '/photo')
          .then(b => { row.photo = URL.createObjectURL(b); ui.redraw(); })
          .catch(() => {  });
      }
    }
  }

  private payments(list: OpsPaymentDto[]): Payment[] {
    return list.map(p => ({ apiId: p.id, date: p.paymentDate, amount: Math.round(p.amount * 100), mode: p.mode, reference: p.reference }));
  }
  private earningFromDto(e: DoctorEarningDto): Earning {
    return {
      apiId: e.id, id: e.earningNumber, source: e.sourceNumber, doctorId: this.doctorVisible(e.doctorId), doctorName: e.doctorName, date: e.entitledOn,
      total: Math.round(e.total * 100), breakdown: e.breakdown, payments: this.payments(e.payments),
    };
  }
  private taskFromDto(t: WorkTaskDto): WorkTask {
    return {
      apiId: t.id, id: t.taskNumber, title: t.title, employeeId: this.employeeVisible(t.employeeId), employeeName: t.employeeName, floor: t.floor,
      due: t.dueDate, priority: t.priority, status: t.status, note: t.note, created: localDayOf(t.createdAtUtc), history: t.history.slice(),
    };
  }
  private recordFromDto(r: RegisterRecordDto): RegisterRecord {
    const fields: Record<string, string> = {};
    for (const [k, v] of Object.entries(r.fields)) fields[k] = REGISTER_LINKS[k] && v ? this.linkToVisible(REGISTER_LINKS[k], v) : v;
    return { apiId: r.id, id: r.recordNumber, module: r.module, created: localDayOf(r.createdAtUtc), fields, status: r.status, history: r.history.slice() };
  }

  override recordFromRow(r: unknown): RegisterRecord { return this.recordFromDto(r as RegisterRecordDto); }

  private save<T>(what: string, call: Promise<T>, apply: (saved: T) => void) {
    call.then(apply).catch(e => { ui.toast(what + ' was not saved: ' + errorMessage(e)); void this.load(); }).finally(() => { ui.redraw(); this.changed.next(); });
  }

  override paymentAdded(row: Earning, kind: string): void {
    const p = row.payments[row.payments.length - 1];
    if (!row.apiId || !p) return;
    const body = { paymentDate: p.date, amount: p.amount / 100, mode: p.mode, reference: p.reference || null };
    this.save('The doctor payment', this.api.request<DoctorEarningDto>('POST', '/doctor-payments/' + row.apiId + '/payments', body),
      saved => Object.assign(row, this.earningFromDto(saved)));
  }

  override taskAdded(t: WorkTask): void {
    this.save('The task', this.api.request<WorkTaskDto>('POST', '/work-tasks', {
      title: t.title, employeeId: this.employeeApi(t.employeeId), floor: t.floor, dueDate: t.due, priority: t.priority, note: t.note || null,
    }), saved => Object.assign(t, this.taskFromDto(saved)));
  }

  override taskMoved(t: WorkTask, status: string, note: string): void {
    if (!t.apiId) return;
    this.save(t.id + ' · ' + status, this.api.request<WorkTaskDto>('POST', '/work-tasks/' + t.apiId + '/status', { status, note: note || null }),
      saved => Object.assign(t, this.taskFromDto(saved)));
  }

  override earningAdded(e: Earning): void {
    this.save('The doctor share', this.api.request<DoctorEarningDto>('POST', '/doctor-payments', { sourceNumber: e.source, doctorId: this.doctorApi(e.doctorId) }),
      saved => Object.assign(e, this.earningFromDto(saved)));
  }

  override recordAdded(r: RegisterRecord): void {
    const fields: Record<string, string> = {};
    for (const [k, v] of Object.entries(r.fields)) fields[k] = REGISTER_LINKS[k] && v ? this.linkToApi(REGISTER_LINKS[k], v) ?? '' : v;
    this.save('The ' + r.module + ' record', this.api.request<RegisterRecordDto>('POST', '/registers', { module: r.module, fields }),
      saved => Object.assign(r, this.recordFromDto(saved)));
  }

  override recordChanged(r: RegisterRecord, status: string, note: string): void {
    if (!r.apiId) return;
    this.save(r.id + ' · ' + status, this.api.request<RegisterRecordDto>('POST', '/registers/' + r.apiId + '/status', { status, note }),
      saved => Object.assign(r, this.recordFromDto(saved)));
  }

  override equipmentChecked(r: RegisterRecord, check: EquipmentCheckRow, file: File | null): void {
    if (!r.apiId || !file) return;
    const form = new FormData();
    form.append('photo', file, file.name);
    form.append('present', String(check.present));
    form.append('note', check.note);
    this.save('The equipment check', this.api.request<EquipmentCheckDto>('POST', '/registers/' + r.apiId + '/checks', form), saved => {
      check.apiId = saved.id;
      this.checkRows = this.checkRows.filter(c => c === check || !(c.recordId === check.recordId && c.date === saved.checkDate));
    });
  }
}
