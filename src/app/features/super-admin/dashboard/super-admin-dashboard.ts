import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnInit,
  inject,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Column, DataTable, HmsCell } from '../../../shared/ui/data-table';
import { DatePicker } from 'primeng/datepicker';
import {
  SuperAdminService,
  SuperAdminDashboardStats,
} from '../../../core/services/super-admin.service';
import { errorMessage, ui } from '../../../core/services/api-session';

export type DatePeriodOption =
  | 'today'
  | 'yesterday'
  | 'last7'
  | 'last30'
  | 'thisMonth'
  | 'lastMonth'
  | 'thisYear'
  | 'custom';

export interface DateRangeLabel {
  key: DatePeriodOption;
  label: string;
}

@Component({
  selector: 'app-super-admin-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule, DataTable, HmsCell, DatePicker],
  templateUrl: './super-admin-dashboard.html',
  styleUrl: './super-admin-dashboard.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SuperAdminDashboard implements OnInit {
  readonly hospitalColumns: Column[] = [{ field: 'name', header: 'Hospital' }, { field: 'plan', header: 'Plan' }, { field: 'onboarded', header: 'Onboarded' }, { field: 'status', header: 'Status' }];
  readonly expiryColumns: Column[] = [{ field: 'hospital', header: 'Hospital' }, { field: 'plan', header: 'Plan' }, { field: 'expiry', header: 'Expiry Date' }, { field: 'days', header: 'Days Left' }];

  private readonly superAdmin = inject(SuperAdminService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly router = inject(Router);

  loading = true;
  error = '';

  stats: SuperAdminDashboardStats | null = null;

  dateFilterMenuOpen = false;
  selectedPeriod: DatePeriodOption = 'thisMonth';
  customFromDate = '';
  customToDate = '';
  dateRangeDisplayText = '';

  readonly periodOptions: DateRangeLabel[] = [
    { key: 'today', label: 'Today' },
    { key: 'yesterday', label: 'Yesterday' },
    { key: 'last7', label: 'Last 7 Days' },
    { key: 'last30', label: 'Last 30 Days' },
    { key: 'thisMonth', label: 'This Month' },
    { key: 'lastMonth', label: 'Last Month' },
    { key: 'thisYear', label: 'This Year' },
    { key: 'custom', label: 'Custom Range' },
  ];

  revenueChartPath = '';
  revenueChartArea = '';
  revenuePeakPoint: { x: number; y: number; label: string; amount: string } | null = null;
  revenueChartLabels: string[] = [];

  donutActiveOffset = 0;
  donutActiveLength = 0;
  donutExpiringOffset = 0;
  donutExpiringLength = 0;
  donutInactiveOffset = 0;
  donutInactiveLength = 0;
  readonly donutCircumference = 2 * Math.PI * 40;

  async ngOnInit(): Promise<void> {
    this.setDatePeriod('thisMonth', false);
    await this.loadData();
  }

  setDatePeriod(period: DatePeriodOption, reload = true): void {
    this.selectedPeriod = period;
    this.dateFilterMenuOpen = false;
    const now = new Date();

    if (period === 'today') {
      const todayStr = this.formatDateIso(now);
      this.customFromDate = todayStr;
      this.customToDate = todayStr;
      this.dateRangeDisplayText = this.formatDisplayDate(now);
    } else if (period === 'yesterday') {
      const yest = new Date(now);
      yest.setDate(yest.getDate() - 1);
      const yestStr = this.formatDateIso(yest);
      this.customFromDate = yestStr;
      this.customToDate = yestStr;
      this.dateRangeDisplayText = this.formatDisplayDate(yest);
    } else if (period === 'last7') {
      const past = new Date(now);
      past.setDate(past.getDate() - 6);
      this.customFromDate = this.formatDateIso(past);
      this.customToDate = this.formatDateIso(now);
      this.dateRangeDisplayText = `${this.formatDisplayDate(past)} - ${this.formatDisplayDate(now)}`;
    } else if (period === 'last30') {
      const past = new Date(now);
      past.setDate(past.getDate() - 29);
      this.customFromDate = this.formatDateIso(past);
      this.customToDate = this.formatDateIso(now);
      this.dateRangeDisplayText = `${this.formatDisplayDate(past)} - ${this.formatDisplayDate(now)}`;
    } else if (period === 'thisMonth') {
      const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
      this.customFromDate = this.formatDateIso(firstDay);
      this.customToDate = this.formatDateIso(now);
      this.dateRangeDisplayText = `${this.formatDisplayDate(firstDay)} - ${this.formatDisplayDate(now)}`;
    } else if (period === 'lastMonth') {
      const firstDayLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const lastDayLastMonth = new Date(now.getFullYear(), now.getMonth(), 0);
      this.customFromDate = this.formatDateIso(firstDayLastMonth);
      this.customToDate = this.formatDateIso(lastDayLastMonth);
      this.dateRangeDisplayText = `${this.formatDisplayDate(firstDayLastMonth)} - ${this.formatDisplayDate(lastDayLastMonth)}`;
    } else if (period === 'thisYear') {
      const firstDayYear = new Date(now.getFullYear(), 0, 1);
      this.customFromDate = this.formatDateIso(firstDayYear);
      this.customToDate = this.formatDateIso(now);
      this.dateRangeDisplayText = `${this.formatDisplayDate(firstDayYear)} - ${this.formatDisplayDate(now)}`;
    } else if (period === 'custom') {
      if (this.customFromDate && this.customToDate) {
        this.dateRangeDisplayText = `${this.formatDisplayDate(new Date(this.customFromDate))} - ${this.formatDisplayDate(new Date(this.customToDate))}`;
      } else {
        this.dateRangeDisplayText = 'Custom Range';
      }
    }

    this.cdr.markForCheck();
    if (reload) {
      void this.loadData();
    }
  }

  applyCustomRange(): void {
    if (!this.customFromDate || !this.customToDate) return;
    this.selectedPeriod = 'custom';
    this.dateFilterMenuOpen = false;
    this.dateRangeDisplayText = `${this.formatDisplayDate(new Date(this.customFromDate))} - ${this.formatDisplayDate(new Date(this.customToDate))}`;
    this.cdr.markForCheck();
    void this.loadData();
  }

  async loadData(): Promise<void> {
    this.loading = true;
    this.error = '';
    this.cdr.markForCheck();
    ui.redraw();
    try {
      this.stats = await this.superAdmin.getDashboardStats(
        this.customFromDate || undefined,
        this.customToDate || undefined
      );
      this.computeVisuals();
    } catch (e) {
      this.error = errorMessage(e);
    } finally {
      this.loading = false;
      this.cdr.markForCheck();
      ui.redraw();
    }
  }

  computeVisuals(): void {
    if (!this.stats) return;

    const status = this.stats.hospitalsByStatus || {
      activeCount: this.stats.activeHospitals,
      activePercent: 100,
      inactiveCount: this.stats.suspendedHospitals,
      inactivePercent: 0,
      expiringSoonCount: this.stats.expiringIn7Days,
      expiringSoonPercent: 0,
    };

    const circ = this.donutCircumference;
    const activePct = Math.max(0, Math.min(100, status.activePercent)) / 100;
    const expiringPct = Math.max(0, Math.min(100, status.expiringSoonPercent)) / 100;
    const inactivePct = Math.max(0, Math.min(100, status.inactivePercent)) / 100;

    this.donutActiveLength = activePct * circ;
    this.donutActiveOffset = 0;

    this.donutExpiringLength = expiringPct * circ;
    this.donutExpiringOffset = -this.donutActiveLength;

    this.donutInactiveLength = inactivePct * circ;
    this.donutInactiveOffset = -(this.donutActiveLength + this.donutExpiringLength);

    const points = this.stats.revenueTrends || [];
    if (points.length > 0) {
      const width = 500;
      const height = 140;
      const padding = 20;
      const chartWidth = width - padding * 2;
      const chartHeight = height - padding * 2;

      const maxVal = Math.max(1, ...points.map((p) => p.amount));
      const coordinates = points.map((p, idx) => {
        const x = padding + (idx / Math.max(1, points.length - 1)) * chartWidth;
        const y = height - padding - (p.amount / maxVal) * chartHeight;
        return { x, y, point: p };
      });

      let pathD = `M ${coordinates[0].x} ${coordinates[0].y}`;
      for (let i = 1; i < coordinates.length; i++) {
        const prev = coordinates[i - 1];
        const curr = coordinates[i];
        const cpX1 = prev.x + (curr.x - prev.x) / 2;
        const cpY1 = prev.y;
        const cpX2 = prev.x + (curr.x - prev.x) / 2;
        const cpY2 = curr.y;
        pathD += ` C ${cpX1} ${cpY1}, ${cpX2} ${cpY2}, ${curr.x} ${curr.y}`;
      }
      this.revenueChartPath = pathD;
      this.revenueChartArea = `${pathD} L ${coordinates[coordinates.length - 1].x} ${height - padding} L ${coordinates[0].x} ${height - padding} Z`;

      const lastPoint = coordinates[coordinates.length - 1];
      this.revenuePeakPoint = {
        x: lastPoint.x,
        y: lastPoint.y,
        label: lastPoint.point.dateLabel,
        amount: this.formatCurrency(lastPoint.point.amount),
      };

      this.revenueChartLabels = points.map((p) => p.dateLabel);
    } else {
      this.revenueChartPath = 'M 20 120 L 480 120';
      this.revenueChartArea = 'M 20 120 L 480 120 L 480 120 Z';
      this.revenuePeakPoint = null;
      this.revenueChartLabels = ['01 Nov', '15 Nov', '30 Nov'];
    }
  }

  getBarHeight(value: number, max: number = 12): number {
    return Math.max(4, Math.round((value / Math.max(1, max)) * 90));
  }

  formatCurrency(amount: number): string {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(amount);
  }

  formatDisplayDate(d: Date): string {
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }

  formatDateIso(d: Date): string {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  formatDate(isoString?: string | null): string {
    if (!isoString) return '—';
    return new Date(isoString).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }

  formatDateTime(isoString?: string | null): string {
    if (!isoString) return '—';
    return new Date(isoString).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  navigateTo(path: string): void {
    void this.router.navigateByUrl(path);
  }
}
