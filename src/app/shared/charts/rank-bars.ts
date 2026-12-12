import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ChartRow } from './chart-model';

@Component({
  selector: 'hms-rank-bars',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul [attr.aria-label]="title()">
      @for (r of rows(); track r.label) {
        <li><span class="name" [title]="r.hint ?? r.label">{{ r.label }}</span><span class="track" aria-hidden="true"><i [style.width.%]="width(r.value)" [style.background]="color()"></i></span><b>{{ format()(r.value) }}</b></li>
      }
    </ul>`,
  styles: `
    ul { list-style: none; margin: 0; padding: 0; display: grid; gap: .5rem; }
    li { display: grid; grid-template-columns: minmax(5rem, 9rem) 1fr auto; gap: .6rem; align-items: center; font-size: .85rem; }
    .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--ink-2); }
    .track { height: .6rem; background: var(--chart-track); border-radius: 99px; overflow: hidden; }
    .track i { display: block; height: 100%; border-radius: 99px; }
    b { color: var(--ink); min-width: 2rem; text-align: right; }
    @media (max-width: 480px) { li { grid-template-columns: 1fr auto; } .track { grid-column: 1 / -1; order: 3; } }`,
})
export class RankBars {
  readonly title = input.required<string>();
  readonly rows = input.required<ChartRow[]>();
  readonly color = input('var(--chart-2)');
  readonly format = input<(v: number) => string>(v => String(v));
  private readonly max = computed(() => Math.max(1, ...this.rows().map(r => r.value)));
  width(v: number) { return Math.max(v > 0 ? 2 : 0, v / this.max() * 100); }
}
