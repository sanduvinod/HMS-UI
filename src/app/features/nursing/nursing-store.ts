import { Injectable } from '@angular/core';

export interface NursingEntry { id: string; admissionId: string; at: string; nurse: string; kind: string; text: string; }

export interface CareTask {
  apiId?: string;
  id: string;
  admissionId: string;
  name: string;
  assignee: string;
  assigneeId: string;
  priority: string;
  due: string;
  done: boolean;
}

@Injectable()
export class NursingStore {
  private entryRows: NursingEntry[] = [];
  private taskRows: CareTask[] = [];
  private assigned: Record<string, string> = {};
  get entries(): NursingEntry[] { return this.entryRows; }
  set entries(v: NursingEntry[]) { this.entryRows = v; }
  get tasks(): CareTask[] { return this.taskRows; }
  set tasks(v: CareTask[]) { this.taskRows = v; }
  get assignedNurses(): Record<string, string> { return this.assigned; }
  set assignedNurses(v: Record<string, string>) { this.assigned = v; }
  entryAdded(_e: NursingEntry, _nurseId: string): void {}
  taskAdded(_t: CareTask): void {}
  taskCompleted(_t: CareTask, _nurseId: string): void {}
  nurseAssigned(_admissionId: string, _nurseId: string): void {}
}
