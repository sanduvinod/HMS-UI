import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, OperatorFunction, catchError, map, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { toApiError } from '../../../core/services/api-session';
import { CreateHkForm, HkFilter, HkListResponse, HkStaff, HkTask, HkTaskDto, hkFromDto } from '../models/hk.model';

const fail = <T>(): OperatorFunction<T, T> => catchError(err => throwError(() => toApiError(err))) as OperatorFunction<T, T>;

const SORT_FIELDS: Record<string, string> = { task: 'task', area: 'area', kind: 'kind', priority: 'priority', assignee: 'assignee', status: 'status', date: 'date' };

interface PageDto { items: HkTaskDto[]; totalCount: number; totalAll: number; statusCounts: Record<string, number>; highPending: number; page: number; pageSize: number }
interface StaffDto { id: string; employeeCode: string; name: string }

@Injectable({ providedIn: 'root' })
export class HkHttpService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl + '/housekeeping';

  getTasks(f: Partial<HkFilter>): Observable<HkListResponse> {
    let params = new HttpParams().set('paged', 'true').set('page', String(f.page || 1)).set('pageSize', String(f.pageSize || 10));
    if (f.search?.trim()) params = params.set('search', f.search.trim());
    if (f.status) params = params.set('status', f.status);
    if (f.priority) params = params.set('priority', f.priority);
    if (f.kind) params = params.set('kind', f.kind);
    if (f.assigneeId) params = params.set('assigneeId', f.assigneeId);
    if (f.sortField) params = params.set('sortBy', SORT_FIELDS[f.sortField] ?? 'date').set('sortOrder', (f.sortOrder ?? -1) > 0 ? 'asc' : 'desc');
    return this.http.get<PageDto>(this.baseUrl + '/tasks', { params }).pipe(
      map(r => ({
        items: (r.items ?? []).map(hkFromDto), totalCount: r.totalCount ?? 0, totalAll: r.totalAll ?? 0, statusCounts: r.statusCounts ?? {}, highPending: r.highPending ?? 0,
        page: r.page ?? f.page ?? 1, pageSize: r.pageSize ?? f.pageSize ?? 10,
      })),
      fail()
    );
  }

  getStaff(): Observable<HkStaff[]> {
    return this.http.get<StaffDto[]>(this.baseUrl + '/staff').pipe(map(l => (l ?? []).map(s => ({ id: s.id, code: s.employeeCode, name: s.name }))), fail());
  }

  create(f: CreateHkForm): Observable<HkTask> {
    return this.http.post<HkTaskDto>(this.baseUrl + '/tasks', { area: f.area, kind: f.kind, priority: f.priority, assigneeEmployeeId: f.assigneeId }).pipe(map(hkFromDto), fail());
  }
  assign(id: string, assigneeId: string | null): Observable<HkTask> {
    return this.http.put<HkTaskDto>(`${this.baseUrl}/tasks/${id}/assignee`, { assigneeEmployeeId: assigneeId }).pipe(map(hkFromDto), fail());
  }
  start(id: string): Observable<HkTask> { return this.http.post<HkTaskDto>(`${this.baseUrl}/tasks/${id}/start`, {}).pipe(map(hkFromDto), fail()); }
  checks(id: string, checks: boolean[]): Observable<HkTask> { return this.http.put<HkTaskDto>(`${this.baseUrl}/tasks/${id}/checks`, { checks }).pipe(map(hkFromDto), fail()); }
  submit(id: string): Observable<HkTask> { return this.http.post<HkTaskDto>(`${this.baseUrl}/tasks/${id}/submit`, {}).pipe(map(hkFromDto), fail()); }
  review(id: string, approved: boolean, note: string): Observable<HkTask> {
    return this.http.post<HkTaskDto>(`${this.baseUrl}/tasks/${id}/review`, { approved, note }).pipe(map(hkFromDto), fail());
  }
  uploadPhoto(id: string, kind: 'before' | 'after', file: File): Observable<HkTask> {
    const form = new FormData();
    form.append('file', file, file.name);
    return this.http.post<HkTaskDto>(`${this.baseUrl}/tasks/${id}/photos/${kind}`, form).pipe(map(hkFromDto), fail());
  }
  removePhoto(id: string, kind: 'before' | 'after'): Observable<HkTask> {
    return this.http.delete<HkTaskDto>(`${this.baseUrl}/tasks/${id}/photos/${kind}`).pipe(map(hkFromDto), fail());
  }
  photo(id: string, kind: 'before' | 'after'): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/tasks/${id}/photos/${kind}`, { responseType: 'blob' }).pipe(fail());
  }
}
