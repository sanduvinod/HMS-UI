import { ChangeDetectionStrategy, Component, OnInit, computed, inject } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { Select } from 'primeng/select';
import { FloatLabel } from 'primeng/floatlabel';
import { ApiSession } from '../../../core/services/api-session';
import { exportToCsv } from '../../../shared/export-csv';
import { Column, DataTable, HmsCell, PageRequest } from '../../../shared/ui/data-table';
import { FilterBar } from '../../../shared/ui/filter-bar';
import { Kpi, KpiGrid } from '../../../shared/ui/kpi-grid';
import { StateBlock } from '../../../shared/ui/state-block';
import { SettingsActions } from '../store/settings.actions';
import { ReferralRow } from '../store/settings.model';
import { selectReferrals } from '../store/settings.selectors';

export const REFERRAL_LABELS = { name: 'Registration Name', phone: 'Phone Number', status: 'Status', notes: 'Description' } as const;

@Component({
  selector: 'app-referral-doctors',
  standalone: true,
  imports: [FormsModule, DecimalPipe, Select, FloatLabel, DataTable, HmsCell, FilterBar, KpiGrid, StateBlock],
  templateUrl: './referral-doctors.html',
  styleUrls: ['../../patients/patient-view/patient-view.css', './referral-doctors.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReferralDoctors implements OnInit {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  readonly api = inject(ApiSession);
  readonly L = REFERRAL_LABELS;

  readonly slice = this.store.selectSignal(selectReferrals);
  readonly rows = computed(() => this.slice().items);
  readonly loading = computed(() => this.slice().loading);
  readonly error = computed(() => this.slice().error);
  readonly total = computed(() => this.slice().total);
  readonly totalAll = computed(() => this.slice().totalAll);
  readonly counts = computed(() => this.slice().counts);
  readonly pageSize = computed(() => this.slice().filters.pageSize);
  readonly firstRow = computed(() => (this.slice().filters.page - 1) * this.pageSize());
  readonly columns: Column[] = [
    { field: 'name', header: REFERRAL_LABELS.name, sortable: true },
    { field: 'phone', header: REFERRAL_LABELS.phone },
    { field: 'notes', header: REFERRAL_LABELS.notes },
    { field: 'status', header: REFERRAL_LABELS.status, sortable: true },
  ];
  readonly kpis = computed<Kpi[]>(() => [
    { label: 'Total Referral Doctors', value: this.totalAll(), caption: 'Registered', icon: 'pi-share-alt', tone: 'teal' },
    { label: 'Active', value: this.counts()['activeCount'] || 0, caption: 'Offered when registering patients', icon: 'pi-check-circle', tone: 'blue' },
    { label: 'Inactive', value: Math.max(0, this.totalAll() - (this.counts()['activeCount'] || 0)), caption: 'Hidden from patient registration', icon: 'pi-ban', tone: 'coral' },
  ]);

  readonly pageSizeOptions = [10, 20, 50];
  readonly statusOptions = [{ label: 'All statuses', value: '' }, { label: 'Active', value: 'Active' }, { label: 'Inactive', value: 'Inactive' }];

  search = '';
  statusFilter = '';

  get canManage() { return this.api.can('referraldoctors.manage') || this.api.can('settings.manage'); }

  ngOnInit(): void { this.store.dispatch(SettingsActions.loadPage({ slice: 'referrals', filters: { page: 1 } })); }

  get hasFilters() { return !!(this.search || this.statusFilter); }
  onSearchInput(v: string) { this.search = v; this.store.dispatch(SettingsActions.searchChanged({ slice: 'referrals', term: v })); }
  onStatus(v: string) { this.statusFilter = v ?? ''; this.store.dispatch(SettingsActions.loadPage({ slice: 'referrals', filters: { status: this.statusFilter, page: 1 } })); }
  onPage(e: PageRequest) {
    const page = Math.floor(e.first / e.rows) + 1;
    const field = e.sortField ?? undefined;
    this.store.dispatch(SettingsActions.loadPage({ slice: 'referrals', filters: { page, pageSize: e.rows, ...(field ? { sortField: field, sortOrder: e.sortOrder } : {}) } }));
  }
  resetFilters() { this.search = this.statusFilter = ''; this.store.dispatch(SettingsActions.resetFilters({ slice: 'referrals' })); this.store.dispatch(SettingsActions.loadPage({ slice: 'referrals' })); }
  refresh() { if (!this.loading()) this.store.dispatch(SettingsActions.refreshPage({ slice: 'referrals' })); }
  trackRow = (_: number, r: ReferralRow) => r.id;

  exportCsv() {
    exportToCsv('referral-doctors.csv', this.rows().map((r, i) => ({
      '#': this.firstRow() + i + 1, [REFERRAL_LABELS.name]: r.name, [REFERRAL_LABELS.phone]: r.phone || '', [REFERRAL_LABELS.notes]: r.notes || '', [REFERRAL_LABELS.status]: r.isActive ? 'Active' : 'Inactive',
    })));
  }

  openHistory(r: ReferralRow) { this.store.dispatch(SettingsActions.openHistory({ target: { kind: 'referral', id: r.id, title: r.name } })); }

  add() { void this.router.navigate(['/referral-doctors', 'new']); }
  edit(r: ReferralRow) { void this.router.navigate(['/referral-doctors', r.id, 'edit']); }
}
