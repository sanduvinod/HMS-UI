import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { DecimalPipe } from '@angular/common';

export interface Kpi {
  label: string;
  value: number | string | null | undefined;
  caption?: string;
  prefix?: string;
  digits?: string;
  /** Rupee amount: shown short (₹ 1.25 L, ₹ 2.4 Cr) with the exact figure on hover. */
  money?: boolean;
  icon?: string;
  tone?: string;
  parts?: { label: string; value: number; tone: string }[];
}

@Component({
  selector: 'hms-kpi-grid',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DecimalPipe],
  template: `
    <div class="summary-grid dash-cards" role="list" [attr.aria-label]="label()">
      @for (k of items(); track k.label; let i = $index) {
        <div class="summary-card" role="listitem" [class.gender-card]="!!k.parts">
          @if (k.icon) { <div class="summary-icon" [class]="tone(k, i)"><i class="pi" [class]="k.icon" aria-hidden="true"></i></div> }
          @if (k.parts) {
            <div class="gender-split">
              <span class="stat-label">{{ k.label }}</span>
              <div class="gender-row">
                @for (p of k.parts; track p.label) { <span class="g" [class]="p.tone"><i aria-hidden="true"></i>{{ p.label }} <b>{{ p.value | number }}</b></span> }
              </div>
            </div>
          } @else {
            <div>
              <span class="stat-label">{{ k.label }}</span>
              @if (k.money && isNumber(k.value)) {
                <strong [attr.title]="'₹ ' + (k.value | number: '1.2-2')">{{ short(k.value) }}@if (k.caption) {<small>{{ k.caption }}</small>}</strong>
              } @else if (isLarge(k)) {
                <strong [attr.title]="(k.prefix ?? '') + (k.value | number)">{{ k.prefix ?? '' }}{{ compact(+k.value!) }}@if (k.caption) {<small>{{ k.caption }}</small>}</strong>
              } @else {
                <strong>{{ k.prefix ?? '' }}{{ isNumber(k.value) ? (k.value | number: k.digits) : (k.value ?? '–') }}@if (k.caption) {<small>{{ k.caption }}</small>}</strong>
              }
            </div>
          }
        </div>
      }
    </div>`,
})
export class KpiGrid {
  readonly items = input.required<Kpi[]>();
  readonly label = input('Key figures');
  private readonly tones = ['teal', 'purple', 'blue', 'coral'] as const;
  protected tone(k: Kpi, i: number): string { return 'summary-icon ' + (k.tone ?? this.tones[i % 4]); }
  protected isNumber(v: unknown): v is number { return typeof v === 'number'; }
  /** Counts of one lakh and above are shortened (1.25 L, 2.4 Cr); the exact figure stays on hover. */
  protected isLarge(k: Kpi): boolean { return typeof k.value === 'number' && !k.digits && Math.abs(k.value) >= 1e5; }
  protected compact(v: number): string {
    const [size, unit] = Math.abs(v) >= 1e7 ? [1e7, 'Cr'] : [1e5, 'L'];
    return `${(v / (size as number)).toLocaleString('en-IN', { maximumFractionDigits: 2 })} ${unit}`;
  }
  protected short(v: number): string {
    const a = Math.abs(v), sign = v < 0 ? '-' : '';
    const fmt = (n: number, unit: string) => `${sign}₹ ${(Math.round(n * 100) / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })} ${unit}`;
    if (a >= 1e7) return fmt(a / 1e7, 'Cr');
    if (a >= 1e5) return fmt(a / 1e5, 'L');
    return `${sign}₹ ${Math.round(a).toLocaleString('en-IN')}`;
  }
}
