import { Injectable, inject } from '@angular/core';
import { InvoiceStore } from '../../features/op-billing/invoice-store';
import { InpatientStore, admissionAccount } from '../../features/inpatient/inpatient-store';
import { PharmacyStore } from '../../features/pharmacy/pharmacy-store';
import { OperationsStore } from '../../features/operations/operations-store';
import { MemberBenefit } from './member-benefit';

export interface BillSource { id: string; patient: string; date: string; doctor: string; total: number; lines: { category: string; amount: number }[]; }

export interface CashEntry { id: string; module: string; date: string; amount: number; mode: string; direction: 'In' | 'Out'; }

export interface Receivable { id: string; patient: string; total: number; paid: number; due: number; }

@Injectable({ providedIn: 'root' })
export class FinanceSources {
  private readonly invoices = inject(InvoiceStore);
  private readonly inpatient = inject(InpatientStore);
  private readonly pharmacy = inject(PharmacyStore);
  private readonly operations = inject(OperationsStore);
  private readonly memberBenefit = inject(MemberBenefit);

  bills(): BillSource[] {
    const op = this.invoices.list().map(i => {
      let allocated = 0, gross = 0;
      const lines = i.lines.map((l, index) => {
        gross += Math.round(l.price * 100) * l.quantity;
        const value = (index === i.lines.length - 1 ? i.total : Math.round(gross * i.total / (i.subtotal || 1))) - allocated;
        allocated += value;
        return { category: l.category, amount: value };
      });
      return { id: i.number, patient: i.patient.name, date: i.issuedDay, doctor: i.doctor, total: i.total, lines };
    });
    const ip = this.inpatient.admissions.filter(a => !!a.final)
      .map(a => ({ id: a.id, patient: a.patient.name, date: a.closedDay || '', doctor: a.doctor, total: a.final!.total, lines: [{ category: 'IP', amount: a.final!.total }] }));
    const sales = this.pharmacy.sales
      .map(s => ({ id: s.id, patient: s.patient.name, date: s.issuedDay || '', doctor: '', total: s.total, lines: [{ category: 'Pharmacy', amount: s.total }] }));
    return [...op, ...ip, ...sales];
  }

  accounts(): Receivable[] {
    const benefit = (id: string, lines: { category: string; amount: number }[]) => this.memberBenefit.benefit(id, lines);
    return [
      ...this.invoices.list().map(i => ({ id: i.number, patient: i.patient.name, total: i.total, paid: i.paid, due: i.due })),
      ...this.inpatient.admissions.map(a => {
        const t = admissionAccount(a, benefit);
        return { id: a.id, patient: a.patient.name, total: t.total, paid: t.paid, due: t.due };
      }),
    ];
  }

  cashEntries(): CashEntry[] {
    return [
      ...this.invoices.list().flatMap(i => i.receipts.map(p => ({ id: p.id, module: 'OP billing', date: p.date, amount: p.amount, mode: p.mode, direction: 'In' as const }))),
      ...this.inpatient.admissions.flatMap(a => a.payments.map(p => ({ id: a.id + '-' + p.id, module: 'IP billing', date: p.date, amount: Math.round(p.amount * 100), mode: p.mode, direction: 'In' as const }))),
      ...this.operations.earnings.flatMap(b => b.payments.map((p, index) => ({ id: b.id + '-' + index, module: 'Doctor payments', date: p.date, amount: p.amount, mode: p.mode, direction: 'Out' as const }))),
    ];
  }
}
