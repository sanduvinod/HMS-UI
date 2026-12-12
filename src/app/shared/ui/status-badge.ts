import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type Tone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

const TONES: Record<string, Tone> = {
  completed: 'success', paid: 'success', settled: 'success', active: 'success', discharged: 'success', available: 'success', approved: 'success', done: 'success', normal: 'success', resulted: 'success', released: 'success',
  'awaiting payment': 'warning', booked: 'info', admitted: 'info', ordered: 'info', scheduled: 'info', open: 'info', occupied: 'info', new: 'info',
  'checked in': 'warning', 'part paid': 'warning', 'refund pending': 'warning', pending: 'warning', collected: 'warning', 'in progress': 'warning', 'in consultation': 'warning', reserved: 'warning', cleaning: 'warning', abnormal: 'warning',
  cancelled: 'danger', 'no show': 'danger', unpaid: 'danger', rejected: 'danger', critical: 'danger', overdue: 'danger', failed: 'danger', inactive: 'danger', expired: 'danger',
};

export function toneOf(status: string | null | undefined): Tone {
  return TONES[(status ?? '').trim().toLowerCase()] ?? 'neutral';
}

@Component({
  selector: 'hms-status-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="b" [attr.data-tone]="resolved()"><i aria-hidden="true"></i>{{ status() || '—' }}</span>`,
  styles: `
    .b { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border-radius: 999px; font-size: var(--fs-xs); font-weight: var(--fw-semibold, 600); white-space: nowrap; background: var(--surface-2); color: var(--ink-2); }
    i { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
    [data-tone=success] { background: var(--success-soft); color: var(--success); }
    [data-tone=warning] { background: var(--warning-soft); color: var(--warning); }
    [data-tone=danger] { background: var(--danger-soft); color: var(--danger); }
    [data-tone=info] { background: var(--info-soft); color: var(--info); }`,
})
export class StatusBadge {
  readonly status = input<string | null | undefined>('');
  readonly tone = input<Tone | null>(null);
  protected readonly resolved = computed(() => this.tone() ?? toneOf(this.status()));
}
