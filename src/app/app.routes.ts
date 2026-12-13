import { Route, Routes } from '@angular/router';
import { authGuard } from './core/guards/auth-guard';
import { permissionGuard } from './core/guards/permission-guard';
import { platformAdminGuard } from './core/guards/platform-admin.guard';
import { unsavedChangesGuard } from './core/guards/unsaved-changes-guard';
import { screenByKey } from './core/navigation';

function feature(key: string, loadComponent: Route['loadComponent'], extra: Partial<Route> = {}): Route {
  const screen = screenByKey(key)!;
  return {
    path: screen.path, pathMatch: 'full', loadComponent, title: screen.label + ' · HMS',
    data: { key, permissions: screen.permissions }, canActivate: [permissionGuard], ...extra,
  };
}

const diagnostics: Route['loadComponent'] = () => import('./features/diagnostics/diagnostics').then(m => m.Diagnostics);
const operations: Route['loadComponent'] = () => import('./features/operations/operations/operations').then(m => m.Operations);

const featureRoutes: Routes = [
  feature('dashboard', () => import('./features/analytics/analytics-dashboard').then(m => m.AnalyticsDashboard)),
  {
    path: 'dashboard/modules', title: 'Module summary · HMS',
    loadComponent: () => import('./features/dashboard/dashboard/dashboard').then(m => m.Dashboard),
    data: { key: 'dashboard', permissions: screenByKey('dashboard')!.permissions }, canActivate: [permissionGuard],
  },
  feature('directory', () => import('./features/patients/patient-list/patient-list').then(m => m.PatientList)),
  feature('register', () => import('./features/patients/patient-register/patient-register').then(m => m.PatientRegister), { canDeactivate: [unsavedChangesGuard] }),
  {
    path: 'patients/:id/view', title: 'View patient · HMS',
    loadComponent: () => import('./features/patients/patient-view/patient-view').then(m => m.PatientView),
    data: { key: 'directory', permissions: ['patients.read'] }, canActivate: [permissionGuard],
  },
  {
    path: 'patients/:id/edit', title: 'Edit patient · HMS',
    loadComponent: () => import('./features/patients/patient-register/patient-register').then(m => m.PatientRegister),
    data: { key: 'register', permissions: ['patients.update'] }, canActivate: [permissionGuard], canDeactivate: [unsavedChangesGuard],
  },
  feature('appointments', () => import('./features/appointments/appointment-list/appointment-list').then(m => m.AppointmentList)),
  {
    path: 'appointments/:id/view', title: 'View appointment · HMS',
    loadComponent: () => import('./features/appointments/appointment-view/appointment-view').then(m => m.AppointmentView),
    data: { key: 'appointments', permissions: ['appointments.read'] }, canActivate: [permissionGuard],
  },
  feature('appointment-book', () => import('./features/appointments/appointment-create/appointment-create').then(m => m.AppointmentCreate), { canDeactivate: [unsavedChangesGuard] }),
  {
    path: 'appointments/:id/reschedule', title: 'Reschedule appointment · HMS',
    loadComponent: () => import('./features/appointments/appointment-create/appointment-create').then(m => m.AppointmentCreate),
    data: { key: 'appointment-book', permissions: ['appointments.update_status'] }, canActivate: [permissionGuard], canDeactivate: [unsavedChangesGuard],
  },
  feature('billing', () => import('./features/op-billing/op-billing-list/op-billing-list').then(m => m.OpBillingList)),
  {
    path: 'op-billing/new', title: 'New OP bill · HMS',
    loadComponent: () => import('./features/op-billing/op-bill-form/op-bill-form').then(m => m.OpBillForm),
    data: { key: 'billing', permissions: ['billing.create'] }, canActivate: [permissionGuard], canDeactivate: [unsavedChangesGuard],
  },
  {
    path: 'op-billing/:id/view', title: 'OP invoice · HMS',
    loadComponent: () => import('./features/op-billing/op-invoice-view/op-invoice-view').then(m => m.OpInvoiceView),
    data: { key: 'billing', permissions: ['billing.read'] }, canActivate: [permissionGuard],
  },
  {
    path: 'op-billing/:id/invoice', title: 'OP invoice · HMS',
    loadComponent: () => import('./features/op-billing/op-invoice-print/op-invoice-print').then(m => m.OpInvoicePrint),
    data: { key: 'billing', permissions: ['billing.read'] }, canActivate: [permissionGuard],
  },
  {
    path: 'appointments/opd-paper', title: 'OPD papers · HMS',
    loadComponent: () => import('./features/appointments/opd-paper/opd-paper').then(m => m.OpdPaperPage),
    data: { key: 'appointments', permissions: ['appointments.read'] }, canActivate: [permissionGuard],
  },
  {
    path: 'appointments/:id/opd-paper', title: 'OPD paper · HMS',
    loadComponent: () => import('./features/appointments/opd-paper/opd-paper').then(m => m.OpdPaperPage),
    data: { key: 'appointments', permissions: ['appointments.read'] }, canActivate: [permissionGuard],
  },
  {
    path: 'invoices/print', title: 'Invoices · HMS',
    loadComponent: () => import('./features/invoices/bulk-invoice-print').then(m => m.BulkInvoicePrint),
  },
  feature('inpatient-billing', () => import('./features/ip-billing/ip-billing-list/ip-billing-list').then(m => m.IpBillingList)),
  {
    path: 'ip-billing/new', title: 'New IP bill · HMS',
    loadComponent: () => import('./features/inpatient/admission-create/admission-create').then(m => m.AdmissionCreate),
    data: { key: 'inpatient-billing', permissions: ['admissions.create'] }, canActivate: [permissionGuard], canDeactivate: [unsavedChangesGuard],
  },
  {
    path: 'ip-billing/:id/view', title: 'IP bill · HMS',
    loadComponent: () => import('./features/ip-billing/ip-bill-view/ip-bill-view').then(m => m.IpBillView),
    data: { key: 'inpatient-billing', permissions: ['admissions.read'] }, canActivate: [permissionGuard],
  },
  {
    path: 'ip-billing/:id/invoice', title: 'IP invoice · HMS',
    loadComponent: () => import('./features/ip-billing/ip-invoice-print/ip-invoice-print').then(m => m.IpInvoicePrint),
    data: { key: 'inpatient-billing', permissions: ['admissions.read'] }, canActivate: [permissionGuard],
  },
  feature('inpatient', () => import('./features/beds/beds-list/beds-list').then(m => m.BedsList)),
  feature('doctor-workspace', () => import('./features/doctor-workspace/doctor-workspace').then(m => m.DoctorWorkspace)),
  {
    path: 'doctor-workspace/visit', title: 'Patient visit · HMS',
    loadComponent: () => import('./features/doctor-workspace/visit').then(m => m.DoctorVisit),
    data: { key: 'doctor-workspace', permissions: ['consultations.read'] }, canActivate: [permissionGuard],
  },
  feature('doctor-assignments', () => import('./features/doctor-assignments/doctor-assignments').then(m => m.DoctorAssignments)),
  feature('referral-doctors', () => import('./features/settings/referral-doctors/referral-doctors').then(m => m.ReferralDoctors)),
  {
    path: 'referral-doctors/new', title: 'Register referral doctor · HMS',
    loadComponent: () => import('./features/settings/referral-doctors/referral-doctor-form').then(m => m.ReferralDoctorForm),
    data: { key: 'referral-doctors', permissions: ['referraldoctors.manage'] }, canActivate: [permissionGuard], canDeactivate: [unsavedChangesGuard],
  },
  {
    path: 'referral-doctors/:id/edit', title: 'Edit referral doctor · HMS',
    loadComponent: () => import('./features/settings/referral-doctors/referral-doctor-form').then(m => m.ReferralDoctorForm),
    data: { key: 'referral-doctors', permissions: ['referraldoctors.manage'] }, canActivate: [permissionGuard], canDeactivate: [unsavedChangesGuard],
  },
  feature('laboratory', diagnostics),
  feature('radiology', diagnostics),
  feature('pharmacy', () => import('./features/pharmacy/pharmacy/pharmacy').then(m => m.Pharmacy), { canDeactivate: [unsavedChangesGuard] }),
  feature('membership', () => import('./features/memberships/memberships/memberships').then(m => m.Memberships)),
  feature('nursing', () => import('./features/nursing/nursing-board/nursing-board').then(m => m.NursingBoard)),
  {
    path: 'nursing/workspace', title: 'Nursing workspace · HMS',
    loadComponent: () => import('./features/nursing/nursing/nursing').then(m => m.Nursing),
    data: { key: 'nursing', permissions: ['nursing.read'] }, canActivate: [permissionGuard],
  },
  feature('housekeeping', () => import('./features/housekeeping/housekeeping/housekeeping').then(m => m.Housekeeping)),
  feature('doctors', () => import('./features/doctors/doctor-list/doctor-list').then(m => m.DoctorList)),
  feature('doctor-new', () => import('./features/doctors/doctor-form/doctor-form').then(m => m.DoctorForm), { canDeactivate: [unsavedChangesGuard] }),
  {
    path: 'doctors/:id/view', title: 'View doctor · HMS',
    loadComponent: () => import('./features/doctors/doctor-view/doctor-view').then(m => m.DoctorView),
    data: { key: 'doctors', permissions: ['doctors.read'] }, canActivate: [permissionGuard],
  },
  {
    path: 'doctors/:id/edit', title: 'Edit doctor · HMS',
    loadComponent: () => import('./features/doctors/doctor-form/doctor-form').then(m => m.DoctorForm),
    data: { key: 'doctor-new', permissions: ['doctors.manage'] }, canActivate: [permissionGuard], canDeactivate: [unsavedChangesGuard],
  },
  feature('employees', () => import('./features/employees/employee-list/employee-list').then(m => m.EmployeeList)),
  feature('employee-new', () => import('./features/employees/employee-form/employee-form').then(m => m.EmployeeForm), { canDeactivate: [unsavedChangesGuard] }),
  {
    path: 'employees/:id/view', title: 'View employee · HMS',
    loadComponent: () => import('./features/employees/employee-view/employee-view').then(m => m.EmployeeView),
    data: { key: 'employees', permissions: ['employees.read'] }, canActivate: [permissionGuard],
  },
  {
    path: 'employees/:id/edit', title: 'Edit employee · HMS',
    loadComponent: () => import('./features/employees/employee-form/employee-form').then(m => m.EmployeeForm),
    data: { key: 'employee-new', permissions: ['employees.manage'] }, canActivate: [permissionGuard], canDeactivate: [unsavedChangesGuard],
  },
  feature('settings', () => import('./features/settings/settings/settings').then(m => m.Settings)),
  {
    path: 'settings/:tab', title: 'Settings · HMS',
    loadComponent: () => import('./features/settings/settings/settings').then(m => m.Settings),
    data: { key: 'settings', permissions: ['roles.read'] }, canActivate: [permissionGuard],
  },
  feature('doctorpayments', () => import('./features/payments/payments').then(m => m.Payments)),
  ...['tasks', 'mrd', 'insurance', 'theatre', 'equipment'].map(key => feature(key, operations)),
  {
    path: 'superadmin',
    title: 'Platform Dashboard · Galen HMS',
    loadComponent: () => import('./features/super-admin/dashboard/super-admin-dashboard').then(m => m.SuperAdminDashboard),
    canActivate: [platformAdminGuard],
    data: { permissions: [] },
  },
  {
    path: 'superadmin/hospitals',
    title: 'Hospital Management · Galen HMS',
    loadComponent: () => import('./features/super-admin/hospitals/hospital-management').then(m => m.HospitalManagement),
    canActivate: [platformAdminGuard],
    data: { permissions: [] },
  },
  {
    path: 'superadmin/hospitals/onboard',
    title: 'Onboard Hospital · Galen HMS',
    loadComponent: () => import('./features/super-admin/hospitals/hospital-onboard').then(m => m.HospitalOnboard),
    canActivate: [platformAdminGuard],
    data: { permissions: [] },
  },
  {
    path: 'superadmin/modules',
    title: 'Module release · Galen HMS',
    loadComponent: () => import('./features/super-admin/modules/module-release').then(m => m.ModuleRelease),
    canActivate: [platformAdminGuard],
    data: { permissions: [] },
  },
  {
    path: 'superadmin/creations',
    title: 'Creations · Galen HMS',
    loadComponent: () => import('./features/super-admin/creations/creations').then(m => m.Creations),
    canActivate: [platformAdminGuard],
    data: { permissions: [] },
  },
  {
    path: 'superadmin/reference-values',
    title: 'Reference values · Galen HMS',
    loadComponent: () => import('./features/diagnostics/platform-reference-values').then(m => m.PlatformReferenceValues),
    canActivate: [platformAdminGuard],
    data: { permissions: [] },
  },
  {
    path: 'superadmin/plans',
    title: 'Subscription Plans · Galen HMS',
    loadComponent: () => import('./features/super-admin/plans/subscription-plans').then(m => m.SubscriptionPlans),
    canActivate: [platformAdminGuard],
    data: { permissions: [] },
  },
  {
    path: 'superadmin/subscriptions',
    title: 'Subscriptions & History · Galen HMS',
    loadComponent: () => import('./features/super-admin/subscriptions/subscription-history').then(m => m.SubscriptionHistory),
    canActivate: [platformAdminGuard],
    data: { permissions: [] },
  },
  {
    path: 'superadmin/users',
    title: 'Users & Roles · Platform Console',
    loadComponent: () => import('./features/super-admin/users/platform-users').then(m => m.PlatformUsers),
    canActivate: [platformAdminGuard],
  },
  {
    path: 'superadmin/audits',
    title: 'Audit & Activity Logs · Galen HMS',
    loadComponent: () => import('./features/super-admin/audit-logs/platform-audit-logs').then(m => m.PlatformAuditLogs),
    canActivate: [platformAdminGuard],
  },
  { path: 'superadmin/audit-logs', redirectTo: 'superadmin/audits', pathMatch: 'full' },
  {
    path: 'superadmin/settings',
    title: 'Platform Settings · Galen HMS',
    loadComponent: () => import('./features/super-admin/settings/platform-settings').then(m => m.PlatformSettings),
    canActivate: [platformAdminGuard],
  },
];

export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./features/login/login').then(m => m.Login), data: { portal: 'hospital' }, title: 'Hospital Sign in · HMS Workspace' },
  { path: 'superadmin/login', loadComponent: () => import('./features/login/login').then(m => m.Login), data: { portal: 'superadmin' }, title: 'Super Admin Sign in · Platform Console' },
  { path: 'forgot-password', loadComponent: () => import('./features/forgot-password/forgot-password').then(m => m.ForgotPassword), title: 'Forgot Password · HMS Cloud' },
  { path: 'reset-password', loadComponent: () => import('./features/reset-password/reset-password').then(m => m.ResetPassword), title: 'Reset Password · HMS Cloud' },
  {
    path: '',
    loadComponent: () => import('./core/layout/shell/shell').then(m => m.Shell),
    canActivate: [authGuard],
    children: featureRoutes,
  },
  { path: '**', redirectTo: '' },
];
