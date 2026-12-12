import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DecimalPipe } from '@angular/common';
import { FormBuilder, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Actions, ofType } from '@ngrx/effects';
import { Store } from '@ngrx/store';
import { Select } from 'primeng/select';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { Textarea } from 'primeng/textarea';
import { FloatLabel } from 'primeng/floatlabel';
import { ProgressSpinner } from 'primeng/progressspinner';
import { ApiSession } from '../../../core/services/api-session';
import { askThen } from '../../../shared/confirm';
import { exportToCsv } from '../../../shared/export-csv';
import { Column, DataTable, HmsCell, PageRequest } from '../../../shared/ui/data-table';
import { FilterBar } from '../../../shared/ui/filter-bar';
import { Kpi, KpiGrid } from '../../../shared/ui/kpi-grid';
import { StateBlock } from '../../../shared/ui/state-block';
import { LookupSelect } from '../../../shared/lookup-select/lookup-select';
import { PmActions } from './store/pm.actions';
import { CategoryRow, ManufacturerRow, MedicineRow, PmFilter, PmKind, SupplierRow } from './store/pm.model';
import { selectCategories, selectManufacturers, selectMedicines, selectPmSaving, selectSuppliers } from './store/pm.selectors';

type Row = MedicineRow | CategoryRow | ManufacturerRow | SupplierRow;

const TITLES: Record<PmKind, { tab: string; icon: string; heading: string; one: string; add: string; search: string }> = {
  medicines: { tab: 'Medicines', icon: 'pi-box', heading: 'Medicine Catalogue', one: 'medicine', add: 'Add Medicine', search: 'Search name, generic name, code or manufacturer...' },
  categories: { tab: 'Categories', icon: 'pi-sitemap', heading: 'Major & Minor Categories', one: 'category', add: 'Add Category', search: 'Search category...' },
  manufacturers: { tab: 'Manufacturers', icon: 'pi-building', heading: 'Manufacturers', one: 'manufacturer', add: 'Add Manufacturer', search: 'Search name, contact or phone...' },
  suppliers: { tab: 'Suppliers', icon: 'pi-truck', heading: 'Suppliers & Vendors', one: 'supplier', add: 'Add Supplier', search: 'Search name, contact, phone or GST...' },
};

const STATUS: Column = { field: 'status', header: 'Status' };
const COLUMNS: Record<PmKind, Column[]> = {
  medicines: [{ field: 'm_name', header: 'Medicine' }, { field: 'm_cat', header: 'Category' }, { field: 'm_maker', header: 'Manufacturer' }, { field: 'm_loc', header: 'Kept at' }, { field: 'm_form', header: 'Form' }, STATUS],
  categories: [{ field: 'c_name', header: 'Category' }, { field: 'c_level', header: 'Level' }, { field: 'c_under', header: 'Under' }, { field: 'c_used', header: 'Used by' }, STATUS],
  manufacturers: [{ field: 'f_name', header: 'Manufacturer' }, { field: 'f_contact', header: 'Contact' }, { field: 'f_phone', header: 'Phone' }, { field: 'f_count', header: 'Medicines' }, STATUS],
  suppliers: [{ field: 's_name', header: 'Supplier' }, { field: 's_contact', header: 'Contact' }, { field: 's_gst', header: 'GST / Licence' }, STATUS],
};

@Component({
  selector: 'app-pharmacy-masters',
  standalone: true,
  imports: [FormsModule, ReactiveFormsModule, DecimalPipe, Select, Dialog, InputText, Textarea, FloatLabel, ProgressSpinner, LookupSelect, DataTable, HmsCell, FilterBar, KpiGrid, StateBlock],
  templateUrl: './pharmacy-masters.html',
  styleUrls: ['../../patients/patient-view/patient-view.css', './pharmacy-masters.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PharmacyMasters implements OnInit {
  private readonly store = inject(Store);
  private readonly actions$ = inject(Actions);
  private readonly destroyRef = inject(DestroyRef);
  private readonly session = inject(ApiSession);
  private readonly fb = inject(FormBuilder);

  readonly titles = TITLES;
  readonly kinds: PmKind[] = ['medicines', 'categories', 'manufacturers', 'suppliers'];
  readonly pageSizeOptions = [10, 20, 50, 100];
  readonly forms = ['Tablet', 'Capsule', 'Syrup', 'Suspension', 'Injection', 'Ointment', 'Cream', 'Drops', 'Inhaler', 'Powder', 'Other'];
  readonly units = ['strip', 'bottle', 'vial', 'box', 'ampoule', 'tube', 'sachet', 'piece'];
  readonly schedules = ['General', 'Schedule H', 'Schedule H1', 'Schedule X', 'Narcotic (NDPS)'];
  readonly levelOptions = [{ label: 'All levels', value: '' }, { label: 'Major', value: 'Major' }, { label: 'Minor', value: 'Minor' }];
  readonly statusOptions = [{ label: 'All statuses', value: '' }, { label: 'Active', value: 'Active' }, { label: 'Inactive', value: 'Inactive' }];
  readonly categoryLevels = [{ label: 'Major category', value: 'Major' }, { label: 'Minor category', value: 'Minor' }];

  readonly slices = {
    medicines: this.store.selectSignal(selectMedicines), categories: this.store.selectSignal(selectCategories),
    manufacturers: this.store.selectSignal(selectManufacturers), suppliers: this.store.selectSignal(selectSuppliers),
  };
  readonly saving = this.store.selectSignal(selectPmSaving);

  readonly kind = signal<PmKind>('medicines');
  readonly slice = computed(() => this.slices[this.kind()]());
  readonly rows = computed(() => this.slice().items as Row[]);
  readonly pageSize = computed(() => this.slice().filters.pageSize);
  readonly firstRow = computed(() => (this.slice().filters.page - 1) * this.pageSize());
  readonly columns = computed<Column[]>(() => COLUMNS[this.kind()]);
  readonly kpis = computed<Kpi[]>(() => {
    const s = this.slices;
    return [
      { label: 'Medicines', value: s.medicines().totalAll, caption: `${s.medicines().activeCount} active`, icon: 'pi-box', tone: 'blue' },
      { label: 'Categories', value: s.categories().totalAll, caption: 'Major and Minor', icon: 'pi-sitemap', tone: 'teal' },
      { label: 'Manufacturers', value: s.manufacturers().totalAll, caption: `${s.manufacturers().activeCount} active`, icon: 'pi-building', tone: 'purple' },
      { label: 'Suppliers', value: s.suppliers().totalAll, caption: `${s.suppliers().activeCount} active`, icon: 'pi-truck', tone: 'coral' },
      { label: 'No Shelf Location', value: s.medicines().noLocation, caption: 'Medicines to place', icon: 'pi-map-marker', tone: 'sand' },
    ];
  });

  search = '';
  statusFilter: '' | 'Active' | 'Inactive' = '';
  levelFilter: '' | 'Major' | 'Minor' = '';
  majorFilter: string | null = null;
  minorFilter: string | null = null;
  manufacturerFilter: string | null = null;

  readonly dialog = signal<{ kind: PmKind; row: Row | null } | null>(null);
  readonly submitted = signal(false);
  readonly formError = signal('');
  readonly formMajor = signal<string | null>(null);
  readonly isMinor = signal(false);

  form: FormGroup = this.fb.group({});

  get canManage() { return this.session.can('medicines.manage'); }

  ngOnInit(): void {
    for (const k of this.kinds) this.store.dispatch(PmActions.load({ kind: k, filters: { page: 1 } }));
    this.syncBoxes();
    this.actions$.pipe(ofType(PmActions.saveSuccess), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.closeDialog());
    this.actions$.pipe(ofType(PmActions.saveFailure), takeUntilDestroyed(this.destroyRef)).subscribe(a => this.formError.set(a.error));
  }

  setKind(k: PmKind): void { if (this.kind() === k) return; this.kind.set(k); this.syncBoxes(); }
  private syncBoxes(): void {
    const f = this.slice().filters;
    this.search = f.search; this.statusFilter = f.status; this.levelFilter = f.level;
    this.majorFilter = f.majorId || null; this.minorFilter = f.minorId || null; this.manufacturerFilter = f.manufacturerId || null;
  }

  onSearch(v: string): void { this.search = v; this.store.dispatch(PmActions.searchChanged({ kind: this.kind(), term: v })); }
  private load(filters: Partial<PmFilter>): void { this.store.dispatch(PmActions.load({ kind: this.kind(), filters: { ...filters, page: 1 } })); }
  onStatus(v: '' | 'Active' | 'Inactive'): void { this.statusFilter = v ?? ''; this.load({ status: this.statusFilter }); }
  onLevel(v: '' | 'Major' | 'Minor'): void { this.levelFilter = v ?? ''; this.load({ level: this.levelFilter }); }
  onMajorFilter(v: string | null): void { this.majorFilter = v; this.minorFilter = null; this.load({ majorId: v ?? '', minorId: '' }); }
  onMinorFilter(v: string | null): void { this.minorFilter = v; this.load({ minorId: v ?? '' }); }
  onManufacturerFilter(v: string | null): void { this.manufacturerFilter = v; this.load({ manufacturerId: v ?? '' }); }

  get hasFilters(): boolean { return !!(this.search || this.statusFilter || this.levelFilter || this.majorFilter || this.minorFilter || this.manufacturerFilter); }
  reset(): void {
    this.search = this.statusFilter = this.levelFilter = ''; this.majorFilter = this.minorFilter = this.manufacturerFilter = null;
    this.store.dispatch(PmActions.resetFilters({ kind: this.kind() }));
    this.store.dispatch(PmActions.load({ kind: this.kind() }));
  }
  refresh(): void { if (!this.slice().loading) for (const k of this.kinds) this.store.dispatch(PmActions.refresh({ kind: k })); }

  onPage(e: PageRequest): void {
    this.store.dispatch(PmActions.load({ kind: this.kind(), filters: { page: Math.floor(e.first / e.rows) + 1, pageSize: e.rows } }));
  }

  openForm(kind: PmKind, row: Row | null): void {
    this.submitted.set(false); this.formError.set('');
    const r = row as never as Record<string, unknown> | null;
    const v = <T>(k: string, d: T): T => (r && r[k] != null ? (r[k] as T) : d);
    const req = Validators.required;
    const name = (max: number) => [req, Validators.maxLength(max), Validators.pattern(/\S/)];
    switch (kind) {
      case 'medicines': {
        this.form = this.fb.group({
          name: [v('name', ''), name(200)], genericName: [v('genericName', ''), [Validators.maxLength(200)]],
          form: [v('form', 'Tablet'), [req]], unit: [v('unit', 'strip'), [req]],
          majorCategoryId: [v<string | null>('majorCategoryId', null)], minorCategoryId: [v<string | null>('minorCategoryId', null)], manufacturerId: [v<string | null>('manufacturerId', null)],
          storageFloor: [v('storageFloor', ''), [Validators.maxLength(40)]], storageRack: [v('storageRack', ''), [Validators.maxLength(40)]], storageBox: [v('storageBox', ''), [Validators.maxLength(40)]],
          drugSchedule: [v('drugSchedule', 'General'), [req]], reorderLevel: [v('reorderLevel', 20), [req, Validators.min(0)]],
          isActive: [v('isActive', true)],
        });
        this.formMajor.set(v<string | null>('majorCategoryId', null));
        break;
      }
      case 'categories':
        this.isMinor.set(!!r?.['parentCategoryId']);
        this.form = this.fb.group({
          level: [{ value: r?.['parentCategoryId'] ? 'Minor' : 'Major', disabled: !!r }], parentCategoryId: [v<string | null>('parentCategoryId', null)],
          name: [v('name', ''), name(100)], description: [v('description', ''), [Validators.maxLength(300)]], isActive: [v('isActive', true)],
        });
        break;
      case 'manufacturers':
        this.form = this.fb.group({
          name: [v('name', ''), name(150)], contactPerson: [v('contactPerson', ''), [Validators.maxLength(100)]],
          phone: [v('phone', ''), [Validators.maxLength(30), Validators.pattern(/^[0-9+()\-\s]*$/)]], address: [v('address', ''), [Validators.maxLength(300)]], isActive: [v('isActive', true)],
        });
        break;
      case 'suppliers':
        this.form = this.fb.group({
          name: [v('name', ''), name(150)], contactPerson: [v('contactPerson', ''), [Validators.maxLength(100)]],
          phone: [v('phone', ''), [Validators.maxLength(30), Validators.pattern(/^[0-9+()\-\s]*$/)]], email: [v('email', ''), [Validators.email, Validators.maxLength(150)]],
          gstNumber: [v('gstNumber', ''), [Validators.maxLength(30)]], drugLicenceNumber: [v('drugLicenceNumber', ''), [Validators.maxLength(50)]],
          address: [v('address', ''), [Validators.maxLength(300)]], isActive: [v('isActive', true)],
        });
        break;
    }
    this.dialog.set({ kind, row });
  }
  closeDialog(): void { this.dialog.set(null); this.formError.set(''); }

  onLevelChange(level: string): void { this.isMinor.set(level === 'Minor'); if (level !== 'Minor') this.form.get('parentCategoryId')?.setValue(null); }
  onFormMajor(id: string | null): void { this.formMajor.set(id); this.form.get('minorCategoryId')?.setValue(null); }

  bad(control: string): boolean { const c = this.form.get(control); return !!c && c.invalid && (c.dirty || c.touched || this.submitted()); }

  save(): void {
    const d = this.dialog();
    if (!d) return;
    this.submitted.set(true); this.formError.set('');
    if (d.kind === 'categories' && this.form.getRawValue()['level'] === 'Minor' && !this.form.get('parentCategoryId')?.value) {
      this.form.get('parentCategoryId')?.setErrors({ required: true });
    }
    if (this.form.invalid) { this.form.markAllAsTouched(); this.formError.set('Check the fields marked in red.'); return; }
    const raw = this.form.getRawValue() as Record<string, unknown>;
    let body: Record<string, unknown> = { ...raw };
    if (d.kind === 'medicines') {
      const m = d.row as MedicineRow | null;
      body = { ...raw, unitPrice: m?.unitPrice ?? 0, stockQuantity: m?.stockQuantity ?? 0, batchNumber: m?.batchNumber ?? null, expiryDate: m?.expiryDate ?? null };
    }
    if (d.kind === 'categories') { delete body['level']; if (!d.row && !this.isMinor()) body['parentCategoryId'] = null; }
    this.store.dispatch(PmActions.save({ kind: d.kind, id: d.row ? (d.row as { id: string }).id : null, body }));
  }

  remove(kind: PmKind, row: Row): void {
    askThen(`Delete ${TITLES[kind].one} "${row.name}"? This cannot be undone.`, () => this.store.dispatch(PmActions.remove({ kind, id: row.id })));
  }

  exportCsv(): void {
    const k = this.kind(), start = this.firstRow();
    const rows = this.rows().map((r, n) => {
      const base = { '#': start + n + 1 };
      if (k === 'medicines') {
        const m = r as MedicineRow;
        return { ...base, Code: m.medicineCode, Medicine: m.name, Generic: m.genericName ?? '', Form: m.form, Unit: m.unit, Major: m.majorCategoryName ?? '', Minor: m.minorCategoryName ?? '', Manufacturer: m.manufacturer ?? '', Location: m.storageLabel, Schedule: m.drugSchedule, 'Reorder level': m.reorderLevel, Status: m.isActive ? 'Active' : 'Inactive' };
      }
      if (k === 'categories') { const c = r as CategoryRow; return { ...base, Level: c.level, Category: c.name, 'Under Major': c.parentName ?? '', Description: c.description ?? '', Medicines: c.medicineCount, Status: c.isActive ? 'Active' : 'Inactive' }; }
      if (k === 'manufacturers') { const m = r as ManufacturerRow; return { ...base, Manufacturer: m.name, Contact: m.contactPerson ?? '', Phone: m.phone ?? '', Address: m.address ?? '', Medicines: m.medicineCount, Status: m.isActive ? 'Active' : 'Inactive' }; }
      const s = r as SupplierRow;
      return { ...base, Supplier: s.name, Contact: s.contactPerson ?? '', Phone: s.phone ?? '', Email: s.email ?? '', GST: s.gstNumber ?? '', 'Drug licence': s.drugLicenceNumber ?? '', Status: s.isActive ? 'Active' : 'Inactive' };
    });
    exportToCsv(`pharmacy-${k}.csv`, rows);
  }

  asMedicine(r: Row) { return r as MedicineRow; }
  asCategory(r: Row) { return r as CategoryRow; }
  asManufacturer(r: Row) { return r as ManufacturerRow; }
  asSupplier(r: Row) { return r as SupplierRow; }
  trackRow = (_: number, r: Row) => r.id;
  get dialogTitle(): string { const d = this.dialog(); return d ? `${d.row ? 'Edit' : 'Add'} ${TITLES[d.kind].one}` : ''; }
}
