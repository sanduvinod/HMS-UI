import { Injectable, signal } from '@angular/core';

export type ToastKind = 'success' | 'error' | 'info';
export interface ToastItem { id: number; text: string; kind: ToastKind }
export interface ConfirmRequest { message: string; title: string; confirmLabel: string; cancelLabel: string; resolve: (ok: boolean) => void }

@Injectable({ providedIn: 'root' })
export class Overlay {
  readonly toasts = signal<ToastItem[]>([]);
  readonly confirmation = signal<ConfirmRequest | null>(null);
  private seq = 0;

  toast(text: string, kind: ToastKind = 'info', ms = kind === 'error' ? 8000 : 6000): void {
    const id = ++this.seq;
    this.toasts.update(l => [...l.filter(t => t.text !== text), { id, text, kind }].slice(-4));
    if (ms > 0) setTimeout(() => this.dismiss(id), ms);
  }

  dismiss(id: number): void { this.toasts.update(l => l.filter(t => t.id !== id)); }

  confirm(message: string, opts: { title?: string; confirmLabel?: string; cancelLabel?: string } = {}): Promise<boolean> {
    this.confirmation()?.resolve(false);
    return new Promise<boolean>(resolve => this.confirmation.set({
      message, title: opts.title ?? 'Please confirm', confirmLabel: opts.confirmLabel ?? 'Yes', cancelLabel: opts.cancelLabel ?? 'No',
      resolve: ok => { this.confirmation.set(null); resolve(ok); },
    }));
  }
}
