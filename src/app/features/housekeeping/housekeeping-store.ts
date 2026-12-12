import { Injectable } from '@angular/core';

export type CleaningStatus = 'Open' | 'In progress' | 'Awaiting review' | 'Approved';
export type HousekeepingPhoto = { url: string; name: string };

export interface CleaningTask {
  apiId?: string;
  bedId?: string;
  cycle?: number;
  id: string;
  area: string;
  kind: string;
  priority: string;
  assignee: string;
  status: CleaningStatus;
  checks: boolean[];
  before: HousekeepingPhoto | null;
  after: HousekeepingPhoto | null;
  note: string;
  history: string[];
}

export const CLEANING_CHECKLIST = ['Waste removed and segregated', 'Surfaces and touch points cleaned', 'Floor cleaned and dry', 'Linen replaced where applicable', 'Supplies replenished and area checked'];

export function makeTask(id: string, area: string, kind: string, priority: string, assignee: string): CleaningTask {
  return { id, area, kind, priority, assignee, status: 'Open', checks: CLEANING_CHECKLIST.map(() => false), before: null, after: null, note: '', history: ['Task created'] };
}

const nextId = (tasks: CleaningTask[]) => 'HK-' + String(tasks.length + 1).padStart(3, '0');

@Injectable()
export class HousekeepingStore {
  private rows: CleaningTask[] = [];
  private staffRows: string[] | null = null;
  private areaRows: string[] | null = null;
  queuedAreas: string[] = [];
  serverManaged = false;

  get tasks(): CleaningTask[] {
    return this.rows;
  }
  set tasks(v: CleaningTask[]) { this.rows = v; }
  get staffLabels(): string[] | null { return this.staffRows; }
  set staffLabels(v: string[] | null) { this.staffRows = v; }
  get areaLabels(): string[] | null { return this.areaRows; }
  set areaLabels(v: string[] | null) { this.areaRows = v; }
  canReview(): boolean { return true; }
  nextId() { return nextId(this.tasks); }

  queueBed(request: { bedId: string; ward: string; cycle: number }) {
    if (this.serverManaged) { this.refresh(); return; }
    if (this.tasks.some(t => t.bedId === request.bedId && t.cycle === request.cycle)) return;
    const task = makeTask(this.nextId(), request.ward + ' · ' + request.bedId, 'Discharge cleaning', 'High', '');
    task.bedId = request.bedId;
    task.cycle = request.cycle;
    this.tasks = [task, ...this.tasks];
    if (!this.queuedAreas.includes(task.area)) this.queuedAreas = [...this.queuedAreas, task.area];
  }

  created(_t: CleaningTask): void {}
  assigned(_t: CleaningTask): void {}
  started(_t: CleaningTask): void {}
  checksChanged(_t: CleaningTask): void {}
  photoChosen(_t: CleaningTask, _kind: 'before' | 'after', _file: File): void {}
  photoRemoved(_t: CleaningTask, _kind: 'before' | 'after'): void {}
  submitted(_t: CleaningTask): void {}
  reviewed(_t: CleaningTask, _approved: boolean, _note: string): void {}
  opened(_t: CleaningTask): void {}
  refresh(): void {}
}
