import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Store } from '@ngrx/store';
import { Dialog } from 'primeng/dialog';
import { Skeleton } from 'primeng/skeleton';
import { SettingsActions } from '../store/settings.actions';
import { selectHistory, selectHistoryError, selectHistoryLoading, selectHistoryTarget } from '../store/settings.selectors';

const NOUN: Record<string, string> = { role: 'Role', referral: 'Referral doctor', authority: 'Discount authority', hospital: 'Hospital details' };

@Component({
  selector: 'app-settings-history',
  standalone: true,
  imports: [Dialog, Skeleton],
  styleUrls: ['../../patients/patient-view/patient-view.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p-dialog [visible]="!!target()" (visibleChange)="!$event && close()" [modal]="true" [draggable]="false"
      [header]="'History · ' + (target() ? noun(target()!.kind) + ' · ' + target()!.title : '')" [style]="{ width: '36rem', maxWidth: '94vw' }">
      @if (error()) {
      <p class="small text-danger mb-0">{{ error() }}</p>
      } @else if (loading() || !history()) {
      @for (r of [1, 2, 3]; track r) { <p-skeleton width="100%" height="3.2rem" styleClass="mb-2"></p-skeleton> }
      } @else {
      <ol class="timeline">
        @for (e of history()!.entries; track $index) {
        <li class="timeline-item" [class.created]="e.action === 'Created'">
          <span class="timeline-dot" aria-hidden="true"></span>
          <div class="timeline-body">
            <div class="timeline-head"><b>{{ e.action }}</b><span class="timeline-when">{{ when(e.atUtc) }}</span></div>
            <div class="timeline-by">by {{ e.by }}</div>
            @for (c of e.changes; track $index) {
            <div class="timeline-change">
              <span class="change-field">{{ c.field }}</span>
              <span class="change-from">{{ c.from }}</span>
              <i class="pi pi-arrow-right" aria-hidden="true"></i>
              <span class="change-to">{{ c.to }}</span>
            </div>
            }
          </div>
        </li>
        } @empty {
        <li class="timeline-empty">Added on {{ when(history()!.registeredAtUtc) }}. No change has been recorded since.</li>
        }
      </ol>
      }
    </p-dialog>
  `,
})
export class SettingsHistory {
  private readonly store = inject(Store);
  readonly target = this.store.selectSignal(selectHistoryTarget);
  readonly history = this.store.selectSignal(selectHistory);
  readonly loading = this.store.selectSignal(selectHistoryLoading);
  readonly error = this.store.selectSignal(selectHistoryError);

  noun(kind: string) { return NOUN[kind] ?? 'Record'; }
  close() { this.store.dispatch(SettingsActions.closeHistory()); }

  when(utc: string): string {
    const d = new Date(utc.endsWith('Z') ? utc : utc + 'Z');
    return isNaN(d.getTime()) ? '—' : d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
}
