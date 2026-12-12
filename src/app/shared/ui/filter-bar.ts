import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { InputText } from 'primeng/inputtext';
import { IconField } from 'primeng/iconfield';
import { InputIcon } from 'primeng/inputicon';

@Component({
  selector: 'hms-filter-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, InputText, IconField, InputIcon],
  template: `
    <div class="row g-2 align-items-center mb-3 filter-toolbar filter-toolbar--flat" role="search">
      <div class="col-12 col-lg-4">
        <div class="search-input-box position-relative">
          <p-iconfield class="w-100">
            <p-inputicon class="pi pi-search" aria-hidden="true" />
            <input pInputText type="text" class="w-100 h-44 pe-5" [placeholder]="placeholder()" [ngModel]="search()"
                   (ngModelChange)="searchChange.emit($event)" [attr.aria-label]="searchLabel()" />
          </p-iconfield>
          @if (search()) {
            <button type="button" class="clear-search-btn position-absolute border-0 bg-transparent text-muted" aria-label="Clear search" (click)="searchChange.emit('')">
              <i class="pi pi-times" aria-hidden="true"></i>
            </button>
          }
        </div>
      </div>
      <ng-content />
      <div class="col-12 col-sm d-flex flex-wrap justify-content-sm-end align-items-center gap-2">
        @if (actions().includes('reset')) {
          <button type="button" class="btn btn-reset h-44-btn px-3 d-inline-flex align-items-center gap-2" (click)="reset.emit()" [disabled]="!hasFilters()" title="Reset search and filters">
            <i class="pi pi-filter-slash" aria-hidden="true"></i><span>Reset</span>
          </button>
        }
        @if (actions().includes('refresh')) {
          <button type="button" class="btn btn-refresh h-44-btn px-3 d-inline-flex align-items-center gap-2" (click)="refresh.emit()" [disabled]="busy()" title="Refresh">
            <i class="pi pi-refresh" [class.pi-spin]="busy()" aria-hidden="true"></i><span>Refresh</span>
          </button>
        }
        @if (actions().includes('export')) {
          <button type="button" class="btn btn-outline-primary h-44-btn px-3 d-inline-flex align-items-center gap-2" (click)="exportCsv.emit()" title="Export the rows on screen as CSV">
            <i class="pi pi-download" aria-hidden="true"></i><span>Export CSV</span>
          </button>
        }
      </div>
    </div>`,
})
export class FilterBar {
  readonly search = input('');
  readonly placeholder = input('Search…');
  readonly searchLabel = input('Search');
  readonly hasFilters = input(false);
  readonly busy = input(false);
  readonly searchChange = output<string>();
  readonly reset = output<void>();
  readonly refresh = output<void>();
  readonly exportCsv = output<void>();
  readonly actions = input<('reset' | 'refresh' | 'export')[]>(['reset', 'refresh']);
}
