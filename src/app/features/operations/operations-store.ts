import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';
import { Earning, RegisterRecord, WorkTask } from './operations-model';

export interface EquipmentCheckRow {
  apiId?: string;
  recordId: string;
  date: string;
  present: boolean;
  photo: string;
  note: string;
}

@Injectable()
export class OperationsStore {
  private t: WorkTask[] = [];
  private r: RegisterRecord[] = [];
  private e: Earning[] = [];
  private c: EquipmentCheckRow[] = [];
  get tasks(): WorkTask[] { return this.t; }
  set tasks(x: WorkTask[]) { this.t = x; }
  get records(): RegisterRecord[] { return this.r; }
  set records(x: RegisterRecord[]) { this.r = x; }
  get earnings(): Earning[] { return this.e; }
  set earnings(x: Earning[]) { this.e = x; }
  get equipmentChecks(): EquipmentCheckRow[] { return this.c; }
  set equipmentChecks(x: EquipmentCheckRow[]) { this.c = x; }
  serverManaged = false;
  lockedEmployee(): string | null { return null; }
  paymentAdded(_row: Earning, _kind: string): void {}
  taskAdded(_t: WorkTask): void {}
  taskMoved(_t: WorkTask, _status: string, _note: string): void {}
  earningAdded(_e: Earning): void {}
  readonly changed = new Subject<void>();
  recordFromRow(_r: unknown): RegisterRecord | null { return null; }
  recordAdded(_r: RegisterRecord): void {}
  recordChanged(_r: RegisterRecord, _status: string, _note: string): void {}
  equipmentChecked(_r: RegisterRecord, _check: EquipmentCheckRow, _file: File | null): void {}
}
