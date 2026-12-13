import { ChangeDetectionStrategy, Component, Directive, TemplateRef, computed, contentChildren, inject, input, model, output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { Skeleton } from 'primeng/skeleton';
import { StateBlock } from './state-block';

export interface Column { field: string; header: string; sortable?: boolean; mono?: boolean; align?: 'start' | 'end'; cls?: string }
export interface PageRequest { first: number; rows: number; sortField: string | null; sortOrder: 1 | -1 }

@Directive({ selector: 'ng-template[hmsCell]' })
export class HmsCell {
  readonly name = input.required<string>({ alias: 'hmsCell' });
  readonly tpl = inject(TemplateRef);
}

@Component({
  selector: 'hms-data-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TableModule, Skeleton, NgTemplateOutlet, StateBlock],
  template: `
    @if (error()) {
      <hms-state-block kind="error" [message]="error()!" (retry)="retry.emit()" />
    } @else {
    <p-table [value]="rows()" [lazy]="lazy()" [lazyLoadOnInit]="false" (onLazyLoad)="onLazy($event)"
             [paginator]="paginator()" [rows]="pageSize()" [first]="first()" [totalRecords]="total() ?? rows().length"
             [rowsPerPageOptions]="pageSizeOptions()" [showCurrentPageReport]="paginator()"
             [currentPageReportTemplate]="'Showing {first} to {last} of {totalRecords} ' + noun()" [attr.aria-label]="label()" [rowTrackBy]="trackBy">
      <ng-template #header>
        <tr>
          @if (selectable()) {
            <th scope="col" class="col-select"><input type="checkbox" class="form-check-input" aria-label="Select all rows on this page" [checked]="allSelected()" [indeterminate]="someSelected() && !allSelected()" (change)="toggleAll($any($event.target).checked)" /></th>
          }
          @if (numbered()) { <th class="col-index" scope="col">#</th> }
          @for (c of columns(); track c.field) {
            @if (c.sortable) { <th scope="col" [pSortableColumn]="c.field" [class]="c.cls ?? ''">{{ c.header }} <p-sort-icon [field]="c.field" /></th> }
            @else { <th scope="col" [class]="c.cls ?? ''" [class.text-end]="c.align === 'end'">{{ c.header }}</th> }
          }
          @if (cell('actions')) { <th scope="col" class="col-actions">Actions</th> }
        </tr>
      </ng-template>
      <ng-template #body let-row let-i="rowIndex">
        <tr [class.row-selected]="selectable() && isSelected(row)">
          @if (selectable()) {
            <td class="col-select"><input type="checkbox" class="form-check-input" aria-label="Select this row" [checked]="isSelected(row)" (change)="toggle(row, $any($event.target).checked)" /></td>
          }
          @if (numbered()) { <td class="col-index">{{ first() + i + 1 }}</td> }
          @for (c of columns(); track c.field) {
            <td [class]="c.cls ?? ''" [class.font-monospace]="c.mono" [class.text-end]="c.align === 'end'">
              @if (cell(c.field); as t) { <ng-container [ngTemplateOutlet]="t" [ngTemplateOutletContext]="{ $implicit: row, index: i }" /> }
              @else { {{ valueOf(row, c.field) }} }
            </td>
          }
          @if (cell('actions'); as t) { <td class="col-actions cell-actions"><ng-container [ngTemplateOutlet]="t" [ngTemplateOutletContext]="{ $implicit: row, index: i }" /></td> }
        </tr>
      </ng-template>
      <ng-template #emptymessage>
        <tr><td [attr.colspan]="span()">
          @if (loading()) { @for (r of skeleton; track r) { <p-skeleton width="100%" height="2.4rem" styleClass="mb-2" /> } }
          @else { <hms-state-block kind="empty" [message]="emptyMessage()" /> }
        </td></tr>
      </ng-template>
    </p-table>
    }`,
})
export class DataTable<T extends object = Record<string, unknown>> {
  readonly columns = input.required<Column[]>();
  readonly rows = input<T[]>([]);
  readonly label = input('Data table');
  readonly noun = input('records');
  readonly loading = input(false);
  readonly error = input<string | null>(null);
  readonly emptyMessage = input('No records found.');
  readonly numbered = input(false);
  readonly lazy = input(false);
  readonly paginator = input(true);
  readonly total = input<number | null>(null);
  readonly first = input(0);
  readonly pageSize = input(25);
  readonly pageSizeOptions = input([10, 25, 50, 100]);
  readonly trackKey = input<string | null>(null);
  /** Row checkboxes. `rowKey` names the field that identifies a row; `selected` holds the keys of the ticked rows and survives paging. */
  readonly selectable = input(false);
  readonly rowKey = input('id');
  readonly selected = model<string[]>([]);
  readonly page = output<PageRequest>();
  readonly retry = output<void>();

  protected readonly skeleton = [1, 2, 3, 4, 5];
  private readonly cells = contentChildren(HmsCell);
  protected readonly trackBy = (i: number, row: T) => (this.trackKey() ? (row as Record<string, unknown>)[this.trackKey()!] : i);

  private keyOf(row: T): string { return String((row as Record<string, unknown>)[this.rowKey()] ?? ''); }
  protected isSelected(row: T): boolean { return this.selected().includes(this.keyOf(row)); }
  protected readonly allSelected = computed(() => this.rows().length > 0 && this.rows().every(r => this.selected().includes(this.keyOf(r))));
  protected readonly someSelected = computed(() => this.rows().some(r => this.selected().includes(this.keyOf(r))));
  protected toggle(row: T, on: boolean): void {
    const k = this.keyOf(row);
    this.selected.update(s => (on ? (s.includes(k) ? s : [...s, k]) : s.filter(x => x !== k)));
  }
  protected toggleAll(on: boolean): void {
    const keys = this.rows().map(r => this.keyOf(r));
    this.selected.update(s => (on ? [...new Set([...s, ...keys])] : s.filter(x => !keys.includes(x))));
  }
  protected cell(name: string): TemplateRef<unknown> | undefined { return this.cells().find(c => c.name() === name)?.tpl; }
  protected span(): number { return this.columns().length + (this.selectable() ? 1 : 0) + (this.numbered() ? 1 : 0) + (this.cell('actions') ? 1 : 0); }
  protected valueOf(row: T, field: string): unknown { const v = (row as Record<string, unknown>)[field]; return v === null || v === undefined || v === '' ? '—' : v; }
  protected onLazy(e: TableLazyLoadEvent): void {
    this.page.emit({ first: e.first ?? 0, rows: e.rows ?? this.pageSize(), sortField: typeof e.sortField === 'string' ? e.sortField : null, sortOrder: e.sortOrder === -1 ? -1 : 1 });
  }
}
