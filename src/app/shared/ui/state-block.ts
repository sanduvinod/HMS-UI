import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

@Component({
  selector: 'hms-state-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="block" [class.error]="kind() === 'error'" [attr.role]="kind() === 'error' ? 'alert' : 'status'">
      <i class="pi" [class.pi-exclamation-triangle]="kind() === 'error'" [class.pi-inbox]="kind() === 'empty'" aria-hidden="true"></i>
      <p>{{ message() }}</p>
      <ng-content />
      @if (kind() === 'error' && retryable()) {<button type="button" (click)="retry.emit()">Try again</button>}
    </div>`,
  styles: `
    .block { display: flex; flex-direction: column; align-items: center; gap: .5rem; padding: 1.5rem 1rem; text-align: center; color: var(--muted);
             border: 1px dashed var(--border-strong); border-radius: var(--radius); }
    .block.error { color: var(--ink); border-style: solid; background: var(--surface-2); }
    i { font-size: 1.4rem; } p { margin: 0; }
    button { min-height: 44px; padding: 0 16px; border: 0; border-radius: var(--radius-sm); background: var(--primary); color: var(--on-dark); font-weight: 600; }`,
})
export class StateBlock {
  readonly kind = input<'empty' | 'error'>('empty');
  readonly message = input.required<string>();
  readonly retryable = input(true);
  readonly retry = output<void>();
}
