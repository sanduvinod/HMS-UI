import { Injectable } from '@angular/core';
import { Patient } from '../patients/patient-store';
import { Batch } from './pharmacy-model';

export type SaleLine = Batch & { quantity: number; returned: number; lineId?: string };

export interface Sale {
  apiId?: string;
  issuedDay?: string;
  membershipId?: string;
  prescriptionId?: string;
  id: string;
  patient: Patient;
  at: string;
  prescription: string;
  lines: SaleLine[];
  subtotal: number;
  discount: number;
  total: number;
  reason: string;
  returns: { name: string; quantity: number; reason: string; at: string }[];
  paymentMode?: string;
  paymentReference?: string;
  saleType?: string;
  admissionId?: string;
  admissionNumber?: string;
}

export interface MedicineInfo { name: string; form: string; unit: string; threshold: number; }

@Injectable()
export class PharmacyStore {
  private stockRows: Batch[] = [];
  private saleRows: Sale[] = [];
  private receiptRows: string[] = [];
  private extraMedicines: MedicineInfo[] = [];
  get stock(): Batch[] { return this.stockRows; }
  set stock(v: Batch[]) { this.stockRows = v; }
  get sales(): Sale[] { return this.saleRows; }
  set sales(v: Sale[]) { this.saleRows = v; }
  get receiptHistory(): string[] { return this.receiptRows; }
  set receiptHistory(v: string[]) { this.receiptRows = v; }

  medicineCatalogue(): MedicineInfo[] {
    const seen = new Map<string, MedicineInfo>();
    for (const b of this.stock) if (!seen.has(b.medicine)) seen.set(b.medicine, { name: b.medicine, form: b.form, unit: b.unit, threshold: b.threshold });
    for (const m of this.extraMedicines) if (!seen.has(m.name)) seen.set(m.name, m);
    return [...seen.values()];
  }

  medicineCreated(m: MedicineInfo): void { this.extraMedicines = [...this.extraMedicines, m]; }
  batchReceived(_b: Batch, _supplier: string): void {}
  saleCompleted(_s: Sale): void {}
  saleFromServer(_dto: unknown): Sale | null { return null; }
  returnRecorded(_s: Sale, _batchId: string, _quantity: number, _reason: string): void {}
}
