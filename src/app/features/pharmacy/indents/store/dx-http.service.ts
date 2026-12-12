import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, catchError, map, throwError } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import { toApiError } from '../../../../core/services/api-session';
import { DxDept, DxFilter, DxIndent, DxPage } from './dx.model';

const INDENT_SORT: Record<string, string> = { number: 'number', patient: 'patient', item: 'item', priority: 'priority', status: 'status', date: 'date' };

interface PageDto<T> { items: T[]; totalCount: number; totalAll: number; periodCount: number; statusCounts: Record<string, number>; urgentOpen: number; page: number; pageSize: number }

@Injectable({ providedIn: 'root' })
export class DxHttpService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  getIndents(dept: DxDept, f: DxFilter): Observable<DxPage<DxIndent>> {
    let p = new HttpParams().set('paged', 'true').set('department', dept).set('page', String(f.page || 1)).set('pageSize', String(f.pageSize || 10));
    if (f.search?.trim()) p = p.set('search', f.search.trim());
    if (f.status) p = p.set('status', f.status);
    if (f.priority) p = p.set('priority', f.priority);
    if (f.from) p = p.set('from', f.from);
    if (f.to) p = p.set('to', f.to);
    if (f.sortField) p = p.set('sortBy', INDENT_SORT[f.sortField] ?? 'date').set('sortOrder', f.sortOrder > 0 ? 'asc' : 'desc');
    return this.http.get<PageDto<DxIndent>>(this.api + '/nursing/indents', { params: p }).pipe(
      map(r => ({ items: r.items ?? [], totalCount: r.totalCount ?? 0, totalAll: r.totalAll ?? 0, periodCount: r.periodCount ?? 0, statusCounts: r.statusCounts ?? {}, urgentOpen: r.urgentOpen ?? 0, page: r.page ?? f.page, pageSize: r.pageSize ?? f.pageSize })),
      catchError(e => throwError(() => toApiError(e))));
  }

  transitionIndent(id: string, status: string, note: string): Observable<DxIndent> {
    return this.http.post<DxIndent>(`${this.api}/nursing/indents/${id}/transition`, { status, note: note.trim() || null }).pipe(catchError(e => throwError(() => toApiError(e))));
  }
}
