import { ChangeDetectionStrategy, Component, DestroyRef, EventEmitter, Input, OnInit, Output, Signal, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DecimalPipe } from '@angular/common';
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
import { RegisterActions } from '../register-store/register.actions';
import { RegFilter, RegModule, RegPeriod, RegRow, RegSlice } from '../register-store/register.model';
import { selectRegister } from '../register-store/register.selectors';

interface DashCard { label: string; icon: string; tone: string; value: number; note: string }

const STATUSES: Record<RegModule, string[]> = {
  'MRD': ['Pending', 'Complete', 'Released'],
  'Insurance / TPA': ['Draft', 'Submitted', 'Query', 'Approved', 'Rejected', 'Settled'],
  'Operation theatre': ['Scheduled', 'In progress', 'Completed', 'Cancelled'],
  'Equipment': ['Available', 'In use', 'Maintenance', 'Out of service'],
};
const TITLES: Record<RegModule, { dash: string; list: string; total: string; noun: string; icon: string; add: string }> = {
  'MRD': { dash: 'MRD Dashboard', list: 'MRD Register', total: 'Total Documents', noun: 'documents', icon: 'pi-folder-open', add: 'Add Record' },
  'Insurance / TPA': { dash: 'Insurance / TPA Dashboard', list: 'Claims Register', total: 'Total Claims', noun: 'claims', icon: 'pi-shield', add: 'Add Claim' },
  'Operation theatre': { dash: 'Operation Theatre Dashboard', list: 'Theatre Schedule', total: 'Total Cases', noun: 'cases', icon: 'pi-calendar', add: 'Schedule Case' },
  'Equipment': { dash: 'Equipment Dashboard', list: 'Asset Register', total: 'Total Assets', noun: 'assets', icon: 'pi-cog', add: 'Add Asset' },
};
const MANAGE: Record<RegModule, string> = { 'MRD': 'mrd.manage', 'Insurance / TPA': 'insurance.manage', 'Operation theatre': 'theatre.manage', 'Equipment': 'equipment.manage' };

@Component({
  selector: 'app-register-board',
  standalone: true,
  imports: [FormsModule, DecimalPipe, Select, SelectButton, DatePicker, Dialog, FloatLabel, DataTable, HmsCell, FilterBar],
  templateUrl: './register-board.html',
  styleUrls: ['../../patients/patient-view/patient-view.css', './register-board.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RegisterBoard implements OnInit {
  private readonly store = inject(Store);
  private readonly destroyRef = inject(DestroyRef);
  private readonly session = inject(ApiSession);

  mod: RegModule = 'Operation theatre';
  state!: Signal<RegSlice>;

  @Input({ required: true }) set module(v: RegModule) {
    this.mod = v;
    this.state = this.store.selectSignal(selectRegister(v));
  }
  @Output() addRecord = new EventEmitter<void>();
  @Output() openRecord = new EventEmitter<RegRow>();

  readonly todayDate = new Date();
  readonly pageSizeOptions = [10, 20, 50, 100];
  readonly dateText = dateText;
  search = '';
  customFrom: string | null = null;
  customTo: string | null = null;
  readonly historyOf = signal<RegRow | null>(null);

  readonly periodOptions: { label: string; value: RegPeriod }[] = [
    { label: 'All', value: 'all' }, { label: 'Today', value: 'today' }, { label: 'This Week', value: 'week' },
    { label: 'This Month', value: 'month' }, { label: 'This Year', value: 'year' }, { label: 'Custom', value: 'custom' },
  ];

  get titles() { return TITLES[this.mod]; }
  get statusOptions() { return ['', ...STATUSES[this.mod]].map(v => ({ label: v || 'All statuses', value: v })); }
  get canManage() { return this.session.can(MANAGE[this.mod]); }
  get hasDue() { return this.mod === 'Insurance / TPA' || this.mod === 'Equipment'; }

  get filters(): RegFilter { return this.state().filters; }
  get period() { return this.filters.period; }
  get pageSize() { return this.filters.pageSize; }
  get firstRow() { return (this.filters.page - 1) * this.pageSize; }
  readonly columns: Column[] = [
    { field: 'number', header: 'Record', sortable: true }, { field: 'details', header: 'Details' }, { field: 'status', header: 'Status', sortable: true },
  ];
  get periodText(): string {
    const f = this.filters;
    switch (f.period) {
      case 'today': return 'Today';
      case 'week': return 'This Week';
      case 'month': return 'This Month';
      case 'year': return 'This Year';
      case 'custom': return f.from || f.to ? `${dateText(f.from)} to ${dateText(f.to)}` : 'In The Chosen Dates';
      default: return 'All Time';
    }
  }

  get cards(): DashCard[] {
    const s = this.state(), c = s.statusCounts, n = (k: string) => c[k] ?? 0, p = this.periodText;
    switch (this.mod) {
      case 'Operation theatre':
        return [
          { label: 'Total Cases', icon: 'pi-calendar', tone: 'blue', value: s.totalAll, note: 'Scheduled so far' },
          { label: 'Scheduled', icon: 'pi-clock', tone: 'sand', value: n('Scheduled'), note: `${s.todayCount} today · ${p}` },
          { label: 'In Progress', icon: 'pi-spinner', tone: 'purple', value: n('In progress'), note: 'In theatre now' },
          { label: 'Completed', icon: 'pi-check-circle', tone: 'teal', value: n('Completed'), note: p },
          { label: 'Cancelled', icon: 'pi-ban', tone: 'coral', value: n('Cancelled'), note: p },
        ];
      case 'Equipment':
        return [
          { label: 'Total Assets', icon: 'pi-cog', tone: 'blue', value: s.totalAll, note: 'In the register' },
          { label: 'Available', icon: 'pi-check-circle', tone: 'teal', value: n('Available'), note: p },
          { label: 'In Use', icon: 'pi-play', tone: 'purple', value: n('In use'), note: p },
          { label: 'Under Maintenance', icon: 'pi-wrench', tone: 'sand', value: n('Maintenance'), note: `${n('Out of service')} out of service` },
          { label: 'Service Due', icon: 'pi-exclamation-triangle', tone: 'coral', value: s.dueSoon, note: 'Overdue or within 30 days' },
        ];
      case 'Insurance / TPA':
        return [
          { label: 'Total Claims', icon: 'pi-shield', tone: 'blue', value: s.totalAll, note: 'In the register' },
          { label: 'Open Claims', icon: 'pi-send', tone: 'sand', value: n('Draft') + n('Submitted'), note: `Draft or submitted · ${p}` },
          { label: 'In Query', icon: 'pi-question-circle', tone: 'purple', value: n('Query'), note: p },
          { label: 'Approved', icon: 'pi-check-circle', tone: 'teal', value: n('Approved') + n('Settled'), note: `${n('Settled')} settled · ${p}` },
          { label: 'Follow-up Due', icon: 'pi-exclamation-triangle', tone: 'coral', value: s.dueSoon, note: `${n('Rejected')} rejected · overdue or ≤ 30 days` },
        ];
      default:
        return [
          { label: 'Total Documents', icon: 'pi-folder-open', tone: 'blue', value: s.totalAll, note: 'In the register' },
          { label: 'Pending', icon: 'pi-clock', tone: 'sand', value: n('Pending'), note: p },
          { label: 'Complete', icon: 'pi-check', tone: 'teal', value: n('Complete'), note: p },
          { label: 'Released', icon: 'pi-send', tone: 'purple', value: n('Released'), note: p },
          { label: 'Filed Today', icon: 'pi-calendar', tone: 'coral', value: s.todayCount, note: 'Dated today, not yet released' },
        ];
    }
  }

  ngOnInit(): void {
    const f = this.filters;
    this.search = f.search;
    this.customFrom = f.period === 'custom' ? f.from || null : null;
    this.customTo = f.period === 'custom' ? f.to || null : null;
    this.store.dispatch(RegisterActions.loadRecords({ module: this.mod, filters: { page: 1 } }));

    timer(60000, 60000)
      .pipe(filter(() => !this.state().loading && document.visibilityState === 'visible'), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.refresh(true));
  }

  onSearchInput(v: string): void { this.search = v; this.store.dispatch(RegisterActions.searchChanged({ module: this.mod, term: v })); }
  onStatusChange(v: string): void { this.load({ status: v ?? '', page: 1 }); }
  onPeriodChange(period: RegPeriod | null): void {
    if (!period) return;
    if (period === 'custom') { this.load({ period: 'custom' }); return; }
    this.customFrom = this.customTo = null;
    const { from, to } = periodRange(period);
    this.load({ period, from, to, page: 1 });
  }
  onCustomDatesChange(): void {
    if (!this.customFrom && !this.customTo) return;
    this.load({ period: 'custom', from: this.customFrom ?? '', to: this.customTo ?? '', page: 1 });
  }
  private load(filters: Partial<RegFilter>): void { this.store.dispatch(RegisterActions.loadRecords({ module: this.mod, filters })); }

  onPage(e: PageRequest): void {
    this.load({ page: Math.floor(e.first / e.rows) + 1, pageSize: e.rows, ...(e.sortField ? { sortField: e.sortField, sortOrder: e.sortOrder } : {}) });
  }

  get hasFilters(): boolean { const f = this.filters; return !!(this.search || f.status || (f.period && f.period !== 'all')); }

  resetFilters(): void {
    this.search = '';
    this.customFrom = this.customTo = null;
    this.store.dispatch(RegisterActions.resetFilters({ module: this.mod }));
    this.store.dispatch(RegisterActions.loadRecords({ module: this.mod }));
  }

  refresh(quiet = false): void {
    if (!quiet && this.state().loading) return;
    this.store.dispatch(RegisterActions.refreshRecords({ module: this.mod }));
  }

  overdue(r: RegRow): boolean { return !!r.dueDate && r.dueDate < localDay() && !['Settled', 'Rejected', 'Released', 'Completed', 'Cancelled'].includes(r.status); }

  timeline(r: RegRow): { when: string; text: string }[] {
    return [...r.history].reverse().map(line => {
      const m = /^(\d{4}-\d{2}-\d{2}) · (.*)$/.exec(line);
      return m ? { when: dateText(m[1]), text: m[2] } : { when: '', text: line };
    });
  }

  exportCsv(): void {
    exportToCsv(`${this.mod.toLowerCase().replace(/[^a-z]+/g, '-')}-register.csv`, this.state().items.map((r, n) => ({
      '#': this.firstRow + n + 1, 'Record': r.recordNumber, 'Title': r.title, 'Details': r.subtitle, 'Info': r.info, 'Due': r.dueDate ?? '', 'Status': r.status,
    })));
  }

}
