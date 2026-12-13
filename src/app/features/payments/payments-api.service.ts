import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, catchError, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { toApiError } from '../../core/services/api-session';

export type PayoutType = 'doctor' | 'referral';

export interface PayoutFilters {
  recipient: string; patient: string; uhid: string; bill: string; patientType: string; category: string; status: string;
  from: string; to: string; page: number; pageSize: number;
}

export interface PayoutCategory {
  category: string; billedAmount: number; recipientPercent: number; recipientAmount: number; hospitalPercent: number; hospitalAmount: number;
}
export interface PayoutSummary {
  today: number; week: number; month: number; year: number; settled: number; outstanding: number; hospitalRetained: number;
  recipientCount: number; patientCount: number; pendingSettlements: number; categories: PayoutCategory[];
}
export interface PayoutRecipient {
  recipientId: string; recipientName: string; patientCount: number; billCount: number; generatedAmount: number; receivedAmount: number; billedAmount: number; recipientAmount: number;
  hospitalAmount: number; settledAmount: number; outstandingAmount: number; status: 'Pending' | 'Settled'; lastSettledAtUtc: string | null;
}
export interface PayoutBill {
  billNumber: string; billDateUtc: string; sourceType: string; patientName: string; patientUhid: string; patientType: 'OP' | 'IP';
  generatedAmount: number; receivedAmount: number; settledAmount: number; outstandingAmount: number;
  billedAmount: number; recipientAmount: number; hospitalAmount: number; status: 'Pending' | 'Settled'; settledAtUtc: string | null;
  settlementNumber: string | null; categories: PayoutCategory[];
}
export interface PayoutDetail {
  recipientId: string; recipientName: string; generatedAmount: number; receivedAmount: number; billedAmount: number; recipientAmount: number; hospitalAmount: number; settledAmount: number;
  outstandingAmount: number; totalBills: number; page: number; pageSize: number; categories: PayoutCategory[]; bills: PayoutBill[];
}
export interface PayoutSettlement {
  id: string; settlementNumber: string; recipientType: string; recipientId: string; recipientName: string; paymentMode: string; remarks: string;
  amount: number; billedAmount: number; hospitalAmount: number; entryCount: number; settledAtUtc: string; settledByName: string;
}
/** Running totals of one referral registration: what its patients generated, what was received, and how that splits. */
export interface ReferralTotals {
  registrationId: string; recipientName: string; generatedAmount: number; receivedAmount: number; billedAmount: number;
  recipientAmount: number; hospitalAmount: number; settledAmount: number; outstandingAmount: number;
}
export interface PayoutPage<T> { items: T[]; totalCount: number; page: number; pageSize: number }

export const emptyFilters = (): PayoutFilters => ({
  recipient: '', patient: '', uhid: '', bill: '', patientType: '', category: '', status: '', from: '', to: '', page: 1, pageSize: 25,
});

@Injectable({ providedIn: 'root' })
export class PaymentsApiService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiUrl + '/payments';

  private params(f: Partial<PayoutFilters>): HttpParams {
    let p = new HttpParams();
    for (const [k, v] of Object.entries(f)) if (v !== '' && v !== null && v !== undefined) p = p.set(k, String(v));
    return p;
  }
  private fail<T>() { return catchError<T, Observable<never>>(err => throwError(() => toApiError(err))); }

  summary(type: PayoutType): Observable<PayoutSummary> { return this.http.get<PayoutSummary>(`${this.base}/${type}/summary`).pipe(this.fail()); }
  recipients(type: PayoutType, f: PayoutFilters): Observable<PayoutPage<PayoutRecipient>> {
    return this.http.get<PayoutPage<PayoutRecipient>>(`${this.base}/${type}/recipients`, { params: this.params(f) }).pipe(this.fail());
  }
  detail(type: PayoutType, id: string, f: PayoutFilters): Observable<PayoutDetail> {
    return this.http.get<PayoutDetail>(`${this.base}/${type}/recipients/${id}`, { params: this.params(f) }).pipe(this.fail());
  }
  referralTotals(id: string): Observable<ReferralTotals> { return this.http.get<ReferralTotals>(`${this.base}/referral/recipients/${id}/totals`).pipe(this.fail()); }
  settlements(type: PayoutType, f: PayoutFilters): Observable<PayoutPage<PayoutSettlement>> {
    return this.http.get<PayoutPage<PayoutSettlement>>(`${this.base}/${type}/settlements`, { params: this.params({ recipient: f.recipient, from: f.from, to: f.to, page: f.page, pageSize: f.pageSize }) }).pipe(this.fail());
  }
  settle(type: PayoutType, id: string, body: { paymentMode: string; remarks: string; from?: string; to?: string }): Observable<PayoutSettlement> {
    return this.http.post<PayoutSettlement>(`${this.base}/${type}/recipients/${id}/settle`, body).pipe(this.fail());
  }
}
