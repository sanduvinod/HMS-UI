import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { Skeleton } from 'primeng/skeleton';
import { HospitalConfig } from '../../../core/services/hospital-config';
import { HospitalLogo } from '../../../core/services/hospital-logo';
import { Patient } from '../../patients/models/patient.model';
import { PatientsApiService } from '../../patients/services/patients-api.service';
import { IpBillActions } from '../store/ip-bill.actions';
import { selectCurrentIpBill, selectCurrentIpError } from '../store/ip-bill.selectors';

@Component({
  selector: 'app-ip-invoice-print',
  standalone: true,
  imports: [DecimalPipe, Skeleton],
  templateUrl: './ip-invoice-print.html',
  styleUrl: './ip-invoice-print.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IpInvoicePrint implements OnInit, OnDestroy {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly patients = inject(PatientsApiService);
  private readonly config = inject(HospitalConfig);
  readonly logo = inject(HospitalLogo);

  readonly apiId = this.route.snapshot.paramMap.get('id') ?? '';
  readonly bill = this.store.selectSignal(selectCurrentIpBill);
  readonly error = this.store.selectSignal(selectCurrentIpError);
  readonly patient = signal<Patient | null>(null);
  private loadedPatient = '';
  private timer: ReturnType<typeof setInterval> | undefined;

  readonly hospital = computed(() => this.config.hospital);
  readonly units = computed(() => this.bill()?.charges.reduce((n, c) => n + c.quantity, 0) ?? 0);
  readonly patientAddress = computed(() => {
    const p = this.patient();
    return p ? [p.address, p.city, p.postalCode].filter(x => !!x && String(x).trim()).join(', ') : '';
  });

  ngOnInit(): void {
    this.store.dispatch(IpBillActions.loadBill({ apiId: this.apiId, calculate: true }));
    this.timer = setInterval(() => {
      const b = this.bill();
      if (b && b.patientApiId !== this.loadedPatient) {
        this.loadedPatient = b.patientApiId;
        this.patients.getPatientById(b.patientApiId).subscribe({ next: p => this.patient.set(p), error: () => this.patient.set(null) });
      }
      if (b && this.timer) clearInterval(this.timer);
    }, 150);
  }

  ngOnDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.store.dispatch(IpBillActions.clearCurrent());
  }

  when(utc: string | null): string {
    if (!utc) return '—';
    const d = new Date(utc.endsWith('Z') ? utc : utc + 'Z');
    return isNaN(d.getTime()) ? '—' : d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  day(iso: string): string {
    const d = new Date(iso.length <= 10 ? iso + 'T00:00:00' : iso);
    return isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  print(): void { window.print(); }
  back(): void { void this.router.navigate(['/ip-billing']); }
}
