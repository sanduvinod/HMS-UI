import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { Skeleton } from 'primeng/skeleton';
import { HospitalConfig } from '../../../core/services/hospital-config';
import { HospitalLogo } from '../../../core/services/hospital-logo';
import { Patient } from '../../patients/models/patient.model';
import { PatientsApiService } from '../../patients/services/patients-api.service';
import { OpInvoiceActions } from '../store/op-invoice.actions';
import { selectCurrentOpError, selectCurrentOpInvoice } from '../store/op-invoice.selectors';

@Component({
  selector: 'app-op-invoice-print',
  standalone: true,
  imports: [DecimalPipe, Skeleton],
  templateUrl: './op-invoice-print.html',
  styleUrl: './op-invoice-print.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OpInvoicePrint implements OnInit, OnDestroy {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly patients = inject(PatientsApiService);
  private readonly config = inject(HospitalConfig);
  readonly logo = inject(HospitalLogo);

  readonly apiId = this.route.snapshot.paramMap.get('id') ?? '';
  readonly invoice = this.store.selectSignal(selectCurrentOpInvoice);
  readonly error = this.store.selectSignal(selectCurrentOpError);
  readonly patient = signal<Patient | null>(null);
  private loadedPatient = '';

  readonly hospital = computed(() => this.config.hospital);
  readonly services = computed(() => this.invoice()?.lines.reduce((n, l) => n + l.quantity, 0) ?? 0);
  readonly patientAddress = computed(() => {
    const p = this.patient();
    return p ? [p.address, p.city, p.postalCode].filter(x => !!x && String(x).trim()).join(', ') : '';
  });

  ngOnInit(): void {
    this.store.dispatch(OpInvoiceActions.loadInvoice({ apiId: this.apiId }));
    const wait = setInterval(() => {
      const inv = this.invoice();
      if (inv && inv.patientApiId !== this.loadedPatient) {
        this.loadedPatient = inv.patientApiId;
        this.patients.getPatientById(inv.patientApiId).subscribe({ next: p => this.patient.set(p), error: () => this.patient.set(null) });
      }
      if (inv) clearInterval(wait);
    }, 150);
    this.timer = wait;
  }

  private timer: ReturnType<typeof setInterval> | undefined;

  ngOnDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.store.dispatch(OpInvoiceActions.clearCurrent());
  }

  when(utc: string): string {
    const d = new Date(utc.endsWith('Z') ? utc : utc + 'Z');
    return isNaN(d.getTime()) ? '—' : d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  day(iso: string): string {
    const d = new Date(iso + 'T00:00:00');
    return isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  print(): void { window.print(); }
  back(): void {
    const fromView = this.route.snapshot.queryParamMap.get('from') === 'view';
    void this.router.navigate(fromView ? ['/op-billing', this.apiId, 'view'] : ['/op-billing']);
  }
}
