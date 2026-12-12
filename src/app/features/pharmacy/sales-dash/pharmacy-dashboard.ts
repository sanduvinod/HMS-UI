import { ChangeDetectionStrategy, Component, Input, inject } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Store } from '@ngrx/store';
import { SelectButton } from 'primeng/selectbutton';
import { DatePicker } from 'primeng/datepicker';
import { FloatLabel } from 'primeng/floatlabel';
import { periodRange } from '../../patients/patient-list/patient-list';
import { PdActions } from './store/pd.actions';
import { PdPeriod } from './store/pd.model';
import { selectPd } from './store/pd.selectors';

@Component({
  selector: 'app-pharmacy-dashboard',
  imports: [DecimalPipe, FormsModule, SelectButton, DatePicker, FloatLabel],
  templateUrl: './pharmacy-dashboard.html',
  styleUrl: './pharmacy-dashboard.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PharmacyDashboard {
  @Input() stock: { total: number; low: number; expiring: number; expired: number } | null = null;
  private readonly store = inject(Store);
  readonly state = this.store.selectSignal(selectPd);
  readonly todayDate = new Date();
  customFrom: string | null = null;
  customTo: string | null = null;

  readonly periodOptions: { label: string; value: PdPeriod }[] = [
    { label: 'All', value: 'all' }, { label: 'Today', value: 'today' }, { label: 'This Week', value: 'week' },
    { label: 'This Month', value: 'month' }, { label: 'This Year', value: 'year' }, { label: 'Custom', value: 'custom' },
  ];

  constructor() { this.store.dispatch(PdActions.load({})); }

  onPeriod(period: PdPeriod) {
    if (period === 'custom') {
      this.store.dispatch(PdActions.load({ period, from: this.customFrom ?? '', to: this.customTo ?? '' }));
      return;
    }
    this.customFrom = this.customTo = null;
    const r = periodRange(period);
    this.store.dispatch(PdActions.load({ period, from: r.from, to: r.to }));
  }

  onCustom() { this.store.dispatch(PdActions.load({ period: 'custom', from: this.customFrom ?? '', to: this.customTo ?? '' })); }

  refresh() { this.store.dispatch(PdActions.refresh()); }

  type(name: string) { return this.state().data?.byType.find(t => t.saleType === name) ?? { count: 0, revenue: 0 }; }
  money(v: number) { return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v); }

  get periodText(): string {
    const s = this.state();
    switch (s.period) {
      case 'all': return 'All time';
      case 'today': return 'Today';
      case 'week': return 'This week';
      case 'month': return 'This month';
      case 'year': return 'This year';
      default: return s.from || s.to ? `${s.from || '…'} to ${s.to || '…'}` : 'Pick the dates';
    }
  }
}
