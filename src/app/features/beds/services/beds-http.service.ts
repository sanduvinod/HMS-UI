import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, catchError, map, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { toApiError } from '../../../core/services/api-session';
import { BedDto, BedHistory, BedListFilter, BedListResponse, BedRow, CreateBedForm, WardRow, bedFromDto } from '../models/bed.model';

const SORT_FIELDS: Record<string, string> = { number: 'bed', ward: 'ward', rate: 'rate', status: 'status', date: 'date' };

interface PageDto { items: BedDto[]; totalCount: number; totalAll: number; statusCounts: Record<string, number>; page: number; pageSize: number }
interface WardDto { id: string; name: string; totalBeds: number; availableBeds: number }

@Injectable({ providedIn: 'root' })
export class BedsHttpService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl + '/beds';

  getBeds(f: Partial<BedListFilter>): Observable<BedListResponse> {
    let params = new HttpParams().set('paged', 'true').set('page', String(f.page || 1)).set('pageSize', String(f.pageSize || 10));
    if (f.search?.trim()) params = params.set('search', f.search.trim());
    if (f.status) params = params.set('status', f.status);
    if (f.wardId) params = params.set('wardId', f.wardId);
    if (f.sortField) params = params.set('sortBy', SORT_FIELDS[f.sortField] ?? 'date').set('sortOrder', (f.sortOrder ?? -1) > 0 ? 'asc' : 'desc');
    return this.http.get<PageDto>(this.baseUrl, { params }).pipe(
      map(r => ({
        items: (r.items ?? []).map(bedFromDto), totalCount: r.totalCount ?? 0, totalAll: r.totalAll ?? 0, statusCounts: r.statusCounts ?? {},
        page: r.page ?? f.page ?? 1, pageSize: r.pageSize ?? f.pageSize ?? 10,
      })),
      catchError(err => throwError(() => toApiError(err)))
    );
  }

  getWards(): Observable<WardRow[]> {
    return this.http.get<WardDto[]>(this.baseUrl + '/wards').pipe(
      map(list => (list ?? []).map(w => ({ id: w.id, name: w.name, totalBeds: w.totalBeds, availableBeds: w.availableBeds }))),
      catchError(err => throwError(() => toApiError(err)))
    );
  }

  createWard(name: string): Observable<WardRow> {
    return this.http.post<WardDto>(this.baseUrl + '/wards', { name }).pipe(
      map(w => ({ id: w.id, name: w.name, totalBeds: w.totalBeds, availableBeds: w.availableBeds })),
      catchError(err => throwError(() => toApiError(err)))
    );
  }

  createBed(wardId: string, f: CreateBedForm): Observable<BedRow> {
    const body = { wardId, bedNumber: f.bedNumber, roomNumber: f.roomNumber || null, dailyRate: f.dailyRate, cleaningCharge: f.cleaningCharge };
    return this.http.post<BedDto>(this.baseUrl, body).pipe(map(bedFromDto), catchError(err => throwError(() => toApiError(err))));
  }

  updateStatus(id: string, status: string): Observable<unknown> {
    return this.http.put(`${this.baseUrl}/${id}/status`, { status }).pipe(catchError(err => throwError(() => toApiError(err))));
  }

  transfer(admissionId: string, newBedId: string, reason: string): Observable<unknown> {
    return this.http.post(`${environment.apiUrl}/admissions/${admissionId}/transfer`, { newBedId, reason: reason || null })
      .pipe(catchError(err => throwError(() => toApiError(err))));
  }

  getHistory(id: string): Observable<BedHistory> {
    return this.http.get<BedHistory>(`${this.baseUrl}/${id}/history`).pipe(catchError(err => throwError(() => toApiError(err))));
  }
}
