import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, catchError, map, throwError } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import { toApiError } from '../../../../core/services/api-session';
import { LookupOption, PmFilter, PmKind, PmPage } from './pm.model';

const PATH: Record<PmKind, string> = {
  medicines: '/medicines/page', categories: '/pharmacy/masters/categories', manufacturers: '/pharmacy/masters/manufacturers', suppliers: '/pharmacy/masters/suppliers',
};
const WRITE_PATH: Record<PmKind, string> = {
  medicines: '/medicines', categories: '/pharmacy/masters/categories', manufacturers: '/pharmacy/masters/manufacturers', suppliers: '/pharmacy/masters/suppliers',
};
export type LookupKind = 'major' | 'minor' | 'manufacturer' | 'supplier' | 'medicine';

@Injectable({ providedIn: 'root' })
export class PmHttpService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  list(kind: PmKind, f: PmFilter): Observable<PmPage<unknown>> {
    let p = new HttpParams().set('page', String(f.page || 1)).set('pageSize', String(f.pageSize || 10));
    if (f.search?.trim()) p = p.set('search', f.search.trim());
    if (f.status) p = p.set('active', f.status === 'Active' ? 'true' : 'false');
    if (kind === 'categories' && f.level) p = p.set('level', f.level);
    if (kind === 'medicines') {
      if (f.majorId) p = p.set('majorCategoryId', f.majorId);
      if (f.minorId) p = p.set('minorCategoryId', f.minorId);
      if (f.manufacturerId) p = p.set('manufacturerId', f.manufacturerId);
    }
    return this.http.get<Partial<PmPage<unknown>>>(this.api + PATH[kind], { params: p }).pipe(
      map(r => ({
        items: r.items ?? [], totalCount: r.totalCount ?? 0, totalAll: r.totalAll ?? 0, activeCount: r.activeCount ?? 0, noLocation: r.noLocation ?? 0,
        page: r.page ?? f.page, pageSize: r.pageSize ?? f.pageSize,
      })),
      catchError(e => throwError(() => toApiError(e))));
  }

  save(kind: PmKind, id: string | null, body: Record<string, unknown>): Observable<unknown> {
    const url = this.api + WRITE_PATH[kind] + (id ? '/' + id : '');
    return (id ? this.http.put(url, body) : this.http.post(url, body)).pipe(catchError(e => throwError(() => toApiError(e))));
  }

  remove(kind: PmKind, id: string): Observable<unknown> {
    return this.http.delete(this.api + WRITE_PATH[kind] + '/' + id).pipe(catchError(e => throwError(() => toApiError(e))));
  }

  lookup(kind: LookupKind, search: string, parentId?: string | null): Observable<LookupOption[]> {
    let p = new HttpParams().set('take', '50');
    if (search.trim()) p = p.set('search', search.trim());
    if (parentId) p = p.set('parentId', parentId);
    return this.http.get<LookupOption[]>(this.api + '/pharmacy/masters/lookup/' + kind, { params: p }).pipe(catchError(e => throwError(() => toApiError(e))));
  }
}
