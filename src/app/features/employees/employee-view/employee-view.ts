import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { Skeleton } from 'primeng/skeleton';
import { ApiSession } from '../../../core/services/api-session';
import { StoredFile } from '../../../shared/stored-file';
import { dateText } from '../../patients/patient-fields';
import { EmployeeActions } from '../store/employee.actions';
import {
  selectCurrentEmployee, selectCurrentEmployeeError, selectEmployeeHistory, selectEmployeeHistoryError, selectEmployeeHistoryLoading,
} from '../store/employee.selectors';

export const EMPLOYEE_LABELS = {
  code: 'Employee ID',
  name: 'Employee Name',
  phone: 'Mobile Number',
  email: 'Email',
  department: 'Department',
  role: 'Job Role',
  joined: 'Joining Date',
  status: 'Status',
  username: 'Username',
  aadhaar: 'Aadhaar Number',
  pan: 'PAN Number',
  bankName: 'Bank Name',
  bankAccount: 'Bank Account Number',
  ifsc: 'IFSC Code',
  licences: 'Certificates & Documents',
} as const;

interface ViewRow { label: string; value: string; mono?: boolean }
interface ViewSection { title: string; icon: string; tone: string; rows: ViewRow[] }

@Component({
  selector: 'app-employee-view',
  standalone: true,
  imports: [Skeleton, StoredFile],
  templateUrl: './employee-view.html',
  styleUrls: ['../../patients/patient-view/patient-view.css', './employee-view.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmployeeView implements OnInit, OnDestroy {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ApiSession);

  readonly apiId = this.route.snapshot.paramMap.get('id') ?? '';
  readonly L = EMPLOYEE_LABELS;
  readonly dateText = dateText;

  readonly employee = this.store.selectSignal(selectCurrentEmployee);
  readonly error = this.store.selectSignal(selectCurrentEmployeeError);
  readonly history = this.store.selectSignal(selectEmployeeHistory);
  readonly historyLoading = this.store.selectSignal(selectEmployeeHistoryLoading);
  readonly historyError = this.store.selectSignal(selectEmployeeHistoryError);
  readonly skeletonRows = [1, 2, 3];

  readonly editCount = computed(() => (this.history()?.entries ?? []).filter(e => e.action !== 'Added').length);

  get canManage(): boolean { return this.api.can('employees.manage'); }

  readonly sections = computed((): ViewSection[] => {
    const d = this.employee();
    if (!d) return [];
    const dash = (v?: string | null) => (v && v.trim() ? v.trim() : '—');
    const mask = (v: string) => (v.length > 4 ? 'XXXX ' + v.slice(-4) : v) || '—';
    const out: ViewSection[] = [
      {
        title: 'Employee Details', icon: 'pi-user', tone: 'blue',
        rows: [
          { label: this.L.code, value: dash(d.code), mono: true },
          { label: this.L.name, value: dash(d.name) },
          { label: this.L.phone, value: d.phone ? '+91 ' + d.phone : '—' },
          { label: this.L.email, value: dash(d.email) },
          { label: this.L.status, value: d.active ? 'Active' : 'Inactive' },
        ],
      },
      {
        title: 'Job & Login', icon: 'pi-briefcase', tone: 'rose',
        rows: [
          { label: this.L.department, value: dash(d.department) },
          { label: this.L.role, value: dash(d.role) },
          { label: this.L.joined, value: dateText(d.joined) },
          { label: this.L.username, value: dash(d.username), mono: true },
          { label: 'Access Roles', value: d.accessRoles.length ? d.accessRoles.join(', ') : '—' },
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

  get canEdit(): boolean { return this.api.can('employees.manage'); }

  ngOnInit(): void {
    this.store.dispatch(EmployeeActions.loadEmployee({ apiId: this.apiId }));
    this.store.dispatch(EmployeeActions.loadHistory({ apiId: this.apiId }));
  }

  ngOnDestroy(): void {
    this.store.dispatch(EmployeeActions.clearCurrent());
  }

  initials(name: string): string {
    return name.split(' ').filter(Boolean).slice(0, 2).map(s => s[0]).join('').toUpperCase();
  }

  when(utc: string): string {
    const d = new Date(utc.endsWith('Z') ? utc : utc + 'Z');
    return isNaN(d.getTime()) ? '—' : d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  back(): void { void this.router.navigate(['/employees']); }
  edit(): void { void this.router.navigate(['/employees', this.apiId, 'edit']); }
}
