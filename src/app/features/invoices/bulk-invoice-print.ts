import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { Router } from '@angular/router';
import { HospitalConfig } from '../../core/services/hospital-config';
import { HospitalLogo } from '../../core/services/hospital-logo';
import { BulkInvoiceKind, BulkInvoiceService } from '../../shared/bulk-invoice/bulk-invoice';

interface Sheet {
  title: string; number: string; date: string; party: string; partyLines: string[];
  head: string[]; rows: (string | number)[][]; totals: { label: string; value: number; grand?: boolean }[];
  notes: string[]; results?: { name: string; value: string; unit: string; range: string; flag: string }[];
}

/** Prints the invoices just generated from a list screen: one per page, all in one print job. */
@Component({
  selector: 'app-bulk-invoice-print',
  standalone: true,
  imports: [DecimalPipe],
  templateUrl: './bulk-invoice-print.html',
  styleUrls: ['../op-billing/op-invoice-print/op-invoice-print.css', './bulk-invoice-print.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BulkInvoicePrint {
  private readonly router = inject(Router);
  private readonly config = inject(HospitalConfig);
  readonly logo = inject(HospitalLogo);
  private readonly service = inject(BulkInvoiceService);

  readonly batch = this.service.batch;
  readonly hospital = computed(() => this.config.hospital);
  readonly sheets = computed(() => {
    const b = this.batch();
    return b ? b.result.issued.map(d => this.sheet(b.kind, d)) : [];
  });
  readonly skipped = computed(() => this.batch()?.result.skipped ?? []);

  private sheet(kind: BulkInvoiceKind, d: Record<string, any>): Sheet {
    const n = (v: unknown) => Number(v ?? 0);
    switch (kind) {
      case 'op-invoices':
        return {
          title: 'OP INVOICE', number: d['invoiceNumber'], date: this.when(d['invoiceDate']), party: d['patientName'], partyLines: [d['doctorName'] ? 'Doctor: ' + d['doctorName'] : ''],
          head: ['#', 'Item', 'Category', 'Price', 'Qty', 'Total'],
          rows: (d['lines'] ?? []).map((l: any, i: number) => [i + 1, l.itemName ?? '', l.category ?? '', n(l.price), n(l.quantity), n(l.lineTotal)]),
          totals: [{ label: 'Subtotal', value: n(d['grossSubtotal']) }, { label: 'Discount', value: -n(d['discountAmount']) }, { label: 'Total amount', value: n(d['netTotal']), grand: true },
            { label: 'Paid', value: n(d['totalPaid']) }, { label: 'Balance due', value: n(d['balanceDue']) }],
          notes: [`Payment: ${d['paymentStatus'] ?? ''}${d['paymentMode'] ? ' · ' + d['paymentMode'] : ''}`],
        };
      case 'pharmacy-sales':
        return {
          title: 'PHARMACY INVOICE', number: d['saleNumber'], date: this.when(d['soldAtUtc']), party: d['patientName'] || 'Walk-in customer', partyLines: [d['customerPhone'] ? 'Phone: ' + d['customerPhone'] : ''],
          head: ['#', 'Medicine', 'Batch', 'Rate', 'Qty', 'Total'],
          rows: (d['lines'] ?? []).map((l: any, i: number) => [i + 1, l.medicineName ?? '', l.batchNumber ?? '', n(l.rate), n(l.quantity), n(l.rate) * n(l.quantity)]),
          totals: [{ label: 'Subtotal', value: n(d['subtotal']) }, { label: 'Discount', value: -n(d['discountAmount']) }, { label: 'Total amount', value: n(d['total']), grand: true }],
          notes: [`Payment: ${d['paymentMode'] ?? ''}${d['paymentReference'] ? ' · ' + d['paymentReference'] : ''}`],
        };
      case 'admissions':
        return {
          title: 'IP INVOICE', number: d['admissionNumber'], date: this.when(d['dischargeDate'] ?? d['admissionDate']), party: d['patientName'], partyLines: [`UHID: ${d['patientUhid'] ?? ''}`, d['doctorName'] ? 'Doctor: ' + d['doctorName'] : ''],
          head: ['#', 'Description', 'Category', 'Rate', 'Qty', 'Total'],
          rows: (d['charges'] ?? []).map((c: any, i: number) => [i + 1, c.description ?? '', c.category ?? '', n(c.unitPrice), n(c.quantity), n(c.totalPrice)]),
          totals: [{ label: 'Gross total', value: n(d['grossTotal']) }, { label: 'Discount', value: -n(d['discountAmount']) }, { label: 'Total amount', value: n(d['netTotal']), grand: true },
            { label: 'Paid', value: n(d['advancePaid']) }, { label: 'Balance due', value: n(d['balanceDue']) }],
          notes: [`Admitted ${this.when(d['admissionDate'])}${d['dischargeDate'] ? ' · Discharged ' + this.when(d['dischargeDate']) : ''}`],
        };
      default:
        return {
          title: `${String(d['department'] ?? '').toUpperCase()} REPORT`, number: d['orderNumber'], date: this.when(d['completedAtUtc'] ?? d['createdAtUtc']), party: d['patientName'],
          partyLines: [`UHID: ${d['uhid'] ?? ''}`, [d['gender'], d['ageText']].filter(Boolean).join(' · '), d['doctorName'] ? 'Referred by: ' + d['doctorName'] : ''],
          head: [], rows: [], totals: [],
          notes: [`Test: ${d['testName'] ?? ''}`, d['findings'] ? 'Findings: ' + d['findings'] : '', d['impression'] ? 'Impression: ' + d['impression'] : '', d['verifiedBy'] ? 'Verified by: ' + d['verifiedBy'] : ''],
          results: (d['results'] ?? []).map((r: any) => ({ name: r.name, value: r.value, unit: r.unit, range: r.range, flag: r.flag })),
        };
    }
  }

  when(v: string | null | undefined): string {
    if (!v) return '—';
    const d = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(v) || v.length <= 10 ? v : v + 'Z');
    return isNaN(d.getTime()) ? '—' : d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
  isNum(v: unknown): v is number { return typeof v === 'number'; }
  print(): void { window.print(); }
  back(): void { void this.router.navigateByUrl(this.batch()?.backTo ?? '/'); }
}
