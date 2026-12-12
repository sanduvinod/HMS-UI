import { ChangeDetectionStrategy, Component, ElementRef, effect, inject, viewChild } from '@angular/core';
import { HmsIcon } from './icon';
import { Overlay } from './overlay';

@Component({
  selector: 'hms-overlay-host',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HmsIcon],
  template: `
    <div class="hms-toasts" aria-live="polite">
      @for (t of o.toasts(); track t.id) {
        <div class="hms-toast" [class.is-error]="t.kind === 'error'" [class.is-success]="t.kind === 'success'" [attr.role]="t.kind === 'error' ? 'alert' : 'status'">
          <span class="hms-toast-text">{{ t.text }}</span>
          <button type="button" class="hms-toast-close" aria-label="Dismiss" (click)="o.dismiss(t.id)"><hms-icon name="close"/></button>
        </div>
      }
    </div>
    <dialog #dlg class="hms-confirm" aria-labelledby="hms-confirm-title" (cancel)="$event.preventDefault(); answer(false)">
      @if (o.confirmation(); as c) {
        <h2 id="hms-confirm-title">{{ c.title }}</h2>
        <p class="hms-confirm-message">{{ c.message }}</p>
        <div class="hms-confirm-actions">
          <button type="button" class="btn btn-secondary h-44-btn confirm-cancel" (click)="answer(false)">{{ c.cancelLabel }}</button>
          <button type="button" class="btn btn-primary h-44-btn" (click)="answer(true)">{{ c.confirmLabel }}</button>
        </div>
      }
    </dialog>`,
})
export class OverlayHost {
  protected readonly o = inject(Overlay);
  private readonly dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');

  constructor() {
    effect(() => {
      const el = this.dlg().nativeElement;
      const open = this.o.confirmation() !== null;
      if (open && !el.open) {
        el.showModal();
        queueMicrotask(() => el.querySelector<HTMLElement>('.confirm-cancel')?.focus());
      } else if (!open && el.open) el.close();
    });
  }

  protected answer(ok: boolean): void { this.o.confirmation()?.resolve(ok); }
}
