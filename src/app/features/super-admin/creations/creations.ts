import { Kpi, KpiGrid } from '../../../shared/ui/kpi-grid';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Dialog } from 'primeng/dialog';
import { FloatLabel } from 'primeng/floatlabel';
import { InputText } from 'primeng/inputtext';
import { Textarea } from 'primeng/textarea';
import {
  ApplyTemplateResult, CreationModule, CreationPermission, CreationRole, CreationsCatalog, HospitalItem, SuperAdminService,
} from '../../../core/services/super-admin.service';
import { errorMessage, ui } from '../../../core/services/api-session';
import { askThen } from '../../../shared/confirm';
import { PageHeader } from '../../../shared/ui/page-header';
import { StateBlock } from '../../../shared/ui/state-block';

type Kind = 'templates' | 'platform';

interface Editor {
  id: string | null;
  name: string;
  description: string;
  responsibilities: string;
  permissions: Set<string>;
  isActive: boolean;
  isSystem: boolean;
  isOwner: boolean;
}

@Component({
  selector: 'app-creations',
  imports: [DatePipe, FormsModule, Dialog, FloatLabel, InputText, Textarea, PageHeader, StateBlock, KpiGrid],
  templateUrl: './creations.html',
  styleUrl: './creations.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Creations implements OnInit {
  private readonly api = inject(SuperAdminService);

  readonly kind = signal<Kind>('templates');
  readonly catalog = signal<CreationsCatalog | null>(null);
  readonly templates = signal<CreationRole[]>([]);
  readonly platformRoles = signal<CreationRole[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly saving = signal(false);
  readonly editor = signal<Editor | null>(null);
  readonly editorError = signal('');
  readonly filter = signal('');

  readonly applyTarget = signal<CreationRole | null>(null);
  readonly hospitals = signal<HospitalItem[]>([]);
  readonly chosenHospitals = signal<Set<string>>(new Set());
  readonly applyResults = signal<ApplyTemplateResult[] | null>(null);

  readonly rows = computed(() => {
    const q = this.filter().trim().toLowerCase();
    const list = this.kind() === 'templates' ? this.templates() : this.platformRoles();
    return list.filter(r => !q || r.name.toLowerCase().includes(q) || (r.description ?? '').toLowerCase().includes(q));
  });

  readonly kpis = computed<Kpi[]>(() => [
    { label: 'Role templates', value: this.templates().length, caption: 'For hospitals', icon: 'pi-id-card' },
    { label: 'Platform roles', value: this.platformRoles().length, caption: 'Super Admin team', icon: 'pi-shield' },
    { label: 'Active roles', value: [...this.templates(), ...this.platformRoles()].filter(r => r.isActive).length, caption: 'Ready to use', icon: 'pi-check-circle' },
    { label: 'Modules', value: this.catalog()?.modules.length ?? 0, caption: 'With permissions', icon: 'pi-th-large' },
  ]);

  readonly platformModule = computed<CreationModule>(() => ({
    key: 'platform', name: 'Platform permissions', section: 'Platform', description: 'What a platform administrator may do in the Super Admin console.',
    screens: [], permissions: this.catalog()?.platformPermissions ?? [],
  }));

  readonly pickerModules = computed<CreationModule[]>(() =>
    this.kind() === 'templates' ? (this.catalog()?.modules ?? []).filter(m => m.permissions.length) : [this.platformModule()]);

  ngOnInit(): void { void this.load(); }

  async load(): Promise<void> {
    this.loading.set(true); this.error.set('');
    try {
      const [catalog, templates, platform] = await Promise.all([this.api.getCreationsCatalog(), this.api.getRoleTemplates(), this.api.getCreationPlatformRoles()]);
      this.catalog.set(catalog); this.templates.set(templates); this.platformRoles.set(platform);
    } catch (e) { this.error.set(errorMessage(e)); }
    finally { this.loading.set(false); }
  }

  switchTo(kind: Kind): void { this.kind.set(kind); this.filter.set(''); }

  permissionName(code: string): string {
    const all = [...(this.catalog()?.modules ?? []).flatMap(m => m.permissions), ...(this.catalog()?.platformPermissions ?? [])];
    return all.find(p => p.code === code)?.name ?? code;
  }

  openNew(): void {
    this.editorError.set('');
    this.editor.set({ id: null, name: '', description: '', responsibilities: '', permissions: new Set(), isActive: true, isSystem: false, isOwner: false });
  }

  openEdit(r: CreationRole): void {
    this.editorError.set('');
    this.editor.set({
      id: r.id, name: r.name, description: r.description ?? '', responsibilities: r.responsibilities.join('\n'),
      permissions: new Set(r.permissions), isActive: r.isActive, isSystem: r.isSystem, isOwner: r.isSystem && r.name === 'Platform Owner',
    });
  }

  closeEditor(): void { this.editor.set(null); }

  patch(change: Partial<Editor>): void { this.editor.update(e => e && { ...e, ...change }); }

  has(code: string): boolean { return this.editor()?.permissions.has(code) ?? false; }

  toggle(code: string): void {
    const e = this.editor();
    if (!e || e.isOwner) return;
    const next = new Set(e.permissions);
    if (!next.delete(code)) next.add(code);
    this.patch({ permissions: next });
  }

  moduleState(m: CreationModule): 'all' | 'some' | 'none' {
    const held = m.permissions.filter(p => this.has(p.code)).length;
    return held === 0 ? 'none' : held === m.permissions.length ? 'all' : 'some';
  }

  toggleModule(m: CreationModule): void {
    const e = this.editor();
    if (!e || e.isOwner) return;
    const next = new Set(e.permissions);
    const everything = this.moduleState(m) === 'all';
    for (const p of m.permissions) { if (everything) next.delete(p.code); else next.add(p.code); }
    this.patch({ permissions: next });
  }

  screensFor(m: CreationModule, p: CreationPermission): string {
    return m.screens.filter(s => s.requiredPermissions.includes(p.code)).map(s => s.label).join(', ');
  }

  async save(): Promise<void> {
    const e = this.editor();
    if (!e || this.saving()) return;
    if (e.name.trim().length < 2) { this.editorError.set('Enter a role name of at least 2 characters.'); return; }
    this.saving.set(true); this.editorError.set('');
    const body = {
      name: e.name.trim(), description: e.description.trim(), isActive: e.isActive,
      responsibilities: e.responsibilities.split('\n').map(s => s.trim()).filter(Boolean),
      permissions: [...e.permissions],
    };
    try {
      if (this.kind() === 'templates') await this.api.saveRoleTemplate(e.id, body);
      else await this.api.saveCreationPlatformRole(e.id, body);
      ui.success(`${body.name} saved.`);
      this.editor.set(null);
      await this.load();
    } catch (err) { this.editorError.set(errorMessage(err)); }
    finally { this.saving.set(false); }
  }

  remove(r: CreationRole): void {
    askThen(`Delete the role "${r.name}"? Hospitals that already received it keep their copy.`, async () => {
      try {
        if (this.kind() === 'templates') await this.api.deleteRoleTemplate(r.id);
        else await this.api.deleteCreationPlatformRole(r.id);
        ui.success(`${r.name} deleted.`);
        await this.load();
      } catch (err) { ui.error(errorMessage(err)); }
    });
  }

  async openApply(r: CreationRole): Promise<void> {
    this.applyResults.set(null); this.chosenHospitals.set(new Set()); this.applyTarget.set(r);
    if (!this.hospitals().length) {
      try { this.hospitals.set((await this.api.getHospitals()).filter(h => h.isActive !== false)); }
      catch (err) { ui.error(errorMessage(err)); }
    }
  }

  closeApply(): void { this.applyTarget.set(null); }

  toggleHospital(id: string): void {
    const next = new Set(this.chosenHospitals());
    if (!next.delete(id)) next.add(id);
    this.chosenHospitals.set(next);
  }

  async apply(): Promise<void> {
    const t = this.applyTarget();
    if (!t || this.saving() || !this.chosenHospitals().size) return;
    this.saving.set(true);
    try { this.applyResults.set(await this.api.applyRoleTemplate(t.id, [...this.chosenHospitals()])); }
    catch (err) { ui.error(errorMessage(err)); }
    finally { this.saving.set(false); }
  }
}
