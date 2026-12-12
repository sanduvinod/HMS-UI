import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, effect, forwardRef, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ControlValueAccessor, FormsModule, NG_VALUE_ACCESSOR } from '@angular/forms';
import { Subject, catchError, debounceTime, distinctUntilChanged, of, switchMap } from 'rxjs';
import { Select } from 'primeng/select';
import { FloatLabel } from 'primeng/floatlabel';
import { LookupKind, PmHttpService } from '../../features/pharmacy/masters/store/pm-http.service';
import { LookupOption } from '../../features/pharmacy/masters/store/pm.model';

@Component({
  selector: 'app-lookup-select',
  standalone: true,
  imports: [FormsModule, Select, FloatLabel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => LookupSelect), multi: true }],
  template: `
    <p-floatlabel variant="on">
      <p-select [inputId]="inputId()" [options]="options()" optionLabel="name" optionValue="id" [ngModel]="value" (ngModelChange)="set($event)" [ngModelOptions]="{ standalone: true }"
        [filter]="true" filterBy="name" [showClear]="true" [disabled]="disabled || blocked()" appendTo="body" styleClass="w-100 h-44-select"
        [emptyFilterMessage]="loading() ? 'Searching...' : 'Nothing matches'" [emptyMessage]="loading() ? 'Loading...' : emptyText()"
        [class.ng-invalid]="invalid()" [class.ng-dirty]="invalid()" (onFilter)="onFilter($event.filter)" (onShow)="reload()">
        <ng-template #item let-o><span>{{ o.name }}</span>@if (o.detail) { <small class="text-muted ms-2">{{ o.detail }}</small> }</ng-template>
      </p-select>
      <label [for]="inputId()">{{ label() }} @if (required()) { <span class="text-danger">*</span> }</label>
    </p-floatlabel>
  `,
})
export class LookupSelect implements ControlValueAccessor {
  private readonly api = inject(PmHttpService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);

  readonly inputId = input('lookup');
  readonly label = input('Value');
  readonly kind = input.required<LookupKind>();
  readonly parentId = input<string | null>(null);
  readonly needsParent = input(false);
  readonly required = input(false);
  readonly invalid = input(false);
  readonly emptyText = input('Nothing has been added yet.');
  readonly selectedLabel = input<string | null>(null);

  readonly options = signal<LookupOption[]>([]);
  readonly loading = signal(false);
  readonly blocked = () => this.needsParent() && !this.parentId();

  value: string | null = null;
  disabled = false;
  private term = '';
  private readonly typed = new Subject<string>();
  private onChange: (v: string | null) => void = () => {};
  private onTouched: () => void = () => {};

  constructor() {
    this.typed.pipe(
      debounceTime(250), distinctUntilChanged(),
      switchMap(t => { this.loading.set(true); return this.api.lookup(this.kind(), t, this.parentId()).pipe(catchError(() => of([] as LookupOption[]))); }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(list => { this.loading.set(false); this.show(list); });

    effect(() => { this.kind(); this.parentId(); untracked(() => { this.term = ''; this.reload(); }); });
  }

  reload(): void {
    if (this.blocked()) { this.options.set([]); return; }
    this.loading.set(true);
    this.api.lookup(this.kind(), this.term, this.parentId()).pipe(catchError(() => of([] as LookupOption[])), takeUntilDestroyed(this.destroyRef))
      .subscribe(list => { this.loading.set(false); this.show(list); });
  }

  onFilter(text: string | undefined): void { this.term = text ?? ''; this.typed.next(this.term); }

  private show(list: LookupOption[]): void {
    const chosen = this.value && !list.some(o => o.id === this.value) ? this.known() : null;
    this.options.set(chosen ? [chosen, ...list] : list);
    this.cdr.markForCheck();
  }
  private known(): LookupOption | null {
    const old = this.options().find(o => o.id === this.value);
    if (old) return old;
    const name = this.selectedLabel();
    return name && this.value ? { id: this.value, name, detail: null } : null;
  }

  set(v: string | null): void { this.value = v ?? null; this.onChange(this.value); this.onTouched(); }
  writeValue(v: string | null): void {
    this.value = v || null;
    if (this.value && !this.options().some(o => o.id === this.value)) { const k = this.known(); if (k) this.options.update(l => [k, ...l]); }
    this.cdr.markForCheck();
  }
  registerOnChange(fn: (v: string | null) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(d: boolean): void { this.disabled = d; this.cdr.markForCheck(); }
}
