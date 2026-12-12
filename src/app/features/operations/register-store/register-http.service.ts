import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, catchError, map, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { toApiError } from '../../../core/services/api-session';
import { RegFilter, RegModule, RegPage, RegRow } from './register.model';

const SORT: Record<string, string> = { number: 'number', status: 'status', created: 'created' };

@Injectable({ providedIn: 'root' })
export class RegisterHttpService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  getPage(module: RegModule, f: RegFilter): Observable<RegPage> {
    let p = new HttpParams().set('paged', 'true').set('module', module).set('page', String(f.page || 1)).set('pageSize', String(f.pageSize || 10));
    if (f.search?.trim()) p = p.set('search', f.search.trim());
    if (f.status) p = p.set('status', f.status);
    if (f.from) p = p.set('from', f.from);
    if (f.to) p = p.set('to', f.to);
    if (f.sortField) p = p.set('sortBy', SORT[f.sortField] ?? 'created').set('sortOrder', f.sortOrder > 0 ? 'asc' : 'desc');
    return this.http.get<Partial<RegPage> & { items: RegRow[] }>(this.api + '/registers', { params: p }).pipe(
      map(r => ({
        items: r.items ?? [], totalCount: r.totalCount ?? 0, totalAll: r.totalAll ?? 0, periodCount: r.periodCount ?? 0, statusCounts: r.statusCounts ?? {},
        todayCount: r.todayCount ?? 0, dueSoon: r.dueSoon ?? 0, page: r.page ?? f.page, pageSize: r.pageSize ?? f.pageSize,
      })),
      catchError(e => throwError(() => toApiError(e))));
  }
}
