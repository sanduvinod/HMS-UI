import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Store } from '@ngrx/store';
import { filter, timer } from 'rxjs';
import { Select } from 'primeng/select';
import { Dialog } from 'primeng/dialog';
import { Textarea } from 'primeng/textarea';
import { FloatLabel } from 'primeng/floatlabel';
import { ApiSession } from '../../../core/services/api-session';
import { exportToCsv } from '../../../shared/export-csv';
import { Column, DataTable, HmsCell, PageRequest } from '../../../shared/ui/data-table';
import { FilterBar } from '../../../shared/ui/filter-bar';
import { DxActions } from './store/dx.actions';
import { DxFilter, DxIndent } from './store/dx.model';
import { pharmSelectors } from './store/dx.selectors';

type IndentAction = { indent: DxIndent; status: 'Accepted' | 'Completed' | 'Rejected' } | null;
const DEPT = 'Pharmacy' as const;

@Component({
  selector: 'app-pharmacy-indents',
  imports: [FormsModule, Select, Dialog, Textarea, FloatLabel, DataTable, HmsCell, FilterBar],
  templateUrl: './pharmacy-indents.html',
  styleUrls: ['../../patients/patient-view/patient-view.css', './indents-board.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PharmacyIndents implements OnInit {
  private readonly store = inject(Store);
  private readonly destroyRef = inject(DestroyRef);
  private readonly session = inject(ApiSession);

  readonly indents = this.store.selectSignal(pharmSelectors.indents);
  readonly saving = this.store.selectSignal(pharmSelectors.saving);
  readonly filters = computed<DxFilter>(() => this.indents().filters);
  readonly pageSize = computed(() => this.filters().pageSize);
  readonly firstRow = computed(() => (this.filters().page - 1) * this.pageSize());
  readonly columns: Column[] = [
    { field: 'number', header: 'Indent', sortable: true },
    { field: 'patient', header: 'Patient', sortable: true },
    { field: 'item', header: 'Requested Item', sortable: true },
    { field: 'priority', header: 'Priority', sortable: true },
    { field: 'status', header: 'Status', sortable: true },
  ];

  readonly pageSizeOptions = [10, 20, 50, 100];
  readonly priorityOptions = [{ label: 'All priorities', value: '' }, { label: 'Routine', value: 'Routine' }, { label: 'Urgent', value: 'Urgent' }];
  readonly statusOptions = ['', 'Requested', 'Accepted', 'Completed', 'Rejected', 'Cancelled'].map(v => ({ label: v || 'All statuses', value: v }));

  search = '';
  statusFilter = '';
  priorityFilter = '';
  note = '';
  noteError = '';
  readonly action = signal<IndentAction>(null);
  readonly historyOf = signal<DxIndent | null>(null);

  get canWork() { return this.session.can('pharmacy.dispense'); }
  get hasFilters() { return !!(this.search || this.statusFilter || this.priorityFilter); }

  ngOnInit(): void {
    const f = this.filters();
    this.search = f.search ?? ''; this.statusFilter = f.status ?? ''; this.priorityFilter = f.priority ?? '';
    this.store.dispatch(DxActions.loadIndents({ dept: DEPT, filters: { page: 1 } }));
    timer(60000, 60000)
      .pipe(filter(() => !this.indents().loading && document.visibilityState === 'visible'), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.store.dispatch(DxActions.refreshIndents({ dept: DEPT })));
  }

  onSearch(v: string): void { this.search = v; this.store.dispatch(DxActions.indentsSearchChanged({ dept: DEPT, term: v })); }
  onStatus(v: string): void { this.statusFilter = v ?? ''; this.load({ status: this.statusFilter, page: 1 }); }
  onPriority(v: string): void { this.priorityFilter = v ?? ''; this.load({ priority: this.priorityFilter, page: 1 }); }
  private load(filters: Partial<DxFilter>): void { this.store.dispatch(DxActions.loadIndents({ dept: DEPT, filters })); }

  onPage(e: PageRequest): void {
    const page = Math.floor(e.first / e.rows) + 1;
    this.load({ page, pageSize: e.rows, ...(e.sortField ? { sortField: e.sortField, sortOrder: e.sortOrder } : {}) });
  }

  reset(): void {
    this.search = this.statusFilter = this.priorityFilter = '';
    this.store.dispatch(DxActions.resetFilters({ dept: DEPT }));
    this.store.dispatch(DxActions.loadIndents({ dept: DEPT }));
  }
  refresh(): void { if (!this.indents().loading) this.store.dispatch(DxActions.refreshIndents({ dept: DEPT })); }

  openAction(indent: DxIndent, status: 'Accepted' | 'Completed' | 'Rejected'): void { this.note = ''; this.noteError = ''; this.action.set({ indent, status }); }
  closeAction(): void { this.action.set(null); this.noteError = ''; }
  confirmAction(): void {
    const a = this.action();
    if (!a || this.saving()) return;
    if (a.status !== 'Accepted' && !this.note.trim()) { this.noteError = a.status === 'Completed' ? 'Enter the dispensing or sale reference.' : 'Enter a reason.'; return; }
    this.store.dispatch(DxActions.transitionIndent({ dept: DEPT, id: a.indent.id, status: a.status, note: this.note }));
    this.closeAction();
  }

  timeline(h: string[]): { when: string; text: string }[] {
    return [...h].reverse().map(line => {
      const m = /^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}) · (.*)$/.exec(line);
      return m ? { when: m[1], text: m[2] } : { when: '', text: line };
    });
  }

  exportCsv(): void {
    exportToCsv('pharmacy-indents.csv', this.indents().items.map((i, n) => ({
      '#': this.firstRow() + n + 1, 'Indent': i.indentNumber, 'Patient': i.patientName, 'Bed': i.bedNumber, 'Item': i.item, 'Quantity': i.quantity,
      'Priority': i.priority, 'Raised By': i.nurseName, 'Doctor Reference': i.reference, 'Status': i.status,
    })));
  }
  trackIndent = (_: number, i: DxIndent) => i.id;
}
