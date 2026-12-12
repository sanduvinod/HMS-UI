import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, catchError, map, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { toApiError } from '../../../core/services/api-session';
import {
  AddIpCharge, AddIpPayment, DoctorIpChargePage, IpBillDto, IpBillRow, IpListFilter, IpListResponse, ipBillFromDto,
} from '../models/ip-bill.model';

const SORT_FIELDS: Record<string, string> = { number: 'number', date: 'date', patient: 'patient', bed: 'bed', total: 'total', paid: 'paid', due: 'due', stay: 'stay' };

interface PageDto {
  items: IpBillDto[]; totalCount: number; totalAll: number; periodCount: number;
  periodBilled: number; periodCollected: number; periodDue: number; statusCounts: Record<string, number>; page: number; pageSize: number;
}

@Injectable({ providedIn: 'root' })
export class IpBillsHttpService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl + '/admissions';

  getBills(f: IpListFilter): Observable<IpListResponse> {
    let params = new HttpParams().set('paged', 'true').set('page', String(f.page || 1)).set('pageSize', String(f.pageSize || 10));
    if (f.search?.trim()) params = params.set('search', f.search.trim());
    if (f.status) params = params.set('status', f.status);
    if (f.stay) params = params.set('stay', f.stay);
    if (f.from) params = params.set('from', f.from);
    if (f.to) params = params.set('to', f.to);
    if (f.sortField) params = params.set('sortBy', SORT_FIELDS[f.sortField] ?? 'date').set('sortOrder', f.sortOrder > 0 ? 'asc' : 'desc');
    return this.http.get<PageDto>(this.baseUrl, { params }).pipe(
      map(r => ({
        items: (r.items ?? []).map(ipBillFromDto), totalCount: r.totalCount ?? 0, totalAll: r.totalAll ?? 0, periodCount: r.periodCount ?? 0,
        periodBilled: r.periodBilled ?? 0, periodCollected: r.periodCollected ?? 0, periodDue: r.periodDue ?? 0,
        statusCounts: r.statusCounts ?? {}, page: r.page ?? f.page, pageSize: r.pageSize ?? f.pageSize,
      })),
      catchError(err => throwError(() => toApiError(err)))
    );
  }

  getById(id: string): Observable<IpBillRow> {
    return this.http.get<IpBillDto>(`${this.baseUrl}/${id}`).pipe(map(ipBillFromDto), catchError(err => throwError(() => toApiError(err))));
  }

  calculate(id: string): Observable<IpBillRow> {
    return this.http.post<IpBillDto>(`${this.baseUrl}/${id}/calculate-bill`, {}).pipe(map(ipBillFromDto), catchError(err => throwError(() => toApiError(err))));
  }

  addCharge(id: string, body: AddIpCharge): Observable<IpBillRow> {
    return this.http.post<IpBillDto>(`${this.baseUrl}/${id}/charges`, body).pipe(map(ipBillFromDto), catchError(err => throwError(() => toApiError(err))));
  }

  updateQuantity(id: string, chargeId: string, quantity: number): Observable<IpBillRow> {
    return this.http.put<IpBillDto>(`${this.baseUrl}/${id}/charges/${chargeId}`, { quantity }).pipe(map(ipBillFromDto), catchError(err => throwError(() => toApiError(err))));
  }

  removeCharge(id: string, chargeId: string): Observable<IpBillRow> {
    return this.http.delete<IpBillDto>(`${this.baseUrl}/${id}/charges/${chargeId}`).pipe(map(ipBillFromDto), catchError(err => throwError(() => toApiError(err))));
  }

  addPayment(id: string, body: AddIpPayment): Observable<IpBillRow> {
    return this.http.post<IpBillDto>(`${this.baseUrl}/${id}/payments`, body).pipe(map(ipBillFromDto), catchError(err => throwError(() => toApiError(err))));
  }

  discharge(id: string): Observable<IpBillRow> {
    return this.http.post<IpBillDto>(`${this.baseUrl}/${id}/discharge`, {}).pipe(map(ipBillFromDto), catchError(err => throwError(() => toApiError(err))));
  }

  getDoctorCharges(doctorId: string, page: number, pageSize: number): Observable<DoctorIpChargePage> {
    const params = new HttpParams().set('page', String(page)).set('pageSize', String(pageSize));
    return this.http.get<DoctorIpChargePage>(`${this.baseUrl}/doctor-charges/${doctorId}`, { params }).pipe(catchError(err => throwError(() => toApiError(err))));
  }
}
