import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, catchError, map, of, switchMap, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { toApiError } from '../../../core/services/api-session';
import {
  EmployeeDto, EmployeeFormValue, EmployeeHistory, EmployeeListFilter, EmployeeListResponse, EmployeeRow, IssuedLogin,
  employeeFromDto, employeeRequest,
} from '../models/employee.model';
import { issuedTemporaryPasswords } from '../employees-api';

const SORT_FIELDS: Record<string, string> = { name: 'name', code: 'code', department: 'department', role: 'role', status: 'status', joined: 'joined', added: 'added' };

export interface ServerRole { id: string; name: string; isActive: boolean; menus: string[] }

export interface SaveResult { employee: EmployeeRow; issued: IssuedLogin | null }

interface EmployeePageDto {
  items: EmployeeDto[]; totalCount: number; totalAll: number; periodCount: number;
  statusCounts: Record<string, number>; departments: string[]; page: number; pageSize: number;
}

@Injectable({ providedIn: 'root' })
export class EmployeesHttpService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl + '/employees';

  getEmployees(f: EmployeeListFilter): Observable<EmployeeListResponse> {
    let params = new HttpParams().set('paged', 'true').set('page', String(f.page || 1)).set('pageSize', String(f.pageSize || 10));
    if (f.search?.trim()) params = params.set('search', f.search.trim());
    if (f.status) params = params.set('status', f.status);
    if (f.department) params = params.set('department', f.department);
    if (f.from) params = params.set('from', f.from);
    if (f.to) params = params.set('to', f.to);
    if (f.sortField) params = params.set('sortBy', SORT_FIELDS[f.sortField] ?? 'added').set('sortOrder', f.sortOrder > 0 ? 'asc' : 'desc');
    return this.http.get<EmployeePageDto>(this.baseUrl, { params }).pipe(
      map(res => ({
        items: (res.items ?? []).map(employeeFromDto), totalCount: res.totalCount ?? 0, totalAll: res.totalAll ?? 0,
        periodCount: res.periodCount ?? 0, statusCounts: res.statusCounts ?? {}, departments: res.departments ?? [],
        page: res.page ?? f.page, pageSize: res.pageSize ?? f.pageSize,
      })),
      catchError(err => throwError(() => toApiError(err)))
    );
  }

  getById(id: string): Observable<EmployeeRow> {
    return this.http.get<EmployeeDto>(`${this.baseUrl}/${id}`).pipe(map(employeeFromDto), catchError(err => throwError(() => toApiError(err))));
  }

  getHistory(id: string): Observable<EmployeeHistory> {
    return this.http.get<EmployeeHistory>(`${this.baseUrl}/${id}/history`).pipe(catchError(err => throwError(() => toApiError(err))));
  }

  getRoles(): Observable<ServerRole[]> {
    return this.http.get<ServerRole[]>(environment.apiUrl + '/access/roles').pipe(
      map(r => (r || []).filter(x => x.isActive)),
      catchError(err => throwError(() => toApiError(err)))
    );
  }

  create(v: EmployeeFormValue, role: ServerRole): Observable<SaveResult> {
    return this.http.post<EmployeeDto>(this.baseUrl, { ...employeeRequest(v), createLoginUser: true, roleIds: [role.id] }).pipe(
      map(dto => {
        let issued: IssuedLogin | null = null;
        if (dto.systemUsername && dto.generatedTemporaryPassword) {
          issuedTemporaryPasswords.set(dto.systemUsername, dto.generatedTemporaryPassword);
          issued = { name: v.name, username: dto.systemUsername, temporaryPassword: dto.generatedTemporaryPassword, emailedTo: dto.credentialsEmailed ? v.email || null : null };
        }
        return { employee: employeeFromDto(dto), issued };
      }),
      catchError(err => throwError(() => toApiError(err)))
    );
  }

  update(id: string, v: EmployeeFormValue, previous: EmployeeRow, role: ServerRole | null): Observable<SaveResult> {
    const roleChanged = previous.role !== v.role;
    return this.http.put(`${this.baseUrl}/${id}`, employeeRequest(v, previous)).pipe(
      switchMap(() => {
        if (!roleChanged || !role) return of<IssuedLogin | null>(null);
        if (previous.userId) {
          return this.http.put(`${environment.apiUrl}/access/users/${previous.userId}/roles`, { roleIds: [role.id] }).pipe(map(() => null as IssuedLogin | null));
        }
        return this.http.post<{ username: string; temporaryPassword: string; emailSent?: boolean; emailedTo?: string | null }>(
          `${environment.apiUrl}/access/users/from-employee/${id}`, { roleIds: [role.id] }).pipe(
          map(c => {
            issuedTemporaryPasswords.set(c.username, c.temporaryPassword);
            return { name: v.name, username: c.username, temporaryPassword: c.temporaryPassword, emailedTo: c.emailSent ? c.emailedTo ?? null : null } as IssuedLogin | null;
          })
        );
      }),
      switchMap(issued => this.getById(id).pipe(map(employee => ({ employee, issued })))),
      catchError(err => throwError(() => toApiError(err)))
    );
  }

  toggleStatus(id: string, reason: string): Observable<EmployeeRow> {
    const params = new HttpParams().set('reason', reason);
    return this.http.put(`${this.baseUrl}/${id}/toggle-status`, null, { params }).pipe(
      switchMap(() => this.getById(id)),
      catchError(err => throwError(() => toApiError(err)))
    );
  }

  resetLogin(e: EmployeeRow): Observable<IssuedLogin> {
    return this.http.post<{ username: string; temporaryPassword: string }>(`${environment.apiUrl}/access/users/${e.userId}/reset-password`, null).pipe(
      map(c => {
        issuedTemporaryPasswords.set(c.username, c.temporaryPassword);
        return { name: e.name, username: c.username, temporaryPassword: c.temporaryPassword, emailedTo: null };
      }),
      catchError(err => throwError(() => toApiError(err)))
    );
  }
}
