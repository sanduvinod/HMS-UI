import { ChangeDetectionStrategy, Component, DestroyRef, EventEmitter, OnInit, Output, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Store } from '@ngrx/store';
import { filter, timer } from 'rxjs';
import { Select } from 'primeng/select';
import { SelectButton } from 'primeng/selectbutton';
import { DatePicker } from 'primeng/datepicker';
import { Dialog } from 'primeng/dialog';
import { FloatLabel } from 'primeng/floatlabel';
import { ApiSession } from '../../../core/services/api-session';
import { localDay } from '../../../core/services/hospital-config';
import { exportToCsv } from '../../../shared/export-csv';
import { Column, DataTable, HmsCell, PageRequest } from '../../../shared/ui/data-table';
import { FilterBar } from '../../../shared/ui/filter-bar';
import { dateText } from '../../patients/patient-fields';
import { periodRange } from '../../patients/patient-list/patient-list';
import { MembershipStore } from '../membership-store';
import { MembershipActions } from '../store/membership.actions';
import { MemberFilter, MemberRow, MembershipPeriod, PlanRow } from '../store/membership.model';
import { selectMembers, selectPlans } from '../store/membership.selectors';

type Tab = 'members' | 'plans';

@Component({
  selector: 'app-memberships-board',
  standalone: true,
  imports: [FormsModule, DecimalPipe, CurrencyPipe, Select, SelectButton, DatePicker, Dialog, FloatLabel, DataTable, HmsCell, FilterBar],
  templateUrl: './memberships-board.html',
  styleUrls: ['../../patients/patient-view/patient-view.css', './memberships-board.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MembershipsBoard implements OnInit {
  private readonly store = inject(Store);
  private readonly destroyRef = inject(DestroyRef);
  private readonly session = inject(ApiSession);
  private readonly legacy = inject(MembershipStore);

  @Output() renew = new EventEmitter<MemberRow>();
  @Output() cancel = new EventEmitter<MemberRow>();
  @Output() editPlan = new EventEmitter<PlanRow>();

  readonly members = this.store.selectSignal(selectMembers);
  readonly plans = this.store.selectSignal(selectPlans);

  readonly tab = signal<Tab>('members');
  readonly todayDate = new Date();
  readonly pageSizeOptions = [10, 20, 50, 100];
  readonly dateText = dateText;

  search = '';
  statusFilter = '';
  planFilter = '';
  customFrom: string | null = null;
  customTo: string | null = null;
  readonly historyOf = signal<MemberRow | null>(null);

  readonly periodOptions: { label: string; value: MembershipPeriod }[] = [
    { label: 'All', value: 'all' }, { label: 'Today', value: 'today' }, { label: 'This Week', value: 'week' },
    { label: 'This Month', value: 'month' }, { label: 'This Year', value: 'year' }, { label: 'Custom', value: 'custom' },
  ];
  readonly memberStatusOptions = ['', 'Active', 'Upcoming', 'Expired', 'Cancelled'].map(v => ({ label: v || 'All statuses', value: v }));
  readonly planStatusOptions = ['', 'Active', 'Inactive'].map(v => ({ label: v || 'All statuses', value: v }));
  get planOptions() { return [{ label: 'All plans', value: '' }, ...this.legacy.plans.filter(p => p.apiId).map(p => ({ label: p.name, value: p.apiId! }))]; }

  readonly onMembers = computed(() => this.tab() === 'members');
  readonly pageSize = computed(() => (this.onMembers() ? this.members().filters.pageSize : this.plans().filters.pageSize));
  readonly firstRow = computed(() => ((this.onMembers() ? this.members().filters.page : this.plans().filters.page) - 1) * this.pageSize());
  readonly memberColumns: Column[] = [
    { field: 'patient', header: 'Patient', sortable: true }, { field: 'number', header: 'Membership', sortable: true },
    { field: 'end', header: 'Period', sortable: true }, { field: 'fee', header: 'Type / Amount', sortable: true }, { field: 'status', header: 'Status' },
  ];
  readonly planColumns: Column[] = [
    { field: 'name', header: 'Plan', sortable: true }, { field: 'months', header: 'Validity', sortable: true },
    { field: 'fee', header: 'Fees', sortable: true }, { field: 'status', header: 'Status' },
  ];
  readonly loading = computed(() => (this.onMembers() ? this.members().loading : this.plans().loading));
  readonly error = computed(() => this.members().error || this.plans().error);
  readonly period = computed(() => this.members().filters.period);

  readonly periodText = computed(() => {
    switch (this.period()) {
      case 'today': return 'Today';
      case 'week': return 'This Week';
      case 'month': return 'This Month';
      case 'year': return 'This Year';
      case 'custom': {
        const f = this.members().filters;
        return f.from || f.to ? `${dateText(f.from)} to ${dateText(f.to)}` : 'In The Chosen Dates';
      }
      default: return 'All Time';
    }
  });

  readonly active = computed(() => this.members().statusCounts['Active'] ?? 0);
  readonly upcoming = computed(() => this.members().statusCounts['Upcoming'] ?? 0);
  readonly expired = computed(() => this.members().statusCounts['Expired'] ?? 0);
  readonly cancelledCount = computed(() => this.members().statusCounts['Cancelled'] ?? 0);

  get canSell() { return this.session.can('memberships.sell'); }
  get canManagePlans() { return this.session.can('memberships.plans.manage'); }

  ngOnInit(): void {
    const m = this.members().filters;
    this.search = m.search;
    this.statusFilter = m.status;
    this.planFilter = m.planId;
    this.customFrom = m.period === 'custom' ? m.from || null : null;
    this.customTo = m.period === 'custom' ? m.to || null : null;
    this.store.dispatch(MembershipActions.loadMembers({ filters: { page: 1 } }));
    this.store.dispatch(MembershipActions.loadPlans({ filters: { page: 1 } }));

    timer(60000, 60000)
      .pipe(filter(() => !this.loading() && document.visibilityState === 'visible'), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.refresh(true));
  }

  setTab(t: Tab): void {
    if (this.tab() === t) return;
    this.tab.set(t);
    if (t === 'members') { const f = this.members().filters; this.search = f.search; this.statusFilter = f.status; }
    else { const f = this.plans().filters; this.search = f.search; this.statusFilter = f.status; }
  }

  onSearchInput(v: string): void {
    this.search = v;
    this.store.dispatch(this.onMembers() ? MembershipActions.membersSearchChanged({ term: v }) : MembershipActions.plansSearchChanged({ term: v }));
  }
  onStatusChange(v: string): void {
    this.statusFilter = v ?? '';
    if (this.onMembers()) this.store.dispatch(MembershipActions.loadMembers({ filters: { status: this.statusFilter, page: 1 } }));
    else this.store.dispatch(MembershipActions.loadPlans({ filters: { status: this.statusFilter, page: 1 } }));
  }
  onPlanChange(v: string): void { this.planFilter = v ?? ''; this.loadMembers({ planId: this.planFilter, page: 1 }); }

  onPeriodChange(period: MembershipPeriod | null): void {
    if (!period) return;
    if (period === 'custom') { this.loadMembers({ period: 'custom' }); return; }
    this.customFrom = this.customTo = null;
    const { from, to } = periodRange(period);
    this.loadMembers({ period, from, to, page: 1 });
  }
  onCustomDatesChange(): void {
    if (!this.customFrom && !this.customTo) return;
    this.loadMembers({ period: 'custom', from: this.customFrom ?? '', to: this.customTo ?? '', page: 1 });
  }

  private loadMembers(filters: Partial<MemberFilter>): void { this.store.dispatch(MembershipActions.loadMembers({ filters })); }

  onPage(e: PageRequest): void {
    const f = { page: Math.floor(e.first / e.rows) + 1, pageSize: e.rows, ...(e.sortField ? { sortField: e.sortField, sortOrder: e.sortOrder } : {}) };
    this.store.dispatch(this.onMembers() ? MembershipActions.loadMembers({ filters: f }) : MembershipActions.loadPlans({ filters: f }));
  }

  get hasFilters(): boolean {
    return this.onMembers()
      ? !!(this.search || this.statusFilter || this.planFilter || this.period() !== 'all')
      : !!(this.search || this.statusFilter);
  }

  resetFilters(): void {
    this.search = this.statusFilter = '';
    if (this.onMembers()) {
      this.planFilter = '';
      this.customFrom = this.customTo = null;
      this.store.dispatch(MembershipActions.resetMemberFilters());
      this.store.dispatch(MembershipActions.loadMembers({}));
    } else {
      this.store.dispatch(MembershipActions.resetPlanFilters());
      this.store.dispatch(MembershipActions.loadPlans({}));
    }
  }

  refresh(quiet = false): void {
    if (!quiet && this.loading()) return;
    this.store.dispatch(MembershipActions.refreshMembers());
    this.store.dispatch(MembershipActions.refreshPlans());
  }

  status(m: MemberRow): string {
    const today = localDay();
    if (m.isCancelled) return 'Cancelled';
    if (m.startDate > today) return 'Upcoming';
    if (m.endDate <= today) return 'Expired';
    return 'Active';
  }
  canRenew(m: MemberRow) { return this.canSell && !m.isCancelled; }

  timeline(m: MemberRow): { when: string; text: string }[] {
    const rows = [{ when: dateText(m.startDate), text: `${m.purchaseType} · ${m.planName} (${m.discountPercent}% benefit)` }];
    if (m.renewedFromNumber) rows.push({ when: '', text: `Renewal of ${m.renewedFromNumber}` });
    rows.unshift({ when: dateText(m.endDate), text: m.isCancelled ? 'Cancelled before the end date' : 'Benefit ends (this day is not covered)' });
    return rows;
  }

  exportCsv(): void {
    if (this.onMembers()) {
      exportToCsv('memberships.csv', this.members().items.map((m, n) => ({
        '#': this.firstRow() + n + 1, 'Membership': m.membershipNumber, 'Patient': m.patientName, 'Patient ID': m.patientUhid, 'Plan': m.planName,
        'Start': m.startDate, 'End': m.endDate, 'Type': m.purchaseType, 'Fee (₹)': m.fee.toFixed(2), 'Status': this.status(m),
      })));
    } else {
      exportToCsv('membership-plans.csv', this.plans().items.map((p, n) => ({
        '#': this.firstRow() + n + 1, 'Plan': p.name, 'Months': p.months, 'Discount %': p.discountPercent, 'Purchase fee (₹)': p.purchaseFee.toFixed(2),
        'Renewal fee (₹)': p.renewalFee.toFixed(2), 'Services': p.services.join(', '), 'Status': p.isActive ? 'Active' : 'Inactive',
      })));
    }
  }

  trackMember = (_: number, m: MemberRow) => m.id;
  trackPlan = (_: number, p: PlanRow) => p.id;
}
