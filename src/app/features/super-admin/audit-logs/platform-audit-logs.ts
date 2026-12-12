import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnInit,
  inject,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Select } from 'primeng/select';
import { FloatLabel } from 'primeng/floatlabel';
import {
  SuperAdminService,
  PlatformAuditItem,
  HospitalItem,
} from '../../../core/services/super-admin.service';
import { errorMessage, ui } from '../../../core/services/api-session';
import { Toast } from '../../../shared/toast/toast';
import { exportToCsv } from '../../../shared/export-csv';
import { Column, DataTable, HmsCell } from '../../../shared/ui/data-table';
import { FilterBar } from '../../../shared/ui/filter-bar';
import { Kpi, KpiGrid } from '../../../shared/ui/kpi-grid';
import { StateBlock } from '../../../shared/ui/state-block';

@Component({
  selector: 'app-platform-audit-logs',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    Select,
    FloatLabel,
    Toast,
    DataTable,
    HmsCell,
    FilterBar,
    KpiGrid,
    StateBlock,
  ],
  templateUrl: './platform-audit-logs.html',
  styleUrl: './platform-audit-logs.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlatformAuditLogs implements OnInit {
  private readonly superAdmin = inject(SuperAdminService);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly columns: Column[] = [
    { field: 'occurredAtUtc', header: 'Timestamp', sortable: true },
    { field: 'action', header: 'Action Event', sortable: true },
    { field: 'entityType', header: 'Entity', sortable: true },
    { field: 'hospitalName', header: 'Hospital Scope', sortable: true },
    { field: 'actorUsername', header: 'Actor & IP', sortable: true },
  ];

  loading = true;
  error = '';
  notice = '';

  audits: PlatformAuditItem[] = [];
  hospitals: HospitalItem[] = [];

  searchQuery = '';
  categoryFilter: 'ALL' | 'HOSPITAL' | 'SUBSCRIPTION' | 'ADMIN' = 'ALL';
  selectedHospitalId = '';

  readonly categoryOptions = [
    { label: 'All Categories', value: 'ALL' },
    { label: 'Hospitals', value: 'HOSPITAL' },
    { label: 'Subscriptions', value: 'SUBSCRIPTION' },
    { label: 'Admins', value: 'ADMIN' },
  ];

  selectedAudit: PlatformAuditItem | null = null;
  showDetailModal = false;

  get hospitalOptions(): { label: string; value: string }[] {
    return [
      { label: 'All Hospitals', value: '' },
      ...this.hospitals.map((h) => ({
        label: `${h.name} (${h.code})`,
        value: h.id,
      })),
    ];
  }

  get kpis(): Kpi[] {
    return [
      { label: 'Audit Events', value: this.audits.length, caption: 'Latest stream', icon: 'pi-history', tone: 'teal' },
      { label: 'Audited Tenants', value: this.scopedHospitalCount, caption: 'Hospital scopes', icon: 'pi-building', tone: 'blue' },
      { label: 'Sensitive Actions', value: this.criticalEventsCount, caption: 'Status & credentials', icon: 'pi-shield', tone: 'coral' },
    ];
  }

  private memoKey = '';
  private memo: PlatformAuditItem[] = [];

  get filteredAudits(): PlatformAuditItem[] {
    const key = `${this.audits.length}|${this.categoryFilter}|${this.selectedHospitalId}|${this.searchQuery.trim()}`;
    if (key !== this.memoKey) {
      this.memoKey = key;
      this.memo = this.computeFiltered();
    }
    return this.memo;
  }

  private computeFiltered(): PlatformAuditItem[] {
    let list = this.audits;

    if (this.categoryFilter !== 'ALL') {
      const match = this.categoryFilter.toLowerCase();
      list = list.filter(
        (a) =>
          a.action.toLowerCase().includes(match) ||
          (a.entityType && a.entityType.toLowerCase().includes(match))
      );
    }

    if (this.selectedHospitalId) {
      list = list.filter((a) => a.hospitalId === this.selectedHospitalId);
    }

    if (this.searchQuery.trim()) {
      const q = this.searchQuery.trim().toLowerCase();
      list = list.filter(
        (a) =>
          a.action.toLowerCase().includes(q) ||
          (a.entityType && a.entityType.toLowerCase().includes(q)) ||
          (a.entityId && a.entityId.toLowerCase().includes(q)) ||
          (a.hospitalName && a.hospitalName.toLowerCase().includes(q)) ||
          (a.actorUsername && a.actorUsername.toLowerCase().includes(q)) ||
          (a.ipAddress && a.ipAddress.toLowerCase().includes(q)) ||
          (a.detailsJson && a.detailsJson.toLowerCase().includes(q))
      );
    }

    return list;
  }

  get criticalEventsCount(): number {
    return this.audits.filter((a) =>
      /DEACTIVATE|SUSPEND|RESET|REISSUE|EXTEND|DELETE|FAILED/i.test(a.action)
    ).length;
  }

  get scopedHospitalCount(): number {
    return new Set(this.audits.map((a) => a.hospitalId).filter((id) => !!id)).size;
  }

  async ngOnInit(): Promise<void> {
    await Promise.all([this.loadAudits(), this.loadHospitals()]);
  }

  async loadHospitals(): Promise<void> {
    try {
      this.hospitals = (await this.superAdmin.getHospitals()) || [];
    } catch {
    }
  }

  async loadAudits(): Promise<void> {
    this.loading = true;
    this.error = '';
    this.cdr.markForCheck();
    ui.redraw();

    try {
      this.audits = (await this.superAdmin.getAuditLogs({ limit: 300 })) || [];
      this.memoKey = '';
    } catch (e) {
      this.error = errorMessage(e);
    } finally {
      this.loading = false;
      this.cdr.markForCheck();
      ui.redraw();
    }
  }

  resetFilters(): void {
    this.searchQuery = '';
    this.categoryFilter = 'ALL';
    this.selectedHospitalId = '';
    this.cdr.markForCheck();
  }

  viewDetails(audit: PlatformAuditItem): void {
    this.selectedAudit = audit;
    this.showDetailModal = true;
    this.cdr.markForCheck();
  }

  closeDetails(): void {
    this.showDetailModal = false;
    this.selectedAudit = null;
    this.cdr.markForCheck();
  }

  parsedDetails(json?: string): any {
    if (!json) return null;
    try {
      return JSON.parse(json);
    } catch {
      return json;
    }
  }

  exportCsv(): void {
    exportToCsv(
      'platform-audit-logs',
      this.filteredAudits.map((a, idx) => ({
        '#': idx + 1,
        'Timestamp (UTC)': a.occurredAtUtc,
        Action: a.action,
        'Entity Type': a.entityType || '—',
        'Entity ID': a.entityId || '—',
        'Customer Hospital': a.hospitalName || 'Platform Global',
        Actor: a.actorUsername || 'System',
        'IP Address': a.ipAddress || '—',
        Details: a.detailsJson || '—',
      }))
    );
  }

  formatDate(isoString?: string | null): string {
    if (!isoString) return '—';
    return new Date(isoString).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  }
}
