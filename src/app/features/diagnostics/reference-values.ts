import { Kpi, KpiGrid } from '../../shared/ui/kpi-grid';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { InputNumber } from 'primeng/inputnumber';
import { FloatLabel } from 'primeng/floatlabel';
import { Select } from 'primeng/select';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { errorMessage, ui } from '../../core/services/api-session';
import { askThen } from '../../shared/confirm';
import { Column, DataTable, HmsCell, PageRequest } from '../../shared/ui/data-table';
import { FilterBar } from '../../shared/ui/filter-bar';
import { CatalogParam, CatalogTest, DiagnosticsApi, DxDepartment } from './diagnostics-api';

const blank = (department: DxDepartment): CatalogTest => ({ department, name: '', category: '', method: '', sample: '', schedule: '', reportingTime: '', parameters: [], isActive: true });
const blankParam = (): CatalogParam => ({ name: '', unit: '', type: 'number', low: null, high: null, lowF: null, highF: null, normal: '', rangeText: '', group: '', options: [] });

@Component({
  selector: 'app-reference-values',
  standalone: true,
  imports: [FormsModule, Dialog, InputText, InputNumber, FloatLabel, Select, ToggleSwitch, DataTable, HmsCell, FilterBar, KpiGrid],
  templateUrl: './reference-values.html',
  styleUrls: ['../patients/patient-view/patient-view.css', './reference-values.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReferenceValues implements OnInit {
  private readonly api = inject(DiagnosticsApi);
  readonly scope = input<'hospital' | 'platform'>('hospital');

  readonly items = signal<CatalogTest[]>([]);
  readonly total = signal(0);
  readonly labCount = signal(0);
  readonly radiologyCount = signal(0);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly page = signal(1);
  readonly pageSize = signal(10);
  readonly search = signal('');
  readonly department = signal('');
  readonly kpis = computed<Kpi[]>(() => [
    { label: 'Tests', value: this.labCount() + this.radiologyCount(), caption: 'In the reference list', icon: 'pi-list' },
    { label: 'Laboratory', value: this.labCount(), caption: 'Laboratory tests', icon: 'pi-filter' },
    { label: 'Radiology', value: this.radiologyCount(), caption: 'Radiology tests', icon: 'pi-image' },
  ]);
  readonly firstRow = computed(() => (this.page() - 1) * this.pageSize());

  readonly editing = signal<CatalogTest | null>(null);
  readonly saving = signal(false);
  readonly formError = signal('');

  readonly columns: Column[] = [
    { field: 'name', header: 'Test' },
    { field: 'department', header: 'Department' },
    { field: 'parameters', header: 'Parameters' },
    { field: 'source', header: 'List' },
  ];
  readonly departmentOptions = [{ label: 'All departments', value: '' }, { label: 'Laboratory', value: 'Laboratory' }, { label: 'Radiology', value: 'Radiology' }];
  readonly departmentChoices = [{ label: 'Laboratory', value: 'Laboratory' }, { label: 'Radiology', value: 'Radiology' }];
  readonly typeOptions = [{ label: 'Number (with minimum and maximum)', value: 'number' }, { label: 'Text or choice (Positive / Negative)', value: 'text' }];

  ngOnInit(): void { this.load(); }

  load(): void {
    this.loading.set(true); this.error.set('');
    this.api.catalog({ department: this.department(), search: this.search(), page: this.page(), pageSize: this.pageSize() }, this.scope() === 'platform').subscribe({
      next: r => { this.items.set(r.items); this.total.set(r.totalCount); this.labCount.set(r.labCount); this.radiologyCount.set(r.radiologyCount); this.loading.set(false); ui.redraw(); },
      error: e => { this.error.set(errorMessage(e)); this.loading.set(false); ui.redraw(); },
    });
  }
  onSearch(v: string): void { this.search.set(v); this.page.set(1); this.load(); }
  onDepartment(v: string): void { this.department.set(v ?? ''); this.page.set(1); this.load(); }
  onPage(e: PageRequest): void { this.page.set(Math.floor(e.first / e.rows) + 1); this.pageSize.set(e.rows); this.load(); }

  summary(t: CatalogTest): string {
    if (t.department === 'Radiology') return 'Findings and impression';
    return t.parameters.length ? `${t.parameters.length} parameter${t.parameters.length === 1 ? '' : 's'}` : 'None yet';
  }

  create(): void { this.formError.set(''); this.editing.set(blank('Laboratory')); }
  edit(t: CatalogTest): void { this.formError.set(''); this.editing.set(structuredClone(t)); }
  close(): void { this.editing.set(null); }

  addParam(): void { const t = this.editing(); if (t) this.editing.set({ ...t, parameters: [...t.parameters, blankParam()] }); }
  removeParam(i: number): void { const t = this.editing(); if (t) this.editing.set({ ...t, parameters: t.parameters.filter((_, n) => n !== i) }); }
  optionsText(p: CatalogParam): string { return (p.options ?? []).join(', '); }
  setOptions(p: CatalogParam, v: string): void { p.options = v.split(',').map(x => x.trim()).filter(Boolean); }

  save(): void {
    const t = this.editing();
    if (!t || this.saving()) return;
    if (!t.name.trim()) { this.formError.set('Enter the test name.'); return; }
    for (const p of t.parameters) {
      if (!p.name.trim()) { this.formError.set('Every parameter needs a name.'); return; }
      if (p.type === 'number' && p.low != null && p.high != null && p.low > p.high) { this.formError.set(`${p.name}: the minimum is above the maximum.`); return; }
      if (p.type === 'number' && p.lowF != null && p.highF != null && p.lowF > p.highF) { this.formError.set(`${p.name}: the female minimum is above the maximum.`); return; }
    }
    this.saving.set(true); this.formError.set('');
    const platform = this.scope() === 'platform';
    const done = (name: string) => { this.saving.set(false); this.editing.set(null); ui.toast(`${name} saved`); this.load(); };
    const fail = (e: unknown) => { this.saving.set(false); this.formError.set(errorMessage(e)); ui.redraw(); };
    (t.id ? this.api.updateTest(t.id, t, platform) : this.api.createTest(t, platform)).subscribe({ next: r => done(r.name), error: fail });
  }

  remove(t: CatalogTest): void {
    const edited = t.source === 'Edited';
    const text = this.scope() === 'platform' ? `Delete "${t.name}" from the default list? Hospitals that did not change it lose it.` : edited ? `Reset "${t.name}" to the default values?` : `Delete "${t.name}"?`;
    askThen(text, () => this.api.deleteTest(t.id!, this.scope() === 'platform').subscribe({
      next: () => { ui.toast(edited ? 'Reset to the default' : 'Deleted'); this.load(); },
      error: e => ui.error(errorMessage(e)),
    }));
  }
}
