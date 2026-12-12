import { Injectable } from '@angular/core';
import { Patient } from '../patients/patient-store';
import { BillLine, Service } from './billing-model';

export interface OPReceipt { id: string; date: string; amount: number; mode: string; reference: string; }

export interface Invoice {
  issuedDay: string;
  receipts: OPReceipt[];
  number: string;
  date: string;
  patient: Patient;
  doctor: string;
  lines: BillLine[];
  subtotal: number;
  discount: number;
  total: number;
  paid: number;
  due: number;
  mode: string;
  reference: string;
  reason: string;
  membershipId?: string;
  membershipDiscount?: number;
}

@Injectable()
export class InvoiceStore {
  private items: Invoice[] = [];
  list(): Invoice[] { return this.items; }
  replaceAll(items: Invoice[]): void { this.items = items; }
  paymentAdded(_invoice: Invoice): void {}
  services(): Service[] | null { return null; }
  serviceCreated(_s: Service): void {}
}
