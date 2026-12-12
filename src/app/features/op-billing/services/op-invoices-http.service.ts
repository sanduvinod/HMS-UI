import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, catchError, map, switchMap, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { toApiError } from '../../../core/services/api-session';
import {
  AddOpLine, CollectPayment, CreateOpInvoice, OpHistory, OpInvoiceDto, OpInvoiceRow, OpListFilter, OpListResponse, opInvoiceFromDto,
} from '../models/op-invoice.model';

export interface BillableService { id: string; name: string; category: string; price: number; isRegistrationFee?: boolean }

export interface RegistrationFeeDue { due: boolean; serviceId: string | null; name: string | null; price: number }

const SORT_FIELDS: Record<string, string> = { number: 'number', date: 'date', patient: 'patient', total: 'total', paid: 'paid', due: 'due', status: 'status' };

interface PageDto {
  items: OpInvoiceDto[]; totalCount: number; totalAll: number; periodCount: number;
  periodBilled: number; periodCollected: number; periodDue: number; statusCounts: Record<string, number>; page: number; pageSize: number;
}

@Injectable({ providedIn: 'root' })
export class OpInvoicesHttpService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl + '/billing/op-invoices';

  getInvoices(f: OpListFilter): Observable<OpListResponse> {
    let params = new HttpParams().set('paged', 'true').set('page', String(f.page || 1)).set('pageSize', String(f.pageSize || 10));
    if (f.search?.trim()) params = params.set('search', f.search.trim());
    if (f.status) params = params.set('status', f.status);
    if (f.from) params = params.set('from', f.from);
    if (f.to) params = params.set('to', f.to);
    if (f.sortField) params = params.set('sortBy', SORT_FIELDS[f.sortField] ?? 'date').set('sortOrder', f.sortOrder > 0 ? 'asc' : 'desc');
    return this.http.get<PageDto>(this.baseUrl, { params }).pipe(
      map(r => ({
        items: (r.items ?? []).map(opInvoiceFromDto), totalCount: r.totalCount ?? 0, totalAll: r.totalAll ?? 0, periodCount: r.periodCount ?? 0,
        periodBilled: r.periodBilled ?? 0, periodCollected: r.periodCollected ?? 0, periodDue: r.periodDue ?? 0,
        statusCounts: r.statusCounts ?? {}, page: r.page ?? f.page, pageSize: r.pageSize ?? f.pageSize,
      })),
      catchError(err => throwError(() => toApiError(err)))
    );
  }

  getPatientInvoices(patientId: string): Observable<OpInvoiceRow[]> {
    return this.http.get<OpInvoiceDto[]>(this.baseUrl, { params: new HttpParams().set('patientId', patientId) }).pipe(
      map(r => (Array.isArray(r) ? r : []).map(opInvoiceFromDto)),
      catchError(err => throwError(() => toApiError(err)))
    );
  }

  getById(id: string): Observable<OpInvoiceRow> {
    return this.http.get<OpInvoiceDto>(`${this.baseUrl}/${id}`).pipe(map(opInvoiceFromDto), catchError(err => throwError(() => toApiError(err))));
  }

  getHistory(id: string): Observable<OpHistory> {
    return this.http.get<OpHistory>(`${this.baseUrl}/${id}/history`).pipe(catchError(err => throwError(() => toApiError(err))));
  }

  create(body: CreateOpInvoice): Observable<OpInvoiceRow> {
    return this.http.post<OpInvoiceDto>(this.baseUrl, body).pipe(map(opInvoiceFromDto), catchError(err => throwError(() => toApiError(err))));
  }

  addLines(id: string, lines: AddOpLine[]): Observable<OpInvoiceRow> {
    return this.http.post<OpInvoiceDto>(`${this.baseUrl}/${id}/lines`, { lines }).pipe(map(opInvoiceFromDto), catchError(err => throwError(() => toApiError(err))));
  }

  collect(id: string, body: CollectPayment): Observable<OpInvoiceRow> {
    return this.http.post<OpInvoiceDto>(`${this.baseUrl}/${id}/payments`, body).pipe(
      switchMap(() => this.getById(id)),
      catchError(err => throwError(() => toApiError(err)))
    );
  }

  getServices(): Observable<BillableService[]> {
    return this.http.get<unknown>(environment.apiUrl + '/billing/services').pipe(
      map(raw => {
        const list = (Array.isArray(raw) ? raw : (raw as { items?: unknown[] })?.items ?? []) as (BillableService & { isActive: boolean })[];
        return list.filter(r => r.isActive).map(r => ({ id: r.id, name: r.name, category: r.category, price: r.price, isRegistrationFee: !!(r as { isRegistrationFee?: boolean }).isRegistrationFee }));
      }),
      catchError(err => throwError(() => toApiError(err)))
    );
  }

  advanceFor(patientId: string): Observable<{ available: number }> {
    return this.http.get<{ available: number }>(environment.apiUrl + '/billing/op-invoices/advance/' + patientId).pipe(catchError(err => throwError(() => toApiError(err))));
  }

  refundAdvance(id: string, reason: string): Observable<unknown> {
    return this.http.post(environment.apiUrl + '/billing/op-invoices/' + id + '/advance-refund', { reason }).pipe(catchError(err => throwError(() => toApiError(err))));
  }

  getPatientLabel(id: string): Observable<{ id: string; fullName: string; phone: string; uhid: string }> {
    return this.http.get<never>(environment.apiUrl + '/patients/' + id).pipe(catchError(err => throwError(() => toApiError(err))));
  }

  /** A booked appointment, to start its bill from. */
  getAppointment(id: string): Observable<{ id: string; tokenNumber: string; patientId: string; patientName: string; patientPhone: string; doctorId: string; doctorName: string; appointmentDate: string;
    consultationFee: number; paymentReceived: boolean; paymentMode: string; paymentReference: string | null; status: string; invoiceId: string | null }> {
    return this.http.get<never>(environment.apiUrl + '/appointments/' + id).pipe(catchError(err => throwError(() => toApiError(err))));
  }

  registrationFeeDue(patientId: string): Observable<RegistrationFeeDue> {
    return this.http.get<RegistrationFeeDue>(environment.apiUrl + '/billing/services/registration-fee/' + patientId).pipe(
      catchError(err => throwError(() => toApiError(err)))
    );
  }

  createService(s: { name: string; category: string; price: number }): Observable<BillableService> {
    return this.http.post<BillableService>(environment.apiUrl + '/billing/services', { ...s, isActive: true }).pipe(
      map(r => ({ id: r.id, name: r.name, category: r.category, price: r.price })),
      catchError(err => throwError(() => toApiError(err)))
    );
  }
}
