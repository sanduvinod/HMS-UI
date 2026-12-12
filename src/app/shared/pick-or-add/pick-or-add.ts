import { ChangeDetectionStrategy, ChangeDetectorRef, Component, forwardRef, inject, input, signal } from '@angular/core';
import { ControlValueAccessor, FormsModule, NG_VALUE_ACCESSOR } from '@angular/forms';
import { Select } from 'primeng/select';
import { InputText } from 'primeng/inputtext';
import { FloatLabel } from 'primeng/floatlabel';

@Component({
  selector: 'app-pick-or-add',
  standalone: true,
  imports: [FormsModule, Select, InputText, FloatLabel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => PickOrAdd), multi: true }],
  template: `
    @if (!adding()) {
      <p-floatlabel variant="on">
        <p-select [inputId]="inputId()" [options]="choices()" optionLabel="label" optionValue="value" [ngModel]="value" (ngModelChange)="set($event)" [ngModelOptions]="{ standalone: true }"
          [filter]="true" filterBy="label" [emptyFilterMessage]="'No ' + noun() + ' found'" [emptyMessage]="'No ' + noun() + ' yet. Use Add new ' + noun() + '.'"
          [disabled]="disabled" appendTo="body" styleClass="w-100 h-44-select" [class.ng-invalid]="invalid()" [class.ng-dirty]="invalid()"></p-select>
        <label [for]="inputId()">{{ label() }} @if (required()) { <span class="text-danger">*</span> }</label>
      </p-floatlabel>
      @if (!disabled) {
      <button type="button" class="btn btn-link btn-sm p-0 mt-1" (click)="startAdding()"><i class="pi pi-plus me-1" aria-hidden="true"></i>Add new {{ noun() }}</button>
      }
    } @else {
      <p-floatlabel variant="on">
        <input pInputText [id]="inputId() + 'New'" class="w-100 h-44" maxlength="80" autocomplete="off" [ngModel]="value" (ngModelChange)="set($event)" [ngModelOptions]="{ standalone: true }"
          [disabled]="disabled" [class.ng-invalid]="invalid()" [class.ng-dirty]="invalid()" />
        <label [for]="inputId() + 'New'">New {{ noun() }} @if (required()) { <span class="text-danger">*</span> }</label>
      </p-floatlabel>
      <button type="button" class="btn btn-link btn-sm p-0 mt-1" (click)="stopAdding()"><i class="pi pi-list me-1" aria-hidden="true"></i>Choose from the list</button>
    }
  `,
})
export class PickOrAdd implements ControlValueAccessor {
  private readonly cdr = inject(ChangeDetectorRef);
  readonly inputId = input('pickOrAdd');
  readonly label = input('Value');
  readonly noun = input('value');
  readonly options = input<string[]>([]);
  readonly required = input(true);
  readonly invalid = input(false);
  readonly adding = signal(false);

  value = '';
  disabled = false;
  private onChange: (v: string) => void = () => {};
  private onTouched: () => void = () => {};

  choices() { return this.options().map(o => ({ label: o, value: o })); }

  writeValue(v: string | null): void {
    this.value = v ?? '';
    if (this.value && !this.options().includes(this.value)) this.adding.set(true);
    else if (!this.value) this.adding.set(false);
    this.cdr.markForCheck();
  }
  registerOnChange(fn: (v: string) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(d: boolean): void { this.disabled = d; this.cdr.markForCheck(); }

  set(v: string | null): void { this.value = v ?? ''; this.onChange(this.value); this.onTouched(); }
  startAdding(): void { this.set(''); this.adding.set(true); setTimeout(() => document.getElementById(this.inputId() + 'New')?.focus(), 50); }
  stopAdding(): void { this.set(''); this.adding.set(false); }
}
