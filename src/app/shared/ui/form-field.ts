import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

let nextId = 0;

@Component({
  selector: 'hms-form-field',
  exportAs: 'hmsField',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="hms-field" [class.has-error]="!!error()">
      <label class="hms-field-label" [attr.for]="controlId()">{{ label() }}
        @if (required()) { <span class="hms-field-req" aria-hidden="true">*</span><span class="visually-hidden"> (required)</span> }
        @else if (showOptional()) { <span class="hms-field-opt">optional</span> }
      </label>
      <ng-content />
      @if (error()) { <small class="hms-field-error" role="alert" [id]="id + '-err'">{{ error() }}</small> }
      @else if (hint()) { <small class="hms-field-hint" [id]="id + '-hint'">{{ hint() }}</small> }
    </div>`,
  styles: `
    .hms-field { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
    .hms-field-label { font-size: var(--fs-sm); font-weight: var(--fw-semibold, 600); color: var(--ink-2, var(--ink)); }
    .hms-field-req { color: var(--danger); margin-left: 2px; }
    .hms-field-opt { margin-left: 6px; font-weight: 400; color: var(--muted); font-size: var(--fs-xs); }
    .hms-field-hint { color: var(--muted); font-size: var(--fs-xs); }
    .hms-field-error { color: var(--danger); font-size: var(--fs-xs); }
    .visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }`,
})
export class FormField {
  readonly id = 'hms-f' + ++nextId;
  readonly label = input.required<string>();
  readonly required = input(false);
  readonly showOptional = input(false);
  readonly hint = input('');
  readonly error = input<string | null>('');
  readonly for = input<string | null>(null);
  protected readonly controlId = computed(() => this.for() ?? this.id);
  get describedBy(): string | null { return this.error() ? this.id + '-err' : this.hint() ? this.id + '-hint' : null; }
}
