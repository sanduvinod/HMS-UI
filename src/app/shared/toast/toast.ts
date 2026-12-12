import { Component, effect, inject, input, output, untracked } from '@angular/core';
import { Overlay } from '../ui/overlay';

@Component({
  selector: 'app-toast',
  template: '',
})
export class Toast {
  readonly message = input('');
  readonly cleared = output<void>();
  private readonly overlay = inject(Overlay);
  constructor() {
    effect(() => {
      const text = this.message().trim();
      if (!text) return;
      untracked(() => {
        this.overlay.toast(text, 'success', 4000);
        queueMicrotask(() => this.cleared.emit());
      });
    });
  }
}
