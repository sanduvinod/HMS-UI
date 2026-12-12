import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, catchError, map, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { toApiError } from '../../../core/services/api-session';
import {
  CreatePatientRequest,
  Patient,
  PatientDto,
  PatientListFilter,
  PatientListResponse,
  UpdatePatientRequest,
  patientFromDto,
  patientToCreateRequest,
  patientToUpdateRequest,
} from '../models/patient.model';

const SORT_FIELDS: Record<string, string> = {
  name: 'name', id: 'uhid', phone: 'phone', city: 'city', registered: 'registered',
};

interface PatientPageDto {
  items: PatientDto[];
  totalCount: number;
  totalAll: number;
  periodCount: number;
  genderCounts: Record<string, number>;
  page: number;
  pageSize: number;
}

export interface PatientHistory {
  registeredAtUtc: string;
  registeredBy: string;
  entries: { atUtc: string; by: string; action: string; changes: { field: string; from: string; to: string }[] }[];
}

@Injectable({ providedIn: 'root' })
export class PatientsApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl + '/patients';

  getPatients(filters: PatientListFilter): Observable<PatientListResponse> {
    let params = new HttpParams()
      .set('page', String(filters.page || 1))
      .set('pageSize', String(filters.pageSize || 25));

    const search = filters.search?.trim();
    if (search) params = params.set('search', search);
    if (filters.gender?.trim()) params = params.set('gender', filters.gender.trim());
    if (filters.from) params = params.set('from', filters.from);
    if (filters.to) params = params.set('to', filters.to);
    if (filters.sortField) {
      params = params
        .set('sortBy', SORT_FIELDS[filters.sortField] ?? 'registered')
        .set('sortOrder', (filters.sortOrder ?? 1) > 0 ? 'asc' : 'desc');
    }

    return this.http.get<PatientPageDto>(this.baseUrl, { params }).pipe(
      map(res => ({
        items: (res.items ?? []).map(patientFromDto),
        totalCount: res.totalCount ?? 0,
        totalAll: res.totalAll ?? res.totalCount ?? 0,
        periodCount: res.periodCount ?? res.totalCount ?? 0,
        genderCounts: res.genderCounts ?? {},
        page: res.page ?? filters.page,
        pageSize: res.pageSize ?? filters.pageSize,
      })),
      catchError(err => throwError(() => toApiError(err)))
    );
  }

  getHistory(apiId: string): Observable<PatientHistory> {
    return this.http.get<PatientHistory>(`${this.baseUrl}/${encodeURIComponent(apiId)}/history`).pipe(
      catchError(err => throwError(() => toApiError(err)))
    );
  }

  getPatientById(id: string): Observable<Patient> {
    return this.http.get<PatientDto>(`${this.baseUrl}/${encodeURIComponent(id)}`).pipe(
      map(patientFromDto),
      catchError(err => throwError(() => toApiError(err)))
    );
  }

  createPatient(patient: Patient): Observable<Patient> {
    const payload: CreatePatientRequest = patientToCreateRequest(patient);
    return this.http.post<PatientDto>(this.baseUrl, payload).pipe(
      map(patientFromDto),
      catchError(err => throwError(() => toApiError(err)))
    );
  }

  updatePatient(apiId: string, patient: Patient): Observable<Patient> {
    const payload: UpdatePatientRequest = patientToUpdateRequest(patient);
    return this.http.put<PatientDto>(`${this.baseUrl}/${encodeURIComponent(apiId)}`, payload).pipe(
      map(patientFromDto),
      catchError(err => throwError(() => toApiError(err)))
    );
  }
}
