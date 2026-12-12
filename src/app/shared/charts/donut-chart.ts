import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ChartSlice } from './chart-model';

@Component({
  selector: 'hms-donut-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="wrap">
      <div class="ring" role="img" [attr.aria-label]="title() + ': ' + summary()" [style.background]="gradient()"><div class="hole"><b>{{ centre() }}</b><small>{{ centreLabel() }}</small></div></div>
      <ul class="legend">@for (s of slices(); track s.label) {<li><span><i [style.background]="s.color"></i>{{ s.label }}</span><b>{{ format()(s.value) }}</b></li>}</ul>
    </div>`,
  styles: `
    :host { display: block; }
    .wrap { display: flex; align-items: center; gap: 1.25rem; flex-wrap: wrap; }
    .ring { width: 8.5rem; height: 8.5rem; border-radius: 50%; display: grid; place-items: center; flex: none; }
    .hole { width: 62%; height: 62%; border-radius: 50%; background: var(--surface); display: grid; place-content: center; text-align: center; line-height: 1.1; }
    .hole b { font-size: 1.25rem; color: var(--ink); } .hole small { color: var(--muted); font-size: .75rem; }
    .legend { list-style: none; margin: 0; padding: 0; flex: 1; min-width: 9rem; display: grid; gap: .35rem; font-size: .85rem; }
    .legend li { display: flex; justify-content: space-between; gap: .75rem; color: var(--ink-2); }
    .legend i { display: inline-block; width: .7rem; height: .7rem; border-radius: 50%; margin-right: .4rem; }`,
})
export class DonutChart {
  readonly title = input.required<string>();
  readonly slices = input.required<ChartSlice[]>();
  readonly centre = input('');
  readonly centreLabel = input('');
  readonly format = input<(v: number) => string>(v => String(v));

  readonly gradient = computed(() => {
    const total = this.slices().reduce((s, x) => s + Math.max(0, x.value), 0);
    if (!total) return 'conic-gradient(var(--chart-track) 0 100%)';
    let at = 0;
    return 'conic-gradient(' + this.slices().filter(s => s.value > 0).map(s => { const f = at; at += s.value / total * 100; return `${s.color} ${f}% ${at}%`; }).join(',') + ')';
  });
  readonly summary = computed(() => this.slices().map(s => `${s.label} ${this.format()(s.value)}`).join(', ') || 'no data');
}
