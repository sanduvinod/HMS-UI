import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { toApiError } from '../../../core/services/api-session';
import { DiscountAuthority, SaveDiscountAuthority } from './discount-authority.model';

@Injectable({ providedIn: 'root' })
export class DiscountAuthorityHttp {
  private readonly http = inject(HttpClient);
  private readonly url = environment.apiUrl + '/billing/discount-authorities';

  getAll(): Observable<DiscountAuthority[]> {
    return this.http.get<DiscountAuthority[]>(this.url).pipe(catchError(e => throwError(() => toApiError(e))));
  }
  save(id: string | null, body: SaveDiscountAuthority): Observable<DiscountAuthority> {
    const call = id ? this.http.put<DiscountAuthority>(`${this.url}/${id}`, body) : this.http.post<DiscountAuthority>(this.url, body);
    return call.pipe(catchError(e => throwError(() => toApiError(e))));
  }
}
