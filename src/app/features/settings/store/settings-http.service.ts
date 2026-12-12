import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, OperatorFunction, catchError, map, of, switchMap, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { toApiError } from '../../../core/services/api-session';
import { HospitalListsDto, HospitalProfileDto } from '../settings-api';
import {
  AuthorityForm, AuthorityRow, HistoryData, HistoryKind, PageFilter, PageResult, PermissionInfo, ReferralRow, RoleForm, RoleRow, SettingsSlice,
} from './settings.model';

const fail = <T>(): OperatorFunction<T, T> => catchError(err => throwError(() => toApiError(err))) as OperatorFunction<T, T>;

interface Page<T> { items: T[]; totalCount: number; totalAll: number; page: number; pageSize: number; [k: string]: unknown }

@Injectable({ providedIn: 'root' })
export class SettingsHttpService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  private params(f: PageFilter): HttpParams {
    let p = new HttpParams().set('paged', 'true').set('page', String(f.page || 1)).set('pageSize', String(f.pageSize || 10));
    if (f.search.trim()) p = p.set('search', f.search.trim());
    if (f.department) p = p.set('department', f.department);
    if (f.kind) p = p.set('kind', f.kind);
    if (f.status) p = p.set('status', f.status);
    if (f.sortField) p = p.set('sortBy', f.sortField).set('sortOrder', f.sortOrder > 0 ? 'asc' : 'desc');
    return p;
  }

  private normalise<T>(r: Page<T>, countKeys: string[], f: PageFilter): PageResult<T> {
    const counts: Record<string, number> = {};
    for (const k of countKeys) counts[k] = Number(r[k] ?? 0);
    return { items: r.items ?? [], total: r.totalCount ?? 0, totalAll: r.totalAll ?? 0, counts, page: r.page ?? f.page, pageSize: r.pageSize ?? f.pageSize };
  }

  getPage(slice: SettingsSlice, f: PageFilter): Observable<PageResult<RoleRow | ReferralRow | AuthorityRow>> {
    switch (slice) {
      case 'roles':
        return this.http.get<Page<RoleRow>>(`${this.api}/settings/roles`, { params: this.params(f) })
          .pipe(map(r => this.normalise(r, ['activeCount', 'inactiveCount', 'departmentCount', 'usersAssigned'], f)), fail());
      case 'referrals':
        return this.http.get<Page<ReferralRow>>(`${this.api}/settings/referral-doctors`, { params: this.params(f) })
          .pipe(map(r => this.normalise(r, ['activeCount', 'inactiveCount', 'percentageCount', 'amountCount'], f)), fail());
      default:
        return this.http.get<Page<AuthorityRow>>(`${this.api}/billing/discount-authorities`, { params: this.params(f) })
          .pipe(map(r => this.normalise(r, ['activeCount', 'inactiveCount', 'highestPercentage'], f)), fail());
    }
  }

  permissions(): Observable<PermissionInfo[]> { return this.http.get<PermissionInfo[]>(`${this.api}/access/permissions`).pipe(fail()); }
  lists(): Observable<HospitalListsDto> { return this.http.get<HospitalListsDto>(`${this.api}/settings/lists`).pipe(fail()); }

  saveRole(id: string | null, f: RoleForm): Observable<unknown> {
    const dept$: Observable<unknown> = f.department && f.newDepartment ? this.http.post(`${this.api}/settings/departments`, { name: f.department }) : of(null);
    const body = { name: f.name, description: f.description || null, isActive: f.isActive, permissions: f.permissions, version: id ? f.version : null };
    return dept$.pipe(
      switchMap((): Observable<unknown> => (id ? this.http.put(`${this.api}/access/roles/${id}`, body) : this.http.post(`${this.api}/access/roles`, body))),
      switchMap((): Observable<unknown> => (f.department ? this.http.post(`${this.api}/settings/job-roles`, { name: f.name, department: f.department, module: f.module }) : of(null))),
      fail()
    );
  }

  retireRole(id: string): Observable<unknown> { return this.http.delete(`${this.api}/access/roles/${id}`).pipe(fail()); }

  saveAuthority(id: string | null, f: AuthorityForm): Observable<unknown> {
    const url = `${this.api}/billing/discount-authorities`;
    return (id ? this.http.put(`${url}/${id}`, f) : this.http.post(url, f)).pipe(fail());
  }

  profile(): Observable<HospitalProfileDto> { return this.http.get<HospitalProfileDto>(`${this.api}/settings/hospital`).pipe(fail()); }
  saveProfile(body: Partial<HospitalProfileDto>): Observable<HospitalProfileDto> { return this.http.put<HospitalProfileDto>(`${this.api}/settings/hospital`, body).pipe(fail()); }

  history(kind: HistoryKind, id: string): Observable<HistoryData> { return this.http.get<HistoryData>(`${this.api}/settings/history/${kind}/${id}`).pipe(fail()); }
}
