import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, OperatorFunction, catchError, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { toApiError } from '../../core/services/api-session';

export type DxDepartment = 'Laboratory' | 'Radiology';

export interface DxResultLine { name: string; unit: string; value: string; range: string; flag: string; group?: string | null; options?: string[] | null }

export interface DxOrder {
  id: string; orderNumber: string; department: DxDepartment; patientId: string; patientName: string; uhid: string; gender: string | null; ageYears: number | null;
  ageText: string | null; mobile: string | null; testName: string; category: string | null; source: string; billNumber: string | null; admissionNumber: string | null; bed: string | null;
  sponsor: string | null; doctorName: string | null; priority: string; status: string; boxNumber: string | null; sampleCollectedAtUtc: string | null; collectedBy: string | null;
  externalLabName: string | null; externalSentAtUtc: string | null; externalExpectedOn: string | null; externalNote: string | null; externalReceivedAtUtc: string | null;
  method: string | null; sample: string | null; results: DxResultLine[]; freeForm: boolean; findings: string | null; impression: string | null;
  preparedBy: string | null; completedAtUtc: string | null; verifiedBy: string | null; verifiedByTitle: string | null; createdAtUtc: string; history: string[]; paymentPending: boolean;
  /** True once the bulk Invoice action generated this order's report. */
  reportIssued?: boolean;
  /** Buttons the API offers for this row. */
  allowedActions?: string[];
}

export interface DxOrderPage {
  items: DxOrder[]; totalCount: number; statusCounts: Record<string, number>; urgentOpen: number; completedToday: number; externalAwaited: number; externalReceived: number; page: number; pageSize: number;
}

export interface DxProvider { id: string; department: DxDepartment; name: string; contactPerson: string | null; phone: string | null; address: string | null }
export interface DxNewProvider { name: string; contactPerson?: string; phone?: string; address?: string }

export interface DxPeriod { key: 'today' | 'yesterday' | 'last7' | 'last30'; label: string; from: string; to: string; received: number; completed: number; pending: number }
export interface DxDashboard { department: string; today: string; periods: DxPeriod[] }

export interface DxTransition {
  to: 'Collected' | 'ExternalSent' | 'ExternalReceived' | 'Recall' | 'Completed' | 'Cancelled'; boxNumber?: string; externalLabName?: string; externalExpectedOn?: string | null;
  externalProviderId?: string; newProvider?: DxNewProvider;
  note?: string; reason?: string; report?: DxReport; verifiedBy?: string; verifiedByTitle?: string;
}

export interface DxReport { results?: DxResultLine[]; findings?: string; impression?: string }

export interface CatalogParam { name: string; unit: string; type: 'number' | 'text'; low?: number | null; high?: number | null; lowF?: number | null; highF?: number | null; normal?: string | null; rangeText?: string | null; group?: string | null; options?: string[] | null }

export interface CatalogTest {
  id?: string; department: DxDepartment; name: string; category?: string | null; source?: string; method?: string | null; sample?: string | null; schedule?: string | null; reportingTime?: string | null;
  parameters: CatalogParam[]; isActive: boolean;
}

export interface CatalogPage { items: CatalogTest[]; totalCount: number; labCount: number; radiologyCount: number; page: number; pageSize: number }

@Injectable({ providedIn: 'root' })
export class DiagnosticsApi {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;
  private fail<T>(): OperatorFunction<T, T> { return catchError((e: unknown) => throwError(() => toApiError(e as never))); }

  orders(department: DxDepartment, f: { tab: string; status: string; search: string; priority: string; page: number; pageSize: number }): Observable<DxOrderPage> {
    let p = new HttpParams().set('department', department).set('page', String(f.page)).set('pageSize', String(f.pageSize));
    p = p.set('tab', f.tab);
    if (f.status) p = p.set('status', f.status);
    if (f.priority) p = p.set('priority', f.priority);
    if (f.search.trim()) p = p.set('search', f.search.trim());
    return this.http.get<DxOrderPage>(`${this.api}/diagnostics/orders`, { params: p }).pipe(this.fail());
  }
  dashboard(department: DxDepartment): Observable<DxDashboard> {
    return this.http.get<DxDashboard>(`${this.api}/diagnostics/orders/dashboard`, { params: new HttpParams().set('department', department) }).pipe(this.fail());
  }
  providers(department: DxDepartment): Observable<DxProvider[]> {
    return this.http.get<DxProvider[]>(`${this.api}/diagnostics/orders/providers`, { params: new HttpParams().set('department', department) }).pipe(this.fail());
  }
  order(id: string): Observable<DxOrder> { return this.http.get<DxOrder>(`${this.api}/diagnostics/orders/${id}`).pipe(this.fail()); }
  saveResults(id: string, report: DxReport): Observable<DxOrder> { return this.http.put<DxOrder>(`${this.api}/diagnostics/orders/${id}/results`, report).pipe(this.fail()); }
  transition(id: string, body: DxTransition): Observable<DxOrder> { return this.http.post<DxOrder>(`${this.api}/diagnostics/orders/${id}/transition`, body).pipe(this.fail()); }

  catalog(f: { department: string; search: string; page: number; pageSize: number }, platform = false): Observable<CatalogPage> {
    let p = new HttpParams().set('page', String(f.page)).set('pageSize', String(f.pageSize));
    if (f.department) p = p.set('department', f.department);
    if (f.search.trim()) p = p.set('search', f.search.trim());
    return this.http.get<CatalogPage>(this.catalogUrl(platform), { params: p }).pipe(this.fail());
  }
  createTest(t: CatalogTest, platform = false): Observable<CatalogTest> { return this.http.post<CatalogTest>(this.catalogUrl(platform), t).pipe(this.fail()); }
  updateTest(id: string, t: CatalogTest, platform = false): Observable<CatalogTest> { return this.http.put<CatalogTest>(`${this.catalogUrl(platform)}/${id}`, t).pipe(this.fail()); }
  deleteTest(id: string, platform = false): Observable<void> { return this.http.delete<void>(`${this.catalogUrl(platform)}/${id}`).pipe(this.fail()); }
  private catalogUrl(platform: boolean) { return platform ? `${this.api}/superadmin/diagnostic-catalog` : `${this.api}/diagnostics/catalog`; }
}
