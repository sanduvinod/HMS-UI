import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { FloatLabel } from 'primeng/floatlabel';
import { Select } from 'primeng/select';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { ApiSession, errorMessage, ui } from '../../../core/services/api-session';
import { HospitalConfig } from '../../../core/services/hospital-config';
import { askThen } from '../../../shared/confirm';
import { Column, DataTable, HmsCell } from '../../../shared/ui/data-table';
import { FilterBar } from '../../../shared/ui/filter-bar';
import { HospitalListsDto, applyHospitalLists } from '../settings-api';

interface ServiceRow { id: string; name: string; category: string; price: number; isActive: boolean; addedBy: string | null; addedOnUtc: string; isRegistrationFee?: boolean }

const PAGE_SIZE = 10;

@Component({
  selector: 'app-service-catalogue',
  standalone: true,
  imports: [FormsModule, DatePipe, Dialog, InputText, FloatLabel, Select, ToggleSwitch, DataTable, HmsCell, FilterBar],
  templateUrl: './service-catalogue.html',
  styleUrls: ['../../patients/patient-view/patient-view.css', './service-catalogue.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ServiceCatalogue implements OnInit {
  private readonly api = inject(ApiSession);
  private readonly config = inject(HospitalConfig);

  readonly pageSize = PAGE_SIZE;
  readonly services = signal<ServiceRow[]>([]);
  readonly categories = signal<string[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly saving = signal(false);

  readonly search = signal('');
  readonly categoryFilter = signal('');

  get canServices() { return this.api.can('billing.services.manage'); }
  get canCategories() { return this.api.can('settings.manage'); }

  readonly filtered = computed(() => {
    const q = this.search().trim().toLowerCase();
    const cat = this.categoryFilter();
    return this.services().filter(s => (!cat || s.category === cat) && (!q || s.name.toLowerCase().includes(q) || s.category.toLowerCase().includes(q)));
  });
  readonly columns: Column[] = [
    { field: 'name', header: 'Service', sortable: true }, { field: 'category', header: 'Category', sortable: true }, { field: 'price', header: 'Price', sortable: true, align: 'end' },
    { field: 'isActive', header: 'Status' }, { field: 'addedBy', header: 'Added By' }, { field: 'addedOnUtc', header: 'Added On', sortable: true },
  ];
  readonly categoryOptions = computed(() => [{ label: 'All categories', value: '' }, ...this.categories().map(c => ({ label: c, value: c }))]);
  readonly pickOptions = computed(() => this.categories().map(c => ({ label: c, value: c })));
  readonly feeCategory = computed(() => this.services().find(s => s.isRegistrationFee)?.category ?? '');
  isBuiltIn(c: string) { return c === this.feeCategory(); }
  readonly categoryCounts = computed(() => {
    const m = new Map<string, number>();
    for (const s of this.services()) m.set(s.category, (m.get(s.category) ?? 0) + 1);
    return m;
  });

  readonly serviceOpen = signal(false);
  readonly editingService = signal<ServiceRow | null>(null);
  svcName = ''; svcCategory = ''; svcPrice: number | null = null; svcActive = true;
  readonly svcError = signal('');

  readonly categoryOpen = signal(false);
  readonly editingCategory = signal<string | null>(null);
  catName = '';
  readonly catError = signal('');

  ngOnInit(): void { void this.load(); }

  async load() {
    this.loading.set(true);
    this.error.set('');
    try {
      const [svc, lists] = await Promise.all([
        this.api.request<ServiceRow[]>('GET', '/billing/services'),
        this.api.request<HospitalListsDto>('GET', '/settings/lists'),
      ]);
      this.services.set(Array.isArray(svc) ? svc : []);
      this.categories.set(lists.categories);
    } catch (e) {
      this.error.set(errorMessage(e));
    }
    this.loading.set(false);
  }

  money(n: number) { return '₹ ' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  onSearch(v: string) { this.search.set(v); }
  onCategoryFilter(v: string) { this.categoryFilter.set(v ?? ''); }

  openService(s?: ServiceRow) {
    this.editingService.set(s ?? null);
    this.svcName = s?.name ?? '';
    this.svcCategory = s?.category ?? '';
    this.svcPrice = s?.price ?? null;
    this.svcActive = s?.isActive ?? true;
    this.svcError.set('');
    this.serviceOpen.set(true);
  }

  async saveService() {
    const name = this.svcName.trim(), category = this.svcCategory.trim();
    const price = Number(this.svcPrice);
    if (!name || name.length > 150) { this.svcError.set('Service name is required (up to 150 characters).'); return; }
    if (!category) { this.svcError.set('Choose a category.'); return; }
    if (this.svcPrice === null || String(this.svcPrice).trim() === '' || !isFinite(price) || price < 0 || price > 10000000 || Math.abs(Math.round(price * 100) - price * 100) > 1e-6) {
      this.svcError.set('Price is required: 0 or more, with up to two decimals.');
      return;
    }
    this.saving.set(true);
    try {
      const edit = this.editingService();
      const body = { name, category, price, isActive: this.svcActive };
      await (edit ? this.api.request('PUT', '/billing/services/' + edit.id, body) : this.api.request('POST', '/billing/services', body));
      this.serviceOpen.set(false);
      ui.toast(edit ? 'Service updated.' : 'Service added.', 'success');
      await this.load();
    } catch (e) {
      this.svcError.set(errorMessage(e));
    }
    this.saving.set(false);
  }

  deleteService(s: ServiceRow) {
    if (s.isRegistrationFee) return;
    askThen(`Delete the service "${s.name}"? Bills already raised keep their own copy of its name and price.`, () => {
      this.api.request('DELETE', '/billing/services/' + s.id)
        .then(() => { ui.toast('Service deleted.', 'success'); return this.load(); })
        .catch(e => ui.toast('The service was not deleted: ' + errorMessage(e), 'error'))
        .finally(() => ui.redraw());
    });
  }

  openCategory(name?: string) {
    this.editingCategory.set(name ?? null);
    this.catName = name ?? '';
    this.catError.set('');
    this.categoryOpen.set(true);
  }

  async saveCategory() {
    const name = this.catName.trim();
    if (name.length < 2 || name.length > 80) { this.catError.set('Category name must be 2 to 80 characters.'); return; }
    this.saving.set(true);
    try {
      const old = this.editingCategory();
      const lists = old
        ? await this.api.request<HospitalListsDto>('PUT', '/settings/categories/' + encodeURIComponent(old), { name })
        : await this.api.request<HospitalListsDto>('POST', '/settings/categories', { name });
      applyHospitalLists(this.config, lists);
      this.categoryOpen.set(false);
      ui.toast(old ? 'Category renamed.' : 'Category added.', 'success');
      await this.load();
    } catch (e) {
      this.catError.set(errorMessage(e));
    }
    this.saving.set(false);
  }

  deleteCategory(name: string) {
    askThen(`Delete the category "${name}"?`, () => {
      this.api.request<HospitalListsDto>('DELETE', '/settings/categories/' + encodeURIComponent(name))
        .then(lists => { applyHospitalLists(this.config, lists); ui.toast('Category deleted.', 'success'); return this.load(); })
        .catch(e => ui.toast('The category was not deleted: ' + errorMessage(e), 'error'))
        .finally(() => ui.redraw());
    });
  }
}
