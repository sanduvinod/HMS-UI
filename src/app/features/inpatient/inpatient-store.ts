import { Injectable } from '@angular/core';
import { Patient } from '../patients/patient-store';
import { Bed, Charge, billTotals } from './inpatient-model';

export interface IpPayment { id: number; date: string; amount: number; mode: string; reference: string; }

export type AdmissionTotals = ReturnType<typeof billTotals> & { subtotal: number; discount: number; membershipId: string };

export interface Admission {
  apiId?: string;
  closedDay?: string;
  admittedDay?: string;
  id: string;
  patient: Patient;
  doctor: string;
  reason: string;
  bedId: string;
  at: string;
  status: 'Admitted' | 'Discharged';
  charges: Charge[];
  deposits: number[];
  payments: IpPayment[];
  history: string[];
  final?: AdmissionTotals;
  closed?: string;
}

type Benefit = (patientId: string, lines: { category: string; amount: number }[]) => { amount: number; membershipId: string };

export function runningTotals(a: Admission, benefit: Benefit): AdmissionTotals {
  const base = billTotals(a.charges, a.deposits);
  const m = benefit(a.patient.id, a.charges.map(c => ({ category: 'IP billing', amount: Math.round(c.rate * 100) * c.units })));
  const total = base.total - m.amount;
  return { ...base, subtotal: base.total, discount: m.amount, membershipId: m.membershipId, total, due: Math.max(total - base.paid, 0), refund: Math.max(base.paid - total, 0) };
}

export function admissionAccount(a: Admission, benefit: Benefit): AdmissionTotals { return a.final || runningTotals(a, benefit); }

@Injectable()
export class InpatientStore {
  private bedItems: Bed[] = [];
  private admissionItems: Admission[] = [];
  get beds(): Bed[] { return this.bedItems; }
  set beds(v: Bed[]) { this.bedItems = v; }
  get admissions(): Admission[] { return this.admissionItems; }
  set admissions(v: Admission[]) { this.admissionItems = v; }
  admitted(_a: Admission): void {}
  transferred(_a: Admission, _fromBedId: string): void {}
  chargeAdded(_a: Admission, _c: Charge): void {}
  chargeUpdated(_a: Admission, _c: Charge): void {}
  chargeRemoved(_a: Admission, _c: Charge): void {}
  paymentAdded(_a: Admission): void {}
  discharged(_a: Admission): void {}
  bedCreated(_b: Bed): void {}
  bedStateChanged(_b: Bed): void {}
  opened(_a: Admission): void {}
}
