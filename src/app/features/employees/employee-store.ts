import { Injectable } from '@angular/core';

export interface Employee {
  aadhaar?: string;
  pan?: string;
  bankName?: string;
  bankAccount?: string;
  bankIfsc?: string;
  licences?: string[];
  bankDoc?: string;
  username?: string;
  mustChangePassword?: boolean;
  module?: string;
  modules?: string[];
  id: string;
  name: string;
  phone: string;
  email: string;
  department: string;
  role: string;
  joined: string;
  active: boolean;
  statusReason: string;
}

@Injectable()
export class EmployeeStore {
  private items: Employee[] = [];
  get employees(): Employee[] { return this.items; }
  set employees(v: Employee[]) { this.items = v; }
  statusChanged(_e: Employee): void {}
}
