import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { Router } from '@angular/router';
import { errorMessage } from '../../core/services/api-session';
import { BulkInvoiceKind, BulkInvoiceResult, BulkInvoiceService } from './bulk-invoice';

/**
 * The Invoice button above a list. It works on the rows ticked in the table: one click generates every invoice, marks those records
 * "Report Issued" and opens one print job with one invoice per page. Nothing ticked: the button is disabled.
 */
@Component({
  selector: 'hms-bulk-invoice-button',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" class="btn btn-primary btn-sm d-inline-flex align-items-center gap-2" [disabled]="!ids().length || busy()" (click)="run()"
      [attr.aria-label]="'Generate invoices for ' + ids().length + ' selected'">
      <i class="pi" [class.pi-file]="!busy()" [class.pi-spin]="busy()" [class.pi-spinner]="busy()" aria-hidden="true"></i>
      <span>{{ busy() ? 'Generating…' : 'Invoice' }}@if (ids().length) { ({{ ids().length }}) }</span>
    </button>
    @if (ids().length && !busy()) { <button type="button" class="btn btn-link btn-sm" (click)="cleared.emit()">Clear selection</button> }
    @if (error()) { <span class="text-danger small ms-2" role="alert">{{ error() }}</span> }`,
})
export class BulkInvoiceButton {
  private readonly api = inject(BulkInvoiceService);
  private readonly router = inject(Router);
  readonly kind = input.required<BulkInvoiceKind>();
  readonly ids = input.required<string[]>();
  /** Route the print page returns to. */
  readonly backTo = input('/');
  readonly cleared = output<void>();
  /** When false the screen handles the result itself (the diagnostics list prints its own report format). */
  readonly navigate = input(true);
  readonly issued = output<BulkInvoiceResult>();
  readonly busy = signal(false);
  readonly error = signal('');
  readonly count = computed(() => this.ids().length);

  run(): void {
    if (this.busy() || !this.ids().length) return;
    this.busy.set(true); this.error.set('');
    this.api.issue(this.kind(), this.ids(), this.backTo()).subscribe({
      next: result => { this.busy.set(false); this.issued.emit(result); if (this.navigate()) void this.router.navigate(['/invoices/print']); },
      error: e => { this.busy.set(false); this.error.set(errorMessage(e)); },
    });
  }
}
