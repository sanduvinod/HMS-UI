import { ChangeDetectionStrategy, Component, OnChanges, inject, input, output, signal, untracked } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ApiSession, errorMessage } from '../../../core/services/api-session';
import { confirmAsk } from '../../../shared/confirm';
import { Column, DataTable, HmsCell, PageRequest } from '../../../shared/ui/data-table';
import { StateBlock } from '../../../shared/ui/state-block';

export interface QueuedMedicine { medicineName: string; quantity: number; dispensedQuantity: number; dose: string; frequency: string; duration: string; instructions?: string | null }
export interface QueuedPrescription {
  id: string; prescriptionNumber: string; patientId: string; patientName: string; doctorName: string; prescriptionDate: string;
  status: string; admissionId: string | null; totalAmount: number; items: QueuedMedicine[];
}

/** Doctors' prescriptions waiting to be dispensed, newest first. */
@Component({
  selector: 'app-prescription-queue',
  imports: [DataTable, HmsCell, StateBlock, DatePipe],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <section class="card form-card shadow-sm p-4 mb-4">
      <div class="d-flex justify-content-between align-items-center gap-2 mb-3 pb-2 border-bottom">
        <div>
          <h2 class="h5 mb-0">Waiting prescriptions <span class="badge bg-light text-primary border ms-1">{{ total() }}</span></h2>
          <p class="text-muted small mb-0">Sent by doctors and not yet fully dispensed.</p>
        </div>
        <button type="button" class="btn btn-sm btn-light border" (click)="load()" [disabled]="loading()"><i class="pi pi-refresh" aria-hidden="true"></i> Refresh</button>
      </div>
      @if (error()) { <hms-state-block class="d-block mb-3" kind="error" [message]="error()" (retry)="load()" /> }
      <hms-data-table [columns]="columns" [rows]="rows()" [lazy]="true" [total]="total()" [first]="(page() - 1) * size()" [pageSize]="size()" [loading]="loading()"
        noun="prescriptions" label="Waiting prescriptions" emptyMessage="No prescriptions are waiting" (page)="onPage($event)">
        <ng-template hmsCell="number" let-r><b>{{ r.prescriptionNumber }}</b><small class="d-block text-muted">{{ r.prescriptionDate | date: 'dd MMM' }}@if (r.status !== 'Prescribed') { · part dispensed }</small></ng-template>
        <ng-template hmsCell="patient" let-r><b>{{ r.patientName }}</b>@if (r.admissionId) { <small class="d-block text-muted">Admitted (IP)</small> }</ng-template>
        <ng-template hmsCell="medicines" let-r><span [title]="summary(r)">{{ summary(r) }}</span></ng-template>
        <ng-template hmsCell="actions" let-r>
          @if (billedToAdmission(r)) {
            <button type="button" class="btn btn-sm btn-outline-primary" [disabled]="!canDispense || r.status !== 'Prescribed'" (click)="markDispensed(r)"
              title="Already charged on the IP bill. Deducts stock without collecting money.">Issue (on IP bill)</button>
          } @else {
            <button type="button" class="btn btn-sm btn-primary" [disabled]="!canDispense" (click)="picked.emit(r)" [attr.aria-label]="'Dispense ' + r.prescriptionNumber">Dispense</button>
          }
        </ng-template>
      </hms-data-table>
    </section>`,
})
export class PrescriptionQueue implements OnChanges {
  private readonly api = inject(ApiSession);
  /** Change this to reload, for example after a sale. */
  readonly version = input(0);
  readonly picked = output<QueuedPrescription>();
  readonly columns: Column[] = [
    { field: 'number', header: 'Prescription' }, { field: 'patient', header: 'Patient' },
    { field: 'doctorName', header: 'Doctor' }, { field: 'medicines', header: 'Medicines' },
  ];
  readonly rows = signal<QueuedPrescription[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly size = signal(10);
  readonly loading = signal(false);
  readonly error = signal('');

  get canDispense() { return this.api.can('pharmacy.dispense'); }
  ngOnChanges() { untracked(() => void this.load()); }

  billedToAdmission(r: QueuedPrescription) { return !!r.admissionId && r.totalAmount > 0; }
  summary(r: QueuedPrescription) { return r.items.map(i => `${i.medicineName} × ${i.quantity - i.dispensedQuantity}`).join(', '); }

  onPage(e: PageRequest) { this.page.set(Math.floor(e.first / e.rows) + 1); this.size.set(e.rows); void this.load(); }

  async load() {
    this.loading.set(true); this.error.set('');
    try {
      const r = await this.api.request<{ items: QueuedPrescription[]; totalCount: number }>('GET', `/pharmacy/prescriptions?status=open&paged=true&page=${this.page()}&pageSize=${this.size()}`);
      this.rows.set(r.items); this.total.set(r.totalCount);
      // The last row of a later page was just dispensed.
      if (!r.items.length && this.page() > 1) { this.page.update(p => p - 1); await this.load(); }
    } catch (e) { this.error.set(errorMessage(e)); }
    finally { this.loading.set(false); }
  }

  async markDispensed(r: QueuedPrescription) {
    if (!await confirmAsk(`Issue ${r.prescriptionNumber} to ${r.patientName}? Stock is reduced and no payment is taken here.`)) return;
    try { await this.api.request('PUT', `/pharmacy/prescriptions/${r.id}/dispense?amountReceived=false`); }
    catch (e) { this.error.set(errorMessage(e)); return; }
    await this.load();
  }
}
