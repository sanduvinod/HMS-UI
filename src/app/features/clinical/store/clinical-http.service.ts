import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, catchError, map, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { toApiError } from '../../../core/services/api-session';
import { ClinicalFilter, ClinicalPage, ClinicalRow } from './clinical.model';

const SORT: Record<string, string> = { patient: 'patient', kind: 'kind', doctor: 'doctor', status: 'status', date: 'date' };

interface PageDto {
  items: ClinicalRow[]; totalCount: number; totalAll: number; periodCount: number;
  statusCounts: Record<string, number>; kindCounts: Record<string, number>; page: number; pageSize: number;
}

/** HTTP calls for the doctor workspace list. Search, filters, dates, sorting and counts all run in the database. */
@Injectable({ providedIn: 'root' })
export class ClinicalHttpService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  getPage(f: ClinicalFilter): Observable<ClinicalPage> {
    let p = new HttpParams().set('paged', 'true').set('page', String(f.page || 1)).set('pageSize', String(f.pageSize || 10));
    if (f.search?.trim()) p = p.set('search', f.search.trim());
    if (f.kind) p = p.set('kind', f.kind);
    if (f.status) p = p.set('status', f.status);
    if (f.doctorId) p = p.set('doctorId', f.doctorId);
    if (f.from) p = p.set('from', f.from);
    if (f.to) p = p.set('to', f.to);
    if (f.sortField) p = p.set('sortBy', SORT[f.sortField] ?? 'date').set('sortOrder', f.sortOrder > 0 ? 'asc' : 'desc');
    return this.http.get<PageDto>(this.api + '/clinical/consultations', { params: p }).pipe(
      map(r => ({
        items: r.items ?? [], totalCount: r.totalCount ?? 0, totalAll: r.totalAll ?? 0, periodCount: r.periodCount ?? 0,
        statusCounts: r.statusCounts ?? {}, kindCounts: r.kindCounts ?? {}, page: r.page ?? f.page, pageSize: r.pageSize ?? f.pageSize,
      })),
      catchError(e => throwError(() => toApiError(e))));
  }
}
