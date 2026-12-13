import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { SelectButton } from 'primeng/selectbutton';
import { timer } from 'rxjs';
import { errorMessage, ui } from '../../core/services/api-session';
import { Kpi, KpiGrid } from '../../shared/ui/kpi-grid';
import { DiagnosticsApi, DxDashboard, DxDepartment, DxPeriod } from './diagnostics-api';

/** Services received by Laboratory or Radiology for Today, Yesterday, Last 7 days and Last 30 days, counted by the server from the real orders. */
@Component({
  selector: 'app-diagnostics-dashboard',
  standalone: true,
  imports: [FormsModule, SelectButton, KpiGrid],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './diagnostics-dashboard.css',
  template: `
    <section class="dx-dash mb-4" [attr.aria-label]="department() + ' dashboard'">
      <div class="dash-toolbar">
        <div class="dash-title">
          <i class="pi pi-chart-bar" aria-hidden="true"></i>
          <span>{{ department() }} Dashboard</span>
          @if (current(); as p) { <small class="text-muted fw-normal">{{ rangeText(p) }}</small> }
        </div>
        <p-selectbutton class="period-switch" [options]="periodOptions" [ngModel]="period()" (ngModelChange)="period.set($event ?? 'today')"
          optionLabel="label" optionValue="value" [allowEmpty]="false" size="small" aria-label="Services received period"></p-selectbutton>
        <button type="button" class="btn btn-refresh h-44-btn px-3 d-inline-flex align-items-center gap-2" (click)="load()" [disabled]="loading()">
          <i class="pi pi-refresh" [class.pi-spin]="loading()" aria-hidden="true"></i><span>Refresh</span>
        </button>
      </div>
      @if (error()) { <div class="alert alert-danger py-2 mb-3" role="alert">{{ error() }}</div> }
      <div [class.is-loading]="loading()"><hms-kpi-grid [items]="kpis()" [label]="department() + ' services received'" /></div>
      @if (data(); as d) {
        <div class="dx-overview" aria-label="All periods">
          @for (p of d.periods; track p.key) {
            <button type="button" class="dx-chip" [class.active]="p.key === period()" (click)="period.set(p.key)">{{ p.label }} <b>{{ p.received }}</b></button>
          }
        </div>
      }
    </section>
  `,
})
export class DiagnosticsDashboard implements OnInit {
  private readonly api = inject(DiagnosticsApi);
  private readonly destroyRef = inject(DestroyRef);
  readonly department = input.required<DxDepartment>();

  readonly periodOptions: { label: string; value: DxPeriod['key'] }[] = [
    { label: 'Today', value: 'today' }, { label: 'Yesterday', value: 'yesterday' }, { label: 'Last 7 days', value: 'last7' }, { label: 'Last 30 days', value: 'last30' },
  ];
  readonly period = signal<DxPeriod['key']>('today');
  readonly data = signal<DxDashboard | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly current = computed(() => this.data()?.periods.find(p => p.key === this.period()) ?? null);
  readonly kpis = computed<Kpi[]>(() => {
    const p = this.current();
    const noun = this.department() === 'Radiology' ? 'scans' : 'tests';
    return [
      { label: 'Services received', value: p?.received ?? 0, icon: 'pi-inbox', tone: 'teal', caption: p ? p.label : '' },
      { label: 'Reports completed', value: p?.completed ?? 0, icon: 'pi-check-circle', tone: 'green', caption: `Finished ${noun} received in this period` },
      { label: 'Still pending', value: p?.pending ?? 0, icon: 'pi-hourglass', tone: 'amber', caption: `Received, report not yet completed` },
    ];
  });

  ngOnInit(): void {
    this.load();
    timer(60000, 60000).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => { if (!this.loading() && document.visibilityState === 'visible') this.load(true); });
  }

  load(quiet = false): void {
    if (!quiet) this.loading.set(true);
    this.error.set('');
    this.api.dashboard(this.department()).subscribe({
      next: r => { this.data.set(r); this.loading.set(false); ui.redraw(); },
      error: e => { this.error.set(errorMessage(e)); this.loading.set(false); ui.redraw(); },
    });
  }

  rangeText(p: DxPeriod): string {
    const fmt = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
    return p.from === p.to ? fmt(p.from) : `${fmt(p.from)} to ${fmt(p.to)}`;
  }
}
