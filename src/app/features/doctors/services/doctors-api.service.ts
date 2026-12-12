import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, catchError, map, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { toApiError } from '../../../core/services/api-session';
import {
  DoctorDto, DoctorFormValue, DoctorHistory, DoctorListFilter, DoctorListResponse, DoctorRow, doctorFromDto, doctorRequest,
} from '../models/doctor.model';

const SORT_FIELDS: Record<string, string> = { name: 'name', code: 'code', specialty: 'specialty', status: 'status', added: 'added' };

interface DoctorPageDto {
  items: DoctorDto[]; totalCount: number; totalAll: number; periodCount: number;
  statusCounts: Record<string, number>; specializations: string[]; page: number; pageSize: number;
}

@Injectable({ providedIn: 'root' })
export class DoctorsApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl + '/doctors';

  getDoctors(f: DoctorListFilter): Observable<DoctorListResponse> {
    let params = new HttpParams().set('page', String(f.page || 1)).set('pageSize', String(f.pageSize || 10));
    if (f.search?.trim()) params = params.set('search', f.search.trim());
    if (f.status) params = params.set('status', f.status);
    if (f.specialty) params = params.set('specialization', f.specialty);
    if (f.from) params = params.set('from', f.from);
    if (f.to) params = params.set('to', f.to);
    if (f.sortField) params = params.set('sortBy', SORT_FIELDS[f.sortField] ?? 'added').set('sortOrder', f.sortOrder > 0 ? 'asc' : 'desc');
    return this.http.get<DoctorPageDto>(this.baseUrl, { params }).pipe(
      map(res => ({
        items: (res.items ?? []).map(doctorFromDto), totalCount: res.totalCount ?? 0, totalAll: res.totalAll ?? 0,
        periodCount: res.periodCount ?? 0, statusCounts: res.statusCounts ?? {}, specializations: res.specializations ?? [],
        page: res.page ?? f.page, pageSize: res.pageSize ?? f.pageSize,
      })),
      catchError(err => throwError(() => toApiError(err)))
    );
  }

  getById(id: string): Observable<DoctorRow> {
    return this.http.get<DoctorDto>(`${this.baseUrl}/${id}`).pipe(map(doctorFromDto), catchError(err => throwError(() => toApiError(err))));
  }

  getHistory(id: string): Observable<DoctorHistory> {
    return this.http.get<DoctorHistory>(`${this.baseUrl}/${id}/history`).pipe(catchError(err => throwError(() => toApiError(err))));
  }

  create(v: DoctorFormValue): Observable<DoctorRow> {
    return this.http.post<DoctorDto>(this.baseUrl, doctorRequest(v)).pipe(map(doctorFromDto), catchError(err => throwError(() => toApiError(err))));
  }

  update(id: string, v: DoctorFormValue, previous?: DoctorRow): Observable<DoctorRow> {
    return this.http.put<DoctorDto>(`${this.baseUrl}/${id}`, doctorRequest(v, previous)).pipe(map(doctorFromDto), catchError(err => throwError(() => toApiError(err))));
  }
}
