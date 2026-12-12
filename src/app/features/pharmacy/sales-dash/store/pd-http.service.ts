import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, catchError, map, throwError } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import { toApiError } from '../../../../core/services/api-session';
import { PdAdmission, PdDashboard, PdSaleDto, PdSalesFilter } from './pd.model';

@Injectable({ providedIn: 'root' })
export class PdHttpService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  dashboard(from: string, to: string): Observable<PdDashboard> {
    let p = new HttpParams();
    if (from) p = p.set('from', from);
    if (to) p = p.set('to', to);
    return this.http.get<PdDashboard>(this.api + '/pharmacy/dashboard', { params: p }).pipe(catchError(e => throwError(() => toApiError(e))));
  }

  sales(f: PdSalesFilter): Observable<{ items: PdSaleDto[]; totalCount: number; page: number; pageSize: number }> {
    let p = new HttpParams().set('page', String(f.page || 1)).set('pageSize', String(f.pageSize || 10));
    if (f.search.trim()) p = p.set('search', f.search.trim());
    if (f.saleType) p = p.set('saleType', f.saleType);
    return this.http.get<{ items?: PdSaleDto[]; totalCount?: number; page?: number; pageSize?: number }>(this.api + '/pharmacy/sales/page', { params: p }).pipe(
      map(r => ({ items: r.items ?? [], totalCount: r.totalCount ?? 0, page: r.page ?? f.page, pageSize: r.pageSize ?? f.pageSize })),
      catchError(e => throwError(() => toApiError(e))));
  }

  admitted(): Observable<PdAdmission[]> {
    const p = new HttpParams().set('status', 'Admitted').set('pageSize', '100');
    return this.http.get<PdAdmission[] | { items?: PdAdmission[] }>(this.api + '/admissions', { params: p }).pipe(
      map(r => (Array.isArray(r) ? r : r.items ?? []).map(a => ({ id: a.id, patientId: a.patientId, admissionNumber: a.admissionNumber, bedNumber: a.bedNumber, doctorName: a.doctorName }))),
      catchError(e => throwError(() => toApiError(e))));
  }
}
