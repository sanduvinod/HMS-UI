import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Skeleton } from 'primeng/skeleton';
import { ApiSession, errorMessage } from '../../../core/services/api-session';
import { HospitalConfig } from '../../../core/services/hospital-config';
import { HospitalLogo } from '../../../core/services/hospital-logo';

interface OpdPaper {
  appointmentId: string; tokenNumber: string; appointmentDate: string; appointmentTime: string; status: string;
  doctorName: string; doctorQualification: string | null; doctorSpecialization: string | null; doctorRegistrationNo: string | null;
  uhid: string; patientName: string; phone: string | null; gender: string | null; dob: string | null; ageYears: number | null; address: string | null;
  vitals: { temperatureC: number | null; pulse: number | null; systolic: number | null; diastolic: number | null; spo2: number | null; heightCm: number | null; weightKg: number | null };
  chiefComplaint: string | null; diagnosis: string | null; advice: string | null; followUpDate: string | null;
  medicines: { name: string; dose: string | null; route: string | null; frequency: string | null; duration: string | null; instructions: string | null }[];
}

/** The printable OPD consultation paper of a completed appointment. Every value is read from the appointment, doctor, patient and visit records. */
@Component({
  selector: 'app-opd-paper',
  standalone: true,
  imports: [Skeleton],
  templateUrl: './opd-paper.html',
  styleUrl: './opd-paper.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OpdPaperPage implements OnInit {
  private readonly api = inject(ApiSession);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly config = inject(HospitalConfig);
  readonly logo = inject(HospitalLogo);

  private readonly ids = (this.route.snapshot.paramMap.get('id') ? [this.route.snapshot.paramMap.get('id')!] : (this.route.snapshot.queryParamMap.get('ids') ?? '').split(',').filter(Boolean));
  /** One paper from the row's OPD button, or several from the checkboxes (ids in the query string). */
  readonly papers = signal<OpdPaper[]>([]);
  readonly skipped = signal<string[]>([]);
  readonly error = signal('');
  readonly loading = signal(true);
  readonly hospital = computed(() => this.config.hospital);
  readonly printedAt = new Date().toLocaleString('en-IN', { day: '2-digit', month: '2-digit', year: '2-digit', hour: 'numeric', minute: '2-digit', hour12: true });

  visitAt(p: OpdPaper): string {
    const [y, m, d] = p.appointmentDate.split('-');
    const t = p.appointmentTime ? this.time12(p.appointmentTime) : '';
    return `${d}/${m}/${y}${t ? ' ' + t : ''}`;
  }
  ageGender(p: OpdPaper): string {
    const sex = p.gender ? p.gender.charAt(0).toUpperCase() : '';
    return [this.age(p), sex].filter(Boolean).join(' / ');
  }
  bp(p: OpdPaper): string {
    const v = p.vitals;
    return v.systolic != null && v.diastolic != null ? `${v.systolic}/${v.diastolic} mmHg` : '';
  }

  async ngOnInit(): Promise<void> {
    if (!this.ids.length) { this.error.set('Select at least one completed appointment.'); this.loading.set(false); return; }
    const got: OpdPaper[] = [], skipped: string[] = [];
    await Promise.all(this.ids.map(async (id, i) => {
      try { got[i] = await this.api.request<OpdPaper>(this.api.can('appointments.update_status') ? 'POST' : 'GET', `/appointments/${id}/opd-paper`); }
      catch (e) { skipped.push(errorMessage(e)); }
    }));
    const ok = got.filter(Boolean);
    this.papers.set(ok);
    this.skipped.set([...new Set(skipped)]);
    if (!ok.length) this.error.set(skipped[0] ?? 'Nothing to print.');
    this.loading.set(false);
  }

  private time12(t: string): string {
    const [h, m] = t.split(':').map(Number);
    if (Number.isNaN(h)) return t;
    return `${h % 12 || 12}:${String(m || 0).padStart(2, '0')}${h >= 12 ? 'PM' : 'AM'}`;
  }

  /** Years, months and days from the date of birth; just the years when only an age was recorded. */
  private age(p: OpdPaper): string {
    if (p.dob) {
      const b = new Date(p.dob + 'T00:00:00'), n = new Date();
      let y = n.getFullYear() - b.getFullYear(), m = n.getMonth() - b.getMonth(), d = n.getDate() - b.getDate();
      if (d < 0) { m--; d += new Date(n.getFullYear(), n.getMonth(), 0).getDate(); }
      if (m < 0) { y--; m += 12; }
      return `${y}Y ${m}M ${d}D`;
    }
    return p.ageYears != null ? `${p.ageYears}Y` : '';
  }

  print(): void { window.print(); }
  back(): void { void this.router.navigate(['/appointments']); }
}
