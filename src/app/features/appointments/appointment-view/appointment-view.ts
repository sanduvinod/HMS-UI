import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { Skeleton } from 'primeng/skeleton';
import { ApiSession } from '../../../core/services/api-session';
import { dateText } from '../../patients/patient-fields';
import { AppointmentActions } from '../store/appointment.actions';
import {
  selectCurrentAppointment,
  selectCurrentAppointmentError,
  selectCurrentAppointmentLoading,
} from '../store/appointment.selectors';

export const APPOINTMENT_LABELS = {
  token: 'Token Number',
  patient: 'Patient Name',
  phone: 'Mobile Number',
  age: 'Age',
  sex: 'Gender',
  doctor: 'Doctor',
  date: 'Appointment Date',
  time: 'Appointment Time',
  status: 'Status',
  fee: 'Consultation Fee',
  paymentMode: 'Payment Mode',
  paymentReceived: 'Payment Received',
  bookedOn: 'Booked On',
} as const;

interface ViewRow { label: string; value: string; mono?: boolean }
interface ViewSection { title: string; icon: string; tone: string; rows: ViewRow[] }

@Component({
  selector: 'app-appointment-view',
  standalone: true,
  imports: [Skeleton],
  templateUrl: './appointment-view.html',
  styleUrls: ['../../patients/patient-view/patient-view.css', './appointment-view.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppointmentView implements OnInit, OnDestroy {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ApiSession);

  readonly apiId = this.route.snapshot.paramMap.get('id') ?? '';
  readonly L = APPOINTMENT_LABELS;
  readonly dateText = dateText;

  readonly appointment = this.store.selectSignal(selectCurrentAppointment);
  readonly loading = this.store.selectSignal(selectCurrentAppointmentLoading);
  readonly error = this.store.selectSignal(selectCurrentAppointmentError);

  readonly sections = computed((): ViewSection[] => {
    const a = this.appointment();
    if (!a) return [];
    const dash = (v?: string | null) => (v && v.trim() ? v.trim() : '—');
    return [
      {
        title: 'Appointment Details', icon: 'pi-calendar', tone: 'blue',
        rows: [
          { label: this.L.token, value: dash(a.token), mono: true },
          { label: this.L.status, value: a.status },
          { label: this.L.doctor, value: dash(a.doctorName) },
          { label: this.L.date, value: dateText(a.date) },
          { label: this.L.time, value: dash(a.time) },
        ],
      },
      {
        title: 'Patient Details', icon: 'pi-user', tone: 'teal',
        rows: [
          { label: this.L.patient, value: dash(a.patientName) },
          { label: this.L.phone, value: a.patientPhone ? '+91 ' + a.patientPhone : '—', mono: true },
          { label: this.L.age, value: a.patientAge === null ? '—' : a.patientAge + ' yrs' },
          { label: this.L.sex, value: dash(a.patientSex) },
        ],
      },
      {
        title: 'Payment', icon: 'pi-wallet', tone: 'rose',
        rows: [
          { label: this.L.fee, value: '₹ ' + a.fee.toLocaleString('en-IN') },
          { label: this.L.paymentMode, value: dash(a.paymentMode) },
          ...(a.paymentReference ? [{ label: 'Transaction Number', value: a.paymentReference }] : []),
          { label: this.L.paymentReceived, value: a.paymentReceived ? 'Yes' : 'No' },
          { label: this.L.bookedOn, value: this.when(a.createdAtUtc) },
        ],
      },
    ];
  });

  get canReschedule(): boolean {
    return this.api.can('appointments.update_status') && this.appointment()?.status === 'Booked';
  }

  ngOnInit(): void {
    this.store.dispatch(AppointmentActions.loadAppointment({ apiId: this.apiId }));
  }

  ngOnDestroy(): void {
    this.store.dispatch(AppointmentActions.clearCurrent());
  }

  initials(name: string): string {
    return name.split(' ').filter(Boolean).slice(0, 2).map(s => s[0]).join('').toUpperCase();
  }

  when(utc: string): string {
    const d = new Date(utc.endsWith('Z') ? utc : utc + 'Z');
    return isNaN(d.getTime()) ? '—' : d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  back(): void {
    void this.router.navigate(['/appointments']);
  }

  reschedule(): void {
    void this.router.navigate(['/appointments', this.apiId, 'reschedule']);
  }
}
