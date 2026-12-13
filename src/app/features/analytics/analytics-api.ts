import { Injectable, inject } from '@angular/core';
import { ApiSession } from '../../core/services/api-session';

export interface CountPoint { label: string; count: number }
export interface AmountPoint { label: string; amount: number }
export interface TrendPoint { bucket: string; value: number }
export interface IpOpPoint { bucket: string; outpatient: number; inpatient: number; discharges: number }
export interface CollectionPoint { bucket: string; opBilling: number; ipBilling: number; pharmacy: number }
export interface DoctorStat { doctorId: string; name: string; specialization: string; appointments: number; completed: number; consultationFees: number }
export interface WardOccupancy { ward: string; total: number; occupied: number }

export interface AnalyticsOverview {
  from: string; to: string; granularity: 'day' | 'month'; timeZone: string; generatedAtUtc: string;
  patients: { totalActive: number; newInRange: number; registrations: TrendPoint[]; byGender: CountPoint[] } | null;
  appointments: { total: number; byStatus: CountPoint[]; bySpecialization: CountPoint[]; topDoctors: DoctorStat[] } | null;
  ipOpTrend: IpOpPoint[] | null;
  admissions: { currentlyAdmitted: number; admittedInRange: number; dischargedInRange: number; averageStayDays: number | null } | null;
  beds: { total: number; occupied: number; occupancyPercent: number; byStatus: CountPoint[]; byWard: WardOccupancy[] } | null;
  revenue: { totalCollected: number; trend: CollectionPoint[]; bySource: AmountPoint[]; byPaymentMode: AmountPoint[] } | null;
  outstanding: { opOutstanding: number; opInvoicesWithBalance: number; ipOutstanding: number; ipAdmissionsWithBalance: number } | null;
}

export interface PeriodCompare { current: number; previous: number; changePercent: number | null }
export interface RankedAmount { label: string; amount: number; count: number }
export interface AnalyticsInsights {
  from: string; to: string; granularity: 'day' | 'month';
  filter: { doctorId: string | null; paymentMode: string | null };
  doctorOptions: { id: string; name: string }[];
  comparison: {
    previousFrom: string; previousTo: string;
    newPatients: PeriodCompare | null; appointments: PeriodCompare | null; completedAppointments: PeriodCompare | null;
    admissions: PeriodCompare | null; discharges: PeriodCompare | null; collected: PeriodCompare | null;
  };
  operations: {
    appointments: number; completionRate: number; noShowRate: number; cancellationRate: number; repeatVisitRate: number; patientsSeen: number;
    byWeekday: CountPoint[]; byHour: CountPoint[];
  } | null;
  stays: { averageStayDays: number | null; discharges: number; bedTurnover: number | null } | null;
  financial: {
    opRevenueByCategory: RankedAmount[]; topServices: RankedAmount[]; opBilledByDoctor: RankedAmount[];
    paymentModeTrend: { bucket: string; byMode: Record<string, number> }[]; paymentModes: string[];
    outstandingAgeing: { label: string; amount: number; count: number }[]; topMedicines: RankedAmount[] | null;
  } | null;
  /** Laboratory and Radiology activity in the chosen dates (only the departments the user may see). */
  diagnostics: DiagnosticDepartment[];
}

export interface DiagnosticDepartment {
  department: 'Laboratory' | 'Radiology';
  total: number; completed: number; pending: number; cancelled: number; revenue: number;
  topServices: RankedAmount[];
}

export interface LiveAppointment { id: string; time: string; patientName: string; doctor: string; department: string; status: string }
export interface BillingToday { collectedToday: number; receipts: number }
export interface LiveAlert { severity: 'critical' | 'warning' | 'info'; title: string; detail: string; screen: string }
export interface BedGroup { total: number; available: number; occupied: number; other: number }
export interface LiveDashboard {
  today: string; timeZone: string; generatedAtUtc: string;
  totalPatients: number | null;
  recentPatients: { id: string; uhid: string; name: string; registeredAtUtc: string }[] | null;
  appointments: { todayTotal: number; pending: number; overdue: number; todayByStatus: CountPoint[]; today: LiveAppointment[] } | null;
  admissions: { active: number; longStayDays: number; longStay: number; longStayList: { admissionId: string; admissionNumber: string; days: number }[] } | null;
  beds: { total: number; occupancyPercent: number; byStatus: CountPoint[]; icu: BedGroup; general: BedGroup } | null;
  doctorsActive: number | null;
  departments: string[];
  pharmacy: { pendingPrescriptions: number; lowStock: number; outOfStock: number; expiringSoon: number; expiryWindowDays: number } | null;
  nursing: { openTasks: number; overdue: number } | null;
  finance: { collectedToday: number; collectedMonth: number; outstanding: number; pendingInvoices: number } | null;
  opBilling: BillingToday | null;
  ipBilling: BillingToday | null;
  alerts: LiveAlert[];
  activity: { atUtc: string; kind: string; text: string }[] | null;
}

export interface InsightFilter { doctorId?: string; paymentMode?: string }

@Injectable({ providedIn: 'root' })
export class AnalyticsApi {
  private readonly api = inject(ApiSession);
  overview(from: string, to: string): Promise<AnalyticsOverview> {
    return this.api.request<AnalyticsOverview>('GET', `/analytics/overview?from=${from}&to=${to}`);
  }
  live(f: InsightFilter & { department?: string } = {}): Promise<LiveDashboard> {
    const q = new URLSearchParams();
    if (f.doctorId) q.set('doctorId', f.doctorId);
    if (f.department) q.set('department', f.department);
    return this.api.request<LiveDashboard>('GET', `/analytics/live?${q}`);
  }
  insights(from: string, to: string, f: InsightFilter = {}): Promise<AnalyticsInsights> {
    const q = new URLSearchParams({ from, to });
    if (f.doctorId) q.set('doctorId', f.doctorId);
    if (f.paymentMode) q.set('paymentMode', f.paymentMode);
    return this.api.request<AnalyticsInsights>('GET', `/analytics/insights?${q}`);
  }
}
