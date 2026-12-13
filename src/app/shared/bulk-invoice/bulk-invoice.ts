import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, tap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { toApiError } from '../../core/services/api-session';

/** The four record types the list screens can issue invoices for in bulk. */
export type BulkInvoiceKind = 'op-invoices' | 'pharmacy-sales' | 'diagnostic-reports' | 'admissions';

export interface BulkInvoiceSkip { id: string; reason: string }
export interface BulkInvoiceResult<T = Record<string, any>> {
  requested: number; issuedAtUtc: string | null; issued: T[]; skipped: BulkInvoiceSkip[];
}
export interface IssuedBatch { kind: BulkInvoiceKind; result: BulkInvoiceResult; backTo: string }

/** Issues the ticked records on the server (which marks them "Report Issued") and hands the invoices to the print page. */
@Injectable({ providedIn: 'root' })
export class BulkInvoiceService {
  private readonly http = inject(HttpClient);
  readonly batch = signal<IssuedBatch | null>(null);

  issue(kind: BulkInvoiceKind, ids: string[], backTo: string): Observable<BulkInvoiceResult> {
    return this.http.post<BulkInvoiceResult>(`${environment.apiUrl}/invoices/issue/${kind}`, { ids }).pipe(
      tap(result => this.batch.set({ kind, result, backTo })),
      catchError(err => throwError(() => toApiError(err))),
    );
  }
}
