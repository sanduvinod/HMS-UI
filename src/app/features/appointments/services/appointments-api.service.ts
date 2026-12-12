import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, catchError, map, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { toApiError } from '../../../core/services/api-session';
import {
  AppointmentDto,
  AppointmentListFilter,
  AppointmentListResponse,
  AppointmentRow,
  BookAppointmentRequest,
  RescheduleAppointmentRequest,
  appointmentFromDto,
} from '../models/appointment.model';

const SORT_FIELDS: Record<string, string> = { patient: 'patient', doctor: 'doctor', token: 'token', date: 'date', status: 'status' };

interface AppointmentPageDto {
  items: AppointmentDto[];
  totalCount: number;
  totalAll: number;
  periodCount: number;
  statusCounts: Record<string, number>;
  page: number;
  pageSize: number;
}

@Injectable({ providedIn: 'root' })
export class AppointmentsApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl + '/appointments';

  getAppointments(f: AppointmentListFilter): Observable<AppointmentListResponse> {
    let params = new HttpParams().set('page', String(f.page || 1)).set('pageSize', String(f.pageSize || 10));
    if (f.search?.trim()) params = params.set('search', f.search.trim());
    if (f.status) params = params.set('status', f.status);
    if (f.doctorId) params = params.set('doctorId', f.doctorId);
    if (f.from) params = params.set('from', f.from);
    if (f.to) params = params.set('to', f.to);
    if (f.sortField) {
      params = params.set('sortBy', SORT_FIELDS[f.sortField] ?? 'date').set('sortOrder', f.sortOrder > 0 ? 'asc' : 'desc');
    }
    return this.http.get<AppointmentPageDto>(this.baseUrl, { params }).pipe(
      map(res => ({
        items: (res.items ?? []).map(appointmentFromDto),
        totalCount: res.totalCount ?? 0,
        totalAll: res.totalAll ?? 0,
        periodCount: res.periodCount ?? 0,
        statusCounts: res.statusCounts ?? {},
        page: res.page ?? f.page,
        pageSize: res.pageSize ?? f.pageSize,
      })),
      catchError(err => throwError(() => toApiError(err)))
    );
  }

  getById(id: string): Observable<AppointmentRow> {
    return this.http.get<AppointmentDto>(`${this.baseUrl}/${id}`).pipe(
      map(appointmentFromDto),
      catchError(err => throwError(() => toApiError(err)))
    );
  }

  getDay(date: string, doctorId?: string): Observable<AppointmentRow[]> {
    let params = new HttpParams().set('date', date);
    if (doctorId) params = params.set('doctorId', doctorId);
    return this.http.get<AppointmentDto[]>(this.baseUrl, { params }).pipe(
      map(list => list.map(appointmentFromDto)),
      catchError(err => throwError(() => toApiError(err)))
    );
  }

  book(body: BookAppointmentRequest): Observable<AppointmentRow> {
    return this.http.post<AppointmentDto>(this.baseUrl, body).pipe(
      map(appointmentFromDto),
      catchError(err => throwError(() => toApiError(err)))
    );
  }

  reschedule(id: string, body: RescheduleAppointmentRequest): Observable<AppointmentRow> {
    return this.http.put<AppointmentDto>(`${this.baseUrl}/${id}/reschedule`, body).pipe(
      map(appointmentFromDto),
      catchError(err => throwError(() => toApiError(err)))
    );
  }

  updateStatus(id: string, status: string, reason?: string): Observable<AppointmentRow> {
    let params = new HttpParams().set('status', status);
    if (reason) params = params.set('reason', reason);
    return this.http.put<AppointmentDto>(`${this.baseUrl}/${id}/status`, null, { params }).pipe(
      map(appointmentFromDto),
      catchError(err => throwError(() => toApiError(err)))
    );
  }
}
