import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, of, switchMap } from 'rxjs';
import { IpBillsHttpService } from '../../ip-billing/services/ip-bills-http.service';
import { ActivatedRoute, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { Skeleton } from 'primeng/skeleton';
import { Column, DataTable, HmsCell, PageRequest } from '../../../shared/ui/data-table';
import { ApiSession } from '../../../core/services/api-session';
import { StoredFile } from '../../../shared/stored-file';
import { dateText } from '../../patients/patient-fields';
import { DoctorActions } from '../store/doctor.actions';
import {
  selectCurrentDoctor, selectCurrentDoctorError, selectDoctorHistory, selectDoctorHistoryError, selectDoctorHistoryLoading,
} from '../store/doctor.selectors';

export const DOCTOR_LABELS = {
  code: 'Doctor ID',
  name: 'Doctor Name',
  specialty: 'Specialty',
  qualification: 'Qualification',
  regNo: 'Registration Number',
  status: 'Status',
  added: 'Added On',
  opFee: 'OP Consultation Fee',
  ipFee: 'IP Consultation Fee',
  opShare: 'OP Share (%)',
  ipShare: 'IP Share (%)',
  aadhaar: 'Aadhaar Number',
  pan: 'PAN Number',
  bankName: 'Bank Name',
  bankAccount: 'Bank Account Number',
  ifsc: 'IFSC Code',
  licences: 'Medical Licences & Certificates',
} as const;

interface ViewRow { label: string; value: string; mono?: boolean }
interface ViewSection { title: string; icon: string; tone: string; rows: ViewRow[] }

@Component({
  selector: 'app-doctor-view',
  standalone: true,
  imports: [Skeleton, StoredFile, DataTable, HmsCell],
  templateUrl: './doctor-view.html',
  styleUrls: ['../../patients/patient-view/patient-view.css', './doctor-view.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DoctorView implements OnInit, OnDestroy {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ApiSession);
  private readonly ipBills = inject(IpBillsHttpService);

  readonly apiId = this.route.snapshot.paramMap.get('id') ?? '';
  readonly L = DOCTOR_LABELS;
  readonly dateText = dateText;

  readonly doctor = this.store.selectSignal(selectCurrentDoctor);
  readonly error = this.store.selectSignal(selectCurrentDoctorError);
  readonly history = this.store.selectSignal(selectDoctorHistory);
  readonly historyLoading = this.store.selectSignal(selectDoctorHistoryLoading);
  readonly historyError = this.store.selectSignal(selectDoctorHistoryError);
  readonly skeletonRows = [1, 2, 3];

  readonly chargePageNo = signal(1);
  readonly chargePage = toSignal(toObservable(this.chargePageNo).pipe(
    switchMap(p => this.ipBills.getDoctorCharges(this.apiId, p, 10).pipe(catchError(() => of(null)))),
  ), { initialValue: null });
  readonly chargeColumns: Column[] = [
    { field: 'date', header: 'Date' }, { field: 'admission', header: 'Admission' }, { field: 'patient', header: 'Patient' }, { field: 'service', header: 'Service' },
    { field: 'quantity', header: 'Qty', align: 'end' }, { field: 'amount', header: 'Amount', align: 'end' },
  ];
  onChargePage(e: PageRequest): void { this.chargePageNo.set(Math.floor(e.first / e.rows) + 1); }

  readonly editCount = computed(() => (this.history()?.entries ?? []).filter(e => e.action !== 'Added').length);

  get canManage(): boolean { return this.api.can('doctors.manage'); }

  readonly sections = computed((): ViewSection[] => {
    const d = this.doctor();
    if (!d) return [];
    const dash = (v?: string | null) => (v && v.trim() ? v.trim() : '—');
    const money = (v: number | null) => (v === null ? '—' : '₹ ' + v.toLocaleString('en-IN'));
    const pct = (v: number | null | undefined) => (v === null || v === undefined ? '—' : v + ' %');
    const mask = (v: string) => (v.length > 4 ? 'XXXX ' + v.slice(-4) : v) || '—';
    const out: ViewSection[] = [
      {
        title: 'Doctor Details', icon: 'pi-user', tone: 'blue',
        rows: [
          { label: this.L.code, value: dash(d.code), mono: true },
          { label: this.L.name, value: dash(d.name) },
          { label: this.L.specialty, value: dash(d.specialty) },
          { label: this.L.qualification, value: dash(d.qualification) },
          { label: this.L.regNo, value: dash(d.regNo), mono: true },
          { label: this.L.status, value: d.active ? 'Active' : 'Inactive' },
          { label: this.L.added, value: this.when(d.createdAtUtc) },
        ],
      },
      {
        title: 'Fees & Shares', icon: 'pi-wallet', tone: 'rose',
        rows: [
          { label: this.L.opFee, value: '₹ ' + d.opFee.toLocaleString('en-IN') },
          { label: this.L.ipFee, value: '₹ ' + d.ipFee.toLocaleString('en-IN') },
          { label: this.L.opShare, value: d.opShare + ' %' },
          { label: this.L.ipShare, value: d.ipShare + ' %' },
          { label: 'OP Consultation Amount (Doctor)', value: money(d.shares.opConsultationDoctorAmount) },
          { label: 'OP Hospital Share', value: pct(d.opFee ? 100 - d.opShare : null) },
          { label: 'OP Hospital Amount', value: money(d.shares.opConsultationHospitalAmount) },
          { label: 'IP Consultation Amount (Doctor)', value: money(d.shares.ipConsultationDoctorAmount) },
          { label: 'IP Hospital Share', value: pct(d.ipFee ? 100 - d.ipShare : null) },
          { label: 'IP Hospital Amount', value: money(d.shares.ipConsultationHospitalAmount) },
          { label: 'OP Services Share', value: pct(d.shares.opServicesSharePercentage) },
          { label: 'IP Services Share', value: pct(d.shares.ipServicesSharePercentage) },
          { label: 'OP Radiology Share', value: pct(d.shares.opRadiologySharePercentage) },
          { label: 'IP Radiology Share', value: pct(d.shares.ipRadiologySharePercentage) },
          { label: 'OP Laboratory Share', value: pct(d.shares.opLaboratorySharePercentage) },
          { label: 'IP Laboratory Share', value: pct(d.shares.ipLaboratorySharePercentage) },
          { label: 'OP Pharmacy Share', value: pct(d.shares.opPharmacySharePercentage) },
          { label: 'IP Pharmacy Share', value: pct(d.shares.ipPharmacySharePercentage) },
        ],
      },
    ];
    if (this.canManage) {
      out.push({
        title: 'Identity & Bank Details', icon: 'pi-id-card', tone: 'teal',
        rows: [
          { label: this.L.aadhaar, value: d.aadhaar ? 'XXXX XXXX ' + d.aadhaar.slice(-4) : '—', mono: true },
          { label: this.L.pan, value: dash(d.pan), mono: true },
          { label: this.L.bankName, value: dash(d.bankName) },
          { label: this.L.bankAccount, value: mask(d.bankAccount), mono: true },
          { label: this.L.ifsc, value: dash(d.bankIfsc), mono: true },
        ],
      });
    }
    return out;
  });

  get canEdit(): boolean { return this.api.can('doctors.manage'); }

  ngOnInit(): void {
    this.store.dispatch(DoctorActions.loadDoctor({ apiId: this.apiId }));
    this.store.dispatch(DoctorActions.loadHistory({ apiId: this.apiId }));
  }

  ngOnDestroy(): void {
    this.store.dispatch(DoctorActions.clearCurrent());
  }

  initials(name: string): string {
    return name.split(' ').filter(Boolean).slice(0, 2).map(s => s[0]).join('').toUpperCase();
  }

  when(utc: string): string {
    const d = new Date(utc.endsWith('Z') ? utc : utc + 'Z');
    return isNaN(d.getTime()) ? '—' : d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  openBill(admissionId: string): void { void this.router.navigate(['/ip-billing', admissionId, 'view']); }
  back(): void { void this.router.navigate(['/doctors']); }
  edit(): void { void this.router.navigate(['/doctors', this.apiId, 'edit']); }
}
