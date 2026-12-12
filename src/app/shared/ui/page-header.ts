import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

export interface Crumb { label: string; link?: string }

@Component({
  selector: 'hms-page-header',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ph">
      @if (icon()) {<span class="ph-icon" aria-hidden="true"><i [class]="'pi ' + icon()"></i></span>}
      <div class="ph-text">
        @if (crumbs().length) {
          <nav aria-label="Breadcrumb"><ol>@for (c of crumbs(); track $index; let last = $last) {<li [attr.aria-current]="last ? 'page' : null">@if (c.link && !last) {<a [routerLink]="c.link">{{ c.label }}</a>} @else {{{ c.label }}}</li>}</ol></nav>
        } @else if (eyebrow()) {
          <p class="ph-eyebrow">{{ eyebrow() }}</p>
        }
        <h1>{{ title() }}</h1>
        @if (subtitle()) {<p class="subtitle">{{ subtitle() }}</p>}
      </div>
      <div class="actions"><ng-content /></div>
    </div>`,
  styles: `
    :host { display: block; }
    .ph { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; margin-bottom: 20px; padding-bottom: 16px; border-bottom: 1px solid var(--border); }
    .ph-icon { flex: none; display: grid; place-items: center; width: 46px; height: 46px; border-radius: 12px; background: var(--accent-soft, var(--info-soft)); color: var(--primary); font-size: 1.2rem; }
    .ph-text { flex: 1 1 280px; min-width: 0; }
    .ph-eyebrow { margin: 0 0 2px; font-size: 12px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--muted); }
    h1 { margin: 0; font-size: clamp(1.35rem, 1.1rem + 1vw, 1.75rem); font-weight: 700; letter-spacing: -.01em; line-height: 1.2; color: var(--ink); }
    .subtitle { margin: 4px 0 0; max-width: 72ch; font-size: 14px; color: var(--muted); }
    ol { list-style: none; display: flex; flex-wrap: wrap; gap: .35rem; margin: 0 0 4px; padding: 0; font-size: 12px; color: var(--muted); }
    li + li::before { content: '/'; margin-right: .35rem; }
    .actions { display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-wrap: wrap; }
    .actions:empty { display: none; }
    @media (max-width: 575.98px) {
      .ph-icon { width: 40px; height: 40px; }
      .ph-text { flex-basis: calc(100% - 56px); }
      .actions { width: 100%; justify-content: stretch; }
      .actions > ::ng-deep * { flex: 1 1 100%; }
    }
    @media print { :host { display: none; } }`,
})
export class PageHeader {
  readonly title = input.required<string>();
  readonly subtitle = input('');
  readonly eyebrow = input('');
  readonly icon = input('');
  readonly crumbs = input<Crumb[]>([]);
}
