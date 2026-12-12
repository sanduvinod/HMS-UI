import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { Skeleton } from 'primeng/skeleton';
import { ApiSession } from '../../../core/services/api-session';
import { PATIENT_LABELS, PATIENT_SECTIONS, ageText, dateText } from '../patient-fields';
import { PatientActions } from '../store/patient.actions';
import {
  selectCurrentError,
  selectCurrentLoading,
  selectCurrentPatient,
  selectHistory,
  selectHistoryError,
  selectHistoryLoading,
} from '../store/patient.selectors';

@Component({
  selector: 'app-patient-view',
  standalone: true,
  imports: [Skeleton],
  templateUrl: './patient-view.html',
  styleUrl: './patient-view.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PatientView implements OnInit, OnDestroy {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ApiSession);

  readonly apiId = this.route.snapshot.paramMap.get('id') ?? '';

  readonly L = PATIENT_LABELS;
  readonly sections = PATIENT_SECTIONS;
  readonly ageText = ageText;
  readonly dateText = dateText;

  readonly patient = this.store.selectSignal(selectCurrentPatient);
  readonly loading = this.store.selectSignal(selectCurrentLoading);
  readonly error = this.store.selectSignal(selectCurrentError);
  readonly history = this.store.selectSignal(selectHistory);
  readonly historyLoading = this.store.selectSignal(selectHistoryLoading);
  readonly historyError = this.store.selectSignal(selectHistoryError);

  readonly skeletonRows = [1, 2, 3, 4, 5];

  readonly editCount = computed(() => (this.history()?.entries ?? []).filter(e => e.action !== 'Registered').length);

  get canEdit(): boolean {
    return this.api.can('patients.update');
  }

  ngOnInit(): void {
    this.store.dispatch(PatientActions.loadPatient({ apiId: this.apiId }));
    this.store.dispatch(PatientActions.loadHistory({ apiId: this.apiId }));
  }

  ngOnDestroy(): void {
    this.store.dispatch(PatientActions.clearCurrent());
  }

  initials(name: string): string {
    return name.split(' ').filter(Boolean).slice(0, 2).map(s => s[0]).join('').toUpperCase();
  }

  when(utc: string): string {
    const d = new Date(utc.endsWith('Z') ? utc : utc + 'Z');
    return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  back(): void {
    void this.router.navigate(['/patients']);
  }

  get canBill(): boolean { return this.api.can('billing.create'); }
  bill(): void { void this.router.navigate(['/op-billing/new'], { queryParams: { patient: this.apiId } }); }

  edit(): void {
    void this.router.navigate(['/patients', this.apiId, 'edit']);
  }
}
