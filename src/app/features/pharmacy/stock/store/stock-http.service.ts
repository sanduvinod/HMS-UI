import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, catchError, map, throwError } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import { toApiError } from '../../../../core/services/api-session';
import { ReceiveRequest, StockFilter, StockPage, StockRow } from './stock.model';

@Injectable({ providedIn: 'root' })
export class StockHttpService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  list(f: StockFilter): Observable<StockPage> {
    let p = new HttpParams().set('page', String(f.page || 1)).set('pageSize', String(f.pageSize || 10));
    if (f.search?.trim()) p = p.set('search', f.search.trim());
    if (f.status) p = p.set('status', f.status);
    return this.http.get<Partial<StockPage>>(this.api + '/pharmacy/stock/page', { params: p }).pipe(
      map(r => ({ items: r.items ?? [], totalCount: r.totalCount ?? 0, totalAll: r.totalAll ?? 0, statusCounts: r.statusCounts ?? {}, page: r.page ?? f.page, pageSize: r.pageSize ?? f.pageSize })),
      catchError(e => throwError(() => toApiError(e))));
  }

  recent(): Observable<StockRow[]> {
    const p = new HttpParams().set('pageSize', '5').set('sortBy', 'received');
    return this.http.get<Partial<StockPage>>(this.api + '/pharmacy/stock/page', { params: p }).pipe(map(r => r.items ?? []), catchError(e => throwError(() => toApiError(e))));
  }

  receive(r: ReceiveRequest): Observable<unknown> {
    return this.http.post(this.api + '/pharmacy/stock/receipts', r).pipe(catchError(e => throwError(() => toApiError(e))));
  }
}
