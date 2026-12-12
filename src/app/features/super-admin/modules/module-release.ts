import { Kpi, KpiGrid } from '../../../shared/ui/kpi-grid';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SuperAdminService, ModuleHospital, ModuleInfo, ModuleOverview } from '../../../core/services/super-admin.service';
import { errorMessage, ui } from '../../../core/services/api-session';
import { askThen } from '../../../shared/confirm';
import { PageHeader } from '../../../shared/ui/page-header';
import { StateBlock } from '../../../shared/ui/state-block';

@Component({
  selector: 'app-module-release',
  imports: [FormsModule, PageHeader, StateBlock, KpiGrid],
  templateUrl: './module-release.html',
  styleUrl: './module-release.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModuleRelease implements OnInit {
  private readonly api = inject(SuperAdminService);

  readonly overview = signal<ModuleOverview | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly search = signal('');
  readonly selectedId = signal<string | null>(null);
  readonly saving = signal<string[]>([]);
  readonly bulkBusy = signal(false);

  readonly hospitals = computed(() => {
    const q = this.search().trim().toLowerCase();
    return (this.overview()?.hospitals ?? []).filter(h => !q || h.name.toLowerCase().includes(q) || h.code.toLowerCase().includes(q));
  });
  readonly selected = computed<ModuleHospital | null>(() => (this.overview()?.hospitals ?? []).find(h => h.id === this.selectedId()) ?? null);
  readonly moduleCount = computed(() => this.overview()?.modules.length ?? 0);
  readonly activeCount = computed(() => this.selected()?.released.length ?? 0);

  readonly kpis = computed<Kpi[]>(() => {
    const all = this.overview()?.hospitals ?? [];
    return [
      { label: 'Hospitals', value: all.length, caption: 'On the platform', icon: 'pi-building' },
      { label: 'Active hospitals', value: all.filter(h => h.isActive).length, caption: 'Currently enabled', icon: 'pi-check-circle' },
      { label: 'Modules', value: this.moduleCount(), caption: 'Available to release', icon: 'pi-th-large' },
      { label: 'Module releases', value: all.reduce((n, h) => n + h.released.length, 0), caption: 'Across all hospitals', icon: 'pi-send' },
    ];
  });

  readonly sections = computed(() => {
    const out: { name: string; modules: ModuleInfo[] }[] = [];
    for (const m of this.overview()?.modules ?? []) {
      let group = out.find(g => g.name === m.section);
      if (!group) { group = { name: m.section, modules: [] }; out.push(group); }
      group.modules.push(m);
    }
    return out;
  });

  ngOnInit(): void { void this.load(); }

  async load(): Promise<void> {
    this.loading.set(true); this.error.set('');
    try {
      const o = await this.api.getModules();
      this.overview.set(o);
      if (!this.selectedId() && o.hospitals.length) this.selectedId.set(o.hospitals[0].id);
    } catch (e) { this.error.set(errorMessage(e)); }
    finally { this.loading.set(false); }
  }

  choose(id: string): void { this.selectedId.set(id); }
  isActive(key: string): boolean { return this.selected()?.released.includes(key) ?? false; }
  isSaving(key: string): boolean { return this.saving().includes(key); }
  has(h: ModuleHospital, key: string): boolean { return h.released.includes(key); }

  private setLocal(hospitalId: string, keys: string[], enable: boolean): void {
    this.overview.update(o => o && ({
      ...o,
      hospitals: o.hospitals.map(h => h.id !== hospitalId ? h : {
        ...h,
        released: o.modules.map(m => m.key).filter(k => keys.includes(k) ? enable : h.released.includes(k)),
      }),
    }));
  }

  async toggle(m: ModuleInfo): Promise<void> {
    const hospital = this.selected();
    if (!hospital || this.isSaving(m.key)) return;
    const enable = !this.isActive(m.key);
    this.saving.update(l => [...l, m.key]);
    this.setLocal(hospital.id, [m.key], enable);
    try {
      this.overview.set(await this.api.releaseModules({ hospitalIds: [hospital.id], moduleKeys: [m.key], enable }));
      ui.success(`${m.name} ${enable ? 'activated' : 'deactivated'} for ${hospital.name}.`);
    } catch (e) {
      this.setLocal(hospital.id, [m.key], !enable);
      ui.error(errorMessage(e));
    } finally { this.saving.update(l => l.filter(k => k !== m.key)); }
  }

  setAll(enable: boolean): void {
    const hospital = this.selected();
    if (!hospital || this.bulkBusy()) return;
    const all = (this.overview()?.modules ?? []).map(m => m.key);
    const go = async () => {
      this.bulkBusy.set(true);
      const before = hospital.released;
      this.setLocal(hospital.id, all, enable);
      try {
        this.overview.set(await this.api.releaseModules({ hospitalIds: [hospital.id], moduleKeys: all, enable }));
        ui.success(enable ? `All modules activated for ${hospital.name}.` : `${hospital.name} is back to core only.`);
      } catch (e) {
        this.overview.update(o => o && ({ ...o, hospitals: o.hospitals.map(h => h.id === hospital.id ? { ...h, released: before } : h) }));
        ui.error(errorMessage(e));
      } finally { this.bulkBusy.set(false); }
    };
    if (enable) void go();
    else askThen(`Deactivate every module for ${hospital.name}? Its users keep only Dashboard and Settings until you activate modules again. Roles keep their permissions, so activating restores them.`, () => void go());
  }
}
