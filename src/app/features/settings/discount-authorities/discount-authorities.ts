import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Store } from '@ngrx/store';
import { Select } from 'primeng/select';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { FloatLabel } from 'primeng/floatlabel';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { ApiSession } from '../../../core/services/api-session';
import { exportToCsv } from '../../../shared/export-csv';
import { Column, DataTable, HmsCell, PageRequest } from '../../../shared/ui/data-table';
import { FilterBar } from '../../../shared/ui/filter-bar';
import { Kpi, KpiGrid } from '../../../shared/ui/kpi-grid';
import { StateBlock } from '../../../shared/ui/state-block';
import { SettingsActions } from '../store/settings.actions';
import { AuthorityRow } from '../store/settings.model';
import { selectAuthorities, selectSettingsSaving } from '../store/settings.selectors';

export const AUTHORITY_LABELS = { name: 'Authority', email: 'Email', percentage: 'Percentage', description: 'Description', status: 'Status' } as const;

@Component({
  selector: 'app-discount-authorities',
  standalone: true,
  imports: [FormsModule, ReactiveFormsModule, DecimalPipe, Select, Dialog, InputText, FloatLabel, ToggleSwitch, DataTable, HmsCell, FilterBar, KpiGrid, StateBlock],
  templateUrl: './discount-authorities.html',
  styleUrls: ['../../patients/patient-view/patient-view.css', './discount-authorities.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DiscountAuthorities implements OnInit {
  private readonly store = inject(Store);
  private readonly fb = inject(FormBuilder);
  readonly api = inject(ApiSession);
  readonly L = AUTHORITY_LABELS;

  readonly slice = this.store.selectSignal(selectAuthorities);
  readonly saving = this.store.selectSignal(selectSettingsSaving);
  readonly rows = computed(() => this.slice().items);
  readonly loading = computed(() => this.slice().loading);
  readonly error = computed(() => this.slice().error);
  readonly total = computed(() => this.slice().total);
  readonly totalAll = computed(() => this.slice().totalAll);
  readonly counts = computed(() => this.slice().counts);
  readonly pageSize = computed(() => this.slice().filters.pageSize);
  readonly firstRow = computed(() => (this.slice().filters.page - 1) * this.pageSize());
  readonly columns: Column[] = [
    { field: 'name', header: AUTHORITY_LABELS.name, sortable: true },
    { field: 'email', header: AUTHORITY_LABELS.email, sortable: true },
    { field: 'percentage', header: AUTHORITY_LABELS.percentage, sortable: true },
    { field: 'description', header: AUTHORITY_LABELS.description },
    { field: 'status', header: AUTHORITY_LABELS.status, sortable: true },
  ];
  readonly kpis = computed<Kpi[]>(() => [
    { label: 'Total Authorities', value: this.totalAll(), caption: 'May approve a discount', icon: 'pi-verified', tone: 'teal' },
    { label: 'Active', value: this.counts()['activeCount'] || 0, caption: 'Listed in OP billing', icon: 'pi-check-circle', tone: 'blue' },
    { label: 'Inactive', value: this.counts()['inactiveCount'] || 0, caption: 'Hidden from billing', icon: 'pi-ban', tone: 'coral' },
    { label: 'Highest Usual Discount', value: this.counts()['highestPercentage'] || 0, caption: 'Among active authorities', icon: 'pi-percentage', tone: 'purple' },
  ]);

  readonly pageSizeOptions = [10, 20, 50];
  readonly statusOptions = [{ label: 'All statuses', value: '' }, { label: 'Active', value: 'Active' }, { label: 'Inactive', value: 'Inactive' }];

  search = '';
  statusFilter = '';

  readonly showForm = signal(false);
  readonly editing = signal<AuthorityRow | null>(null);
  readonly submitted = signal(false);
  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    email: ['', [Validators.email, Validators.maxLength(200)]],
    percentage: [0 as number, [Validators.required, Validators.min(0), Validators.max(100)]],
    description: ['', Validators.maxLength(500)],
    isActive: [true],
  });

  get canManage() { return this.api.can('settings.manage'); }

  ngOnInit(): void { this.store.dispatch(SettingsActions.loadPage({ slice: 'authorities', filters: { page: 1 } })); }

  get hasFilters() { return !!(this.search || this.statusFilter); }
  onSearchInput(v: string) { this.search = v; this.store.dispatch(SettingsActions.searchChanged({ slice: 'authorities', term: v })); }
  onStatus(v: string) { this.statusFilter = v ?? ''; this.store.dispatch(SettingsActions.loadPage({ slice: 'authorities', filters: { status: this.statusFilter, page: 1 } })); }
  onPage(e: PageRequest) {
    const page = Math.floor(e.first / e.rows) + 1;
    const field = e.sortField ?? undefined;
    this.store.dispatch(SettingsActions.loadPage({ slice: 'authorities', filters: { page, pageSize: e.rows, ...(field ? { sortField: field, sortOrder: e.sortOrder } : {}) } }));
  }
  resetFilters() { this.search = this.statusFilter = ''; this.store.dispatch(SettingsActions.resetFilters({ slice: 'authorities' })); this.store.dispatch(SettingsActions.loadPage({ slice: 'authorities' })); }
  refresh() { if (!this.loading()) this.store.dispatch(SettingsActions.refreshPage({ slice: 'authorities' })); }
  trackRow = (_: number, r: AuthorityRow) => r.id;

  exportCsv() {
    exportToCsv('discount-authorities.csv', this.rows().map((r, i) => ({
      '#': this.firstRow() + i + 1, [AUTHORITY_LABELS.name]: r.name, [AUTHORITY_LABELS.email]: r.email || '', [AUTHORITY_LABELS.percentage]: `${r.percentage}%`,
      [AUTHORITY_LABELS.description]: r.description || '', [AUTHORITY_LABELS.status]: r.isActive ? 'Active' : 'Inactive',
    })));
  }

  openHistory(r: AuthorityRow) { this.store.dispatch(SettingsActions.openHistory({ target: { kind: 'authority', id: r.id, title: r.name } })); }

  open(r?: AuthorityRow) {
    this.editing.set(r ?? null);
    this.submitted.set(false);
    this.form.reset({ name: r?.name ?? '', email: r?.email ?? '', percentage: r?.percentage ?? 0, description: r?.description ?? '', isActive: r?.isActive ?? true });
    this.showForm.set(true);
  }
  close() { this.showForm.set(false); this.editing.set(null); }

  err(f: 'name' | 'email' | 'percentage'): string {
    if (!this.submitted()) return '';
    const c = this.form.controls[f];
    if (c.valid) return '';
    if (f === 'name') return 'Authority Name must be 2 to 120 characters.';
    if (f === 'email') return 'Enter a valid Email address.';
    return 'Percentage must be between 0 and 100.';
  }

  save() {
    this.submitted.set(true);
    if (this.err('name') || this.err('email') || this.err('percentage')) return;
    const v = this.form.getRawValue();
    this.store.dispatch(SettingsActions.saveAuthority({
      id: this.editing()?.id ?? null,
      form: { name: v.name.trim(), email: v.email.trim() || null, percentage: Number(v.percentage), description: v.description.trim() || null, isActive: v.isActive },
    }));
    this.close();
  }
}
