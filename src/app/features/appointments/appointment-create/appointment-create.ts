import { ChangeDetectionStrategy, Component, DestroyRef, HostListener, OnDestroy, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { Subject, catchError, debounceTime, distinctUntilChanged, of, switchMap } from 'rxjs';
import { FloatLabel } from 'primeng/floatlabel';
import { Textarea } from 'primeng/textarea';
import { Select } from 'primeng/select';
import { DatePicker } from 'primeng/datepicker';
import { ProgressSpinner } from 'primeng/progressspinner';
import { Skeleton } from 'primeng/skeleton';
import { HospitalConfig, localDay, validDate } from '../../../core/services/hospital-config';
import { confirmAsk } from '../../../shared/confirm';
import { LeaveCheck } from '../../../core/guards/unsaved-changes-guard';
import { PatientsApiService } from '../../patients/services/patients-api.service';
import { dateText } from '../../patients/patient-fields';
import { AppointmentRow } from '../models/appointment.model';
import { AppointmentsApiService } from '../services/appointments-api.service';
import { APPOINTMENT_LABELS } from '../appointment-view/appointment-view';
import { AppointmentActions } from '../store/appointment.actions';
import {
  selectAppointmentSaveSuccess,
  selectAppointmentSaving,
  selectCurrentAppointment,
  selectCurrentAppointmentError,
} from '../store/appointment.selectors';

@Component({
  selector: 'app-appointment-create',
  imports: [ReactiveFormsModule, FormsModule, FloatLabel, Textarea, Select, DatePicker, ProgressSpinner, Skeleton],
  templateUrl: './appointment-create.html',
  styleUrls: ['./appointment-create.css', '../../patients/patient-view/patient-view.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppointmentCreate implements LeaveCheck, OnInit, OnDestroy {
  readonly config = inject(HospitalConfig);
  private readonly fb = inject(FormBuilder);
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly patientsApi = inject(PatientsApiService);
  private readonly appointmentsApi = inject(AppointmentsApiService);

  readonly L = APPOINTMENT_LABELS;
  readonly dateText = dateText;
  readonly today = localDay();
  readonly todayDate = new Date();
  readonly editingId = this.route.snapshot.paramMap.get('id') ?? '';

  readonly saving = this.store.selectSignal(selectAppointmentSaving);
  readonly saveSuccess = this.store.selectSignal(selectAppointmentSaveSuccess);
  readonly current = this.store.selectSignal(selectCurrentAppointment);
  readonly loadError = this.store.selectSignal(selectCurrentAppointmentError);

  readonly appointmentForm = this.fb.nonNullable.group({
    patientId: ['', Validators.required],
    doctorId: ['', Validators.required],
    date: [this.today, Validators.required],
    time: [new Date().toTimeString().slice(0, 5), Validators.required],
    paymentMode: [''],
    paymentReference: [''],
    reason: [''],
  });

  submitted = false;
  private saved = false;
  private loadedEdit = false;

  readonly patientOptions = signal<{ label: string; value: string }[]>([]);
  readonly patientsLoading = signal(false);
  private readonly patientSearch$ = new Subject<string>();

  private readonly takenSlots = signal<{ start: number }[]>([]);

  readonly modeValue = signal('');
  readonly hasReference = computed(() => ['Card', 'UPI', 'Bank transfer'].includes(this.modeValue()));
  readonly paymentModeOptions = ['Cash', 'UPI', 'Card', 'Bank transfer', 'Pay later'].map(v => ({ label: v, value: v }));

  readonly doctors = computed(() => this.config.doctors.filter(d => d.active && d.apiId));
  readonly doctorOptions = computed(() => this.doctors().map(d => ({ label: `${d.name} · ${d.specialty}`, value: d.apiId as string })));

  readonly doctorId = signal('');
  readonly date = signal(this.today);
  readonly doctor = computed(() => this.doctors().find(d => d.apiId === this.doctorId()));
  readonly timeValue = signal(new Date().toTimeString().slice(0, 5));
  readonly timeAsDate = computed(() => {
    const [h, m] = this.timeValue().split(':').map(Number);
    return Number.isFinite(h) && Number.isFinite(m) ? new Date(2000, 0, 1, h, m) : null;
  });
  onTimePicked(d: Date | null): void {
    const v = d ? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : '';
    this.timeValue.set(v);
    this.appointmentForm.controls.time.setValue(v);
    this.appointmentForm.controls.time.markAsDirty();
  }
  get timeTaken(): boolean {
    const v = this.appointmentForm.controls.time.value;
    return !!v && this.takenSlots().some(x => x.start === this.minute(v));
  }

  constructor() {
    effect(() => {
      if (this.saveSuccess()) {
        this.saved = true;
        this.store.dispatch(AppointmentActions.resetSaveStatus());
        void this.router.navigate(['/appointments']);
      }
    });

    effect(() => {
      const a = this.current();
      if (this.editingId && a && !this.loadedEdit) {
        this.loadedEdit = true;
        untracked(() => this.fillFrom(a));
      }
    });

    effect(() => {
      if (this.editingId && this.loadError()) void this.router.navigate(['/appointments']);
    });

    this.appointmentForm.controls.paymentMode.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(v => this.modeValue.set(v ?? ''));
    this.appointmentForm.controls.doctorId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(v => {
      this.doctorId.set(v);
      this.loadTaken();
    });
    this.appointmentForm.controls.date.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(v => {
      this.date.set(v);
      this.loadTaken();
    });

    this.patientSearch$
      .pipe(
        debounceTime(300),
        distinctUntilChanged(),
        switchMap(term => {
          this.patientsLoading.set(true);
          return this.patientsApi.getPatients({ search: term, gender: '', page: 1, pageSize: 20 }).pipe(catchError(() => of(null)));
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(res => {
        this.patientsLoading.set(false);
        if (res) this.mergePatients(res.items.map(p => ({ label: `${p.name} · ${p.phone} · ${p.id}`, value: p.apiId ?? '' })));
      });
  }

  ngOnInit(): void {
    if (this.editingId) this.store.dispatch(AppointmentActions.loadAppointment({ apiId: this.editingId }));
    else this.patientSearch$.next('');
  }

  ngOnDestroy(): void {
    this.store.dispatch(AppointmentActions.clearCurrent());
  }

  onPatientFilter(term: string): void {
    this.patientSearch$.next((term || '').trim());
  }

  private mergePatients(found: { label: string; value: string }[]): void {
    const chosen = this.patientOptions().filter(o => o.value === this.appointmentForm.controls.patientId.value);
    const seen = new Set<string>();
    this.patientOptions.set([...chosen, ...found].filter(o => o.value && !seen.has(o.value) && seen.add(o.value)));
  }

  private fillFrom(a: AppointmentRow): void {
    this.mergePatients([{ label: `${a.patientName} · ${a.patientPhone}`, value: a.patientApiId }]);
    this.appointmentForm.patchValue({ patientId: a.patientApiId, doctorId: a.doctorApiId, date: a.date, time: a.time });
    this.appointmentForm.controls.patientId.disable({ emitEvent: false });
    this.appointmentForm.controls.time.setValue(a.time);
    this.timeValue.set(a.time);
    this.appointmentForm.markAsPristine();
  }

  private loadTaken(): void {
    const d = this.doctor();
    if (!d?.apiId || !this.date()) { this.takenSlots.set([]); return; }
    this.appointmentsApi.getDay(this.date(), d.apiId).pipe(catchError(() => of([] as AppointmentRow[])), takeUntilDestroyed(this.destroyRef)).subscribe(list => {
      this.takenSlots.set(
        list
          .filter(a => a.apiId !== this.editingId && a.status !== 'Cancelled' && a.status !== 'No Show')
          .map(a => ({ start: this.minute(a.time) }))
      );
    });
  }

  private minute(t: string): number { const [h, m] = t.split(':').map(Number); return h * 60 + m; }

  get patientInvalid(): boolean { return !this.appointmentForm.controls.patientId.value && !this.editingId; }
  get doctorInvalid(): boolean { return !this.appointmentForm.controls.doctorId.value; }
  get dateInvalid(): boolean { const d = this.appointmentForm.controls.date.value; return !d || !validDate(d); }
  get timeInvalid(): boolean { return !this.appointmentForm.controls.time.value; }
  get paymentModeInvalid(): boolean { return !this.editingId && !this.appointmentForm.controls.paymentMode.value; }
  get reasonInvalid(): boolean { return !!this.editingId && !this.appointmentForm.controls.reason.value.trim(); }
  get hasErrors(): boolean {
    return this.patientInvalid || this.doctorInvalid || this.dateInvalid || this.timeInvalid || this.timeTaken || this.paymentModeInvalid || this.reasonInvalid;
  }

  get dirty(): boolean {
    return !this.saved && this.appointmentForm.dirty;
  }

  initials(name: string): string {
    return name.split(' ').filter(Boolean).slice(0, 2).map(s => s[0]).join('').toUpperCase();
  }

  when(h: string): string { return h; }

  cancel(): void { void this.router.navigate(['/appointments']); }

  goToPatientRegister(): void { void this.router.navigate(['/patients/register']); }

  save(): void {
    this.submitted = true;
    this.appointmentForm.markAllAsTouched();
    if (this.hasErrors) {
      this.goToFirstError();
      return;
    }
    const v = this.appointmentForm.getRawValue();
    const d = this.doctor();
    if (!d?.apiId) return;

    if (this.editingId) {
      this.store.dispatch(
        AppointmentActions.rescheduleAppointment({
          apiId: this.editingId,
          request: { appointmentDate: v.date, appointmentTime: v.time, doctorId: d.apiId, reason: v.reason.trim() },
        })
      );
    } else {
      this.store.dispatch(
        AppointmentActions.bookAppointment({
          request: {
            patientId: v.patientId,
            doctorId: d.apiId,
            appointmentDate: v.date,
            appointmentTime: v.time,
            consultationFee: d.opConsultationFee ?? d.consultationFee ?? 0,
            paymentReceived: false,
            paymentMode: v.paymentMode,
            paymentReference: this.hasReference() ? v.paymentReference.trim() || null : null,
          },
        })
      );
    }
  }

  private goToFirstError(): void {
    setTimeout(() => {
      const error = document.querySelector('form .field-error');
      const box = error?.closest('[class*="col-"]');
      const field = box?.querySelector<HTMLElement>('input:not([disabled]), .p-select-label, textarea, [tabindex="0"]');
      if (!field) return;
      field.scrollIntoView({ block: 'center', behavior: 'smooth' });
      field.focus({ preventScroll: true });
    }, 60);
  }

  async canLeave(): Promise<boolean> {
    return !this.dirty || confirmAsk('Discard the open appointment form?');
  }

  @HostListener('window:beforeunload', ['$event']) unload(e: BeforeUnloadEvent) {
    if (this.dirty) { e.preventDefault(); e.returnValue = ''; }
  }
}
