import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, catchError, map, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { toApiError } from '../../../core/services/api-session';
import { MemberFilter, MemberPage, MemberRow, PlanFilter, PlanPage, PlanRow } from './membership.model';

const MEMBER_SORT: Record<string, string> = { patient: 'patient', number: 'number', plan: 'plan', start: 'start', end: 'end', fee: 'fee', sold: 'sold' };
const PLAN_SORT: Record<string, string> = { name: 'name', months: 'months', discount: 'discount', fee: 'fee', created: 'created' };

@Injectable({ providedIn: 'root' })
export class MembershipHttpService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  getMembers(f: MemberFilter): Observable<MemberPage> {
    let p = new HttpParams().set('paged', 'true').set('page', String(f.page || 1)).set('pageSize', String(f.pageSize || 10));
    if (f.search?.trim()) p = p.set('search', f.search.trim());
    if (f.status) p = p.set('status', f.status);
    if (f.planId) p = p.set('planId', f.planId);
    if (f.from) p = p.set('from', f.from);
    if (f.to) p = p.set('to', f.to);
    if (f.sortField) p = p.set('sortBy', MEMBER_SORT[f.sortField] ?? 'sold').set('sortOrder', f.sortOrder > 0 ? 'asc' : 'desc');
    return this.http.get<Partial<MemberPage> & { items: MemberRow[] }>(this.api + '/memberships', { params: p }).pipe(
      map(r => ({
        items: r.items ?? [], totalCount: r.totalCount ?? 0, totalAll: r.totalAll ?? 0, periodCount: r.periodCount ?? 0, statusCounts: r.statusCounts ?? {},
        expiringSoon: r.expiringSoon ?? 0, revenue: r.revenue ?? 0, page: r.page ?? f.page, pageSize: r.pageSize ?? f.pageSize,
      })),
      catchError(e => throwError(() => toApiError(e))));
  }

  getPlans(f: PlanFilter): Observable<PlanPage> {
    let p = new HttpParams().set('paged', 'true').set('page', String(f.page || 1)).set('pageSize', String(f.pageSize || 10));
    if (f.search?.trim()) p = p.set('search', f.search.trim());
    if (f.status) p = p.set('status', f.status);
    if (f.sortField) p = p.set('sortBy', PLAN_SORT[f.sortField] ?? 'created').set('sortOrder', f.sortOrder > 0 ? 'asc' : 'desc');
    return this.http.get<Partial<PlanPage> & { items: PlanRow[] }>(this.api + '/memberships/plans', { params: p }).pipe(
      map(r => ({
        items: r.items ?? [], totalCount: r.totalCount ?? 0, totalAll: r.totalAll ?? 0, activeCount: r.activeCount ?? 0,
        page: r.page ?? f.page, pageSize: r.pageSize ?? f.pageSize,
      })),
      catchError(e => throwError(() => toApiError(e))));
  }
}
