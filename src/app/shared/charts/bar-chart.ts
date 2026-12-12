import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ChartSeries, niceMax } from './chart-model';

@Component({
  selector: 'hms-bar-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="chart">
      <div class="legend" aria-hidden="true">@for (s of series(); track s.name) {<span><i [style.background]="s.color"></i>{{ s.name }}</span>}</div>
      <div class="plot" aria-hidden="true">
        <div class="axis">@for (t of ticks(); track $index) {<span>{{ format()(t) }}</span>}</div>
        <div class="cols" [style.--n]="labels().length">
          @for (l of labels(); track $index; let i = $index) {
            <div class="col" [title]="tip(i)">
              <div class="stack" [class.grouped]="!stacked()">
                @for (s of series(); track s.name) {<i [style.height.%]="height(s.values[i] ?? 0)" [style.background]="s.color"></i>}
              </div>
              <small [class.skip]="!showLabel(i)" [class.alt]="isAlternate(i)">{{ shortLabel(l) }}</small>
            </div>
          }
        </div>
      </div>
      <div class="sr-only"><table><caption>{{ title() }}</caption>
        <thead><tr><th>Period</th>@for (s of series(); track s.name) {<th>{{ s.name }}</th>}</tr></thead>
        <tbody>@for (l of labels(); track $index; let i = $index) {<tr><th>{{ l }}</th>@for (s of series(); track s.name) {<td>{{ format()(s.values[i] ?? 0) }}</td>}</tr>}</tbody>
      </table></div>
    </figure>`,
  styles: `
    :host { display: block; }
    .chart { margin: 0; position: relative; }
    .legend { display: flex; flex-wrap: wrap; gap: .25rem 1rem; font-size: .8rem; color: var(--muted); margin-bottom: .5rem; }
    .legend i { display: inline-block; width: .7rem; height: .7rem; border-radius: 2px; margin-right: .35rem; vertical-align: -1px; }
    .plot { display: flex; gap: .5rem; height: 210px; }
    .axis { display: flex; flex-direction: column-reverse; justify-content: space-between; font-size: .75rem; color: var(--muted); min-width: 2.8rem; text-align: right; padding-bottom: 1.4rem; }
    .cols { flex: 1; display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 2px; align-items: stretch; }
    .col { display: flex; flex-direction: column; min-width: 0; }
    .stack { flex: 1; display: flex; flex-direction: column-reverse; justify-content: flex-start; min-height: 0; border-bottom: 1px solid var(--border);
             background-image: linear-gradient(var(--chart-grid) 1px, transparent 1px); background-size: 100% 25%; }
    .stack:not(.grouped) i + i { margin-bottom: 1px; }
    .stack.grouped { flex-direction: row; align-items: flex-end; gap: 1px; }
    .stack.grouped i { flex: 1; min-width: 1px; }
    .stack i { display: block; border-radius: 2px 2px 0 0; }
    small { height: 1.4rem; line-height: 1.4rem; font-size: .75rem; color: var(--muted); text-align: center; overflow: visible; white-space: nowrap; }
    small.skip { visibility: hidden; }
    .cols { container-type: inline-size; }
    @container (max-width: 360px) { small.alt { visibility: hidden; } }
    .sr-only { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
    @media (max-width: 480px) { .plot { height: 180px; } }`,
})
export class BarChart {
  readonly title = input.required<string>();
  readonly labels = input.required<string[]>();
  readonly series = input.required<ChartSeries[]>();
  readonly stacked = input(false);
  readonly format = input<(v: number) => string>(v => String(v));

  private readonly max = computed(() => {
    let m = 0;
    for (let i = 0; i < this.labels().length; i++) {
      const vals = this.series().map(s => s.values[i] ?? 0);
      m = Math.max(m, this.stacked() ? vals.reduce((a, b) => a + b, 0) : Math.max(0, ...vals));
    }
    const top = niceMax(m);
    // Small whole-number counts get whole-number gridlines (no "3.75 patients").
    const whole = this.series().every(s => s.values.every(v => Number.isInteger(v)));
    return whole && top <= 10 ? (top <= 4 ? 4 : top <= 8 ? 8 : 12) : top;
  });
  readonly ticks = computed(() => [0, 1, 2, 3, 4].map(i => this.max() * i / 4));

  height(v: number): number { return v > 0 ? Math.max(1, v / this.max() * 100) : 0; }
  showLabel(i: number): boolean { const n = this.labels().length; return n <= 8 || i % Math.ceil(n / 8) === 0; }
  isAlternate(i: number): boolean { const n = this.labels().length, step = n <= 8 ? 1 : Math.ceil(n / 8); return n > 5 && i % step === 0 && (i / step) % 2 === 1; }
  shortLabel(l: string): string { return /^\d{4}-\d{2}-\d{2}$/.test(l) ? l.slice(8) + '/' + l.slice(5, 7) : l; }
  tip(i: number): string { return this.labels()[i] + ': ' + this.series().map(s => s.name + ' ' + this.format()(s.values[i] ?? 0)).join(', '); }
}
