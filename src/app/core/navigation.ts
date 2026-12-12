export interface Screen {
  key: string;
  path: string;
  label: string;
  section: 'Overview' | 'Front office' | 'Hospital operations' | 'Administration' | 'Platform Admin';
  permissions: string[];
}

export const SCREENS: Screen[] = [
  { key: 'dashboard', path: '', label: 'Dashboard', section: 'Overview', permissions: [] },
  { key: 'directory', path: 'patients', label: 'Patients', section: 'Front office', permissions: ['patients.read'] },
  { key: 'register', path: 'patients/register', label: 'New registration', section: 'Front office', permissions: ['patients.create', 'patients.update'] },
  { key: 'appointments', path: 'appointments', label: 'Appointments', section: 'Front office', permissions: ['appointments.read'] },
  { key: 'appointment-book', path: 'appointments/book', label: 'Book appointment', section: 'Front office', permissions: ['appointments.read'] },
  { key: 'billing', path: 'op-billing', label: 'OP billing', section: 'Front office', permissions: ['billing.read'] },
  { key: 'inpatient-billing', path: 'ip-billing', label: 'IP billing', section: 'Front office', permissions: ['admissions.read'] },
  { key: 'inpatient', path: 'admissions', label: 'Admissions & beds', section: 'Hospital operations', permissions: ['admissions.read', 'beds.read'] },
  { key: 'doctor-workspace', path: 'doctor-workspace', label: 'Doctor workspace', section: 'Hospital operations', permissions: ['consultations.read'] },
  { key: 'doctor-assignments', path: 'doctor-assignments', label: 'Doctor assignments', section: 'Hospital operations', permissions: ['doctorassignments.read'] },
  { key: 'laboratory', path: 'laboratory', label: 'Laboratory', section: 'Hospital operations', permissions: ['lab.read'] },
  { key: 'radiology', path: 'radiology', label: 'Radiology', section: 'Hospital operations', permissions: ['radiology.read'] },
  { key: 'pharmacy', path: 'pharmacy', label: 'Pharmacy', section: 'Hospital operations', permissions: ['prescriptions.read', 'medicines.read'] },
  { key: 'membership', path: 'memberships', label: 'Memberships', section: 'Hospital operations', permissions: ['memberships.read'] },
  { key: 'nursing', path: 'nursing', label: 'Nursing', section: 'Hospital operations', permissions: ['nursing.read'] },
  { key: 'housekeeping', path: 'housekeeping', label: 'Housekeeping', section: 'Administration', permissions: ['housekeeping.read'] },
  { key: 'doctors', path: 'doctors', label: 'Doctors', section: 'Administration', permissions: ['doctors.read'] },
  { key: 'doctor-new', path: 'doctors/new', label: 'Add doctor', section: 'Administration', permissions: ['doctors.manage'] },
  { key: 'referral-doctors', path: 'referral-doctors', label: 'Referral doctors', section: 'Administration', permissions: ['referraldoctors.read', 'referraldoctors.manage'] },
  { key: 'employees', path: 'employees', label: 'Employees', section: 'Administration', permissions: ['employees.read'] },
  { key: 'employee-new', path: 'employees/new', label: 'New employee', section: 'Administration', permissions: ['employees.read'] },
  { key: 'settings', path: 'settings', label: 'Settings', section: 'Administration', permissions: ['roles.read'] },
  { key: 'doctorpayments', path: 'doctor-payments', label: 'Payments', section: 'Administration', permissions: ['doctor_payments.read'] },
  { key: 'tasks', path: 'tasks', label: 'Tasks', section: 'Administration', permissions: ['work_tasks.manage', 'work_tasks.own'] },
  { key: 'mrd', path: 'mrd', label: 'MRD', section: 'Hospital operations', permissions: ['mrd.read', 'mrd.manage'] },
  { key: 'insurance', path: 'insurance', label: 'Insurance / TPA', section: 'Front office', permissions: ['insurance.read', 'insurance.manage'] },
  { key: 'theatre', path: 'operation-theatre', label: 'Operation theatre', section: 'Hospital operations', permissions: ['theatre.read', 'theatre.manage'] },
  { key: 'equipment', path: 'equipment', label: 'Equipment', section: 'Administration', permissions: ['equipment.read', 'equipment.manage'] },
  { key: 'superadmin', path: 'superadmin', label: 'Platform Dashboard', section: 'Platform Admin', permissions: [] },
  { key: 'superadmin-hospitals', path: 'superadmin/hospitals', label: 'Hospital Management', section: 'Platform Admin', permissions: [] },
  { key: 'superadmin-modules', path: 'superadmin/modules', label: 'Module release', section: 'Platform Admin', permissions: [] },
  { key: 'superadmin-creations', path: 'superadmin/creations', label: 'Creations', section: 'Platform Admin', permissions: [] },
  { key: 'superadmin-values', path: 'superadmin/reference-values', label: 'Reference values', section: 'Platform Admin', permissions: [] },
  { key: 'superadmin-plans', path: 'superadmin/plans', label: 'Subscription Plans', section: 'Platform Admin', permissions: [] },
  { key: 'superadmin-subscriptions', path: 'superadmin/subscriptions', label: 'Subscriptions & History', section: 'Platform Admin', permissions: [] },
];

export function screenByKey(key: string): Screen | undefined {
  return SCREENS.find(s => s.key === key);
}

export function urlOf(key: string): string {
  return '/' + (screenByKey(key)?.path ?? '');
}
