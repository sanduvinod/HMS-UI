import { Injectable } from '@angular/core';
export interface Doctor {
  apiId?: string;
  emergencyFee?: number;
  consultationFee?: number;
  opConsultationFee?: number;
  ipConsultationFee?: number;
  aadhaar?: string;
  pan?: string;
  bankAccount?: string;
  bankIfsc?: string;
  bankName?: string;
  licences?: string[];
  opShare?: number;
  ipShare?: number;
  diagnosticShare?: number;
  pharmacyShare?: number;
  id: string;
  name: string;
  specialty: string;
  start: string;
  end: string;
  minutes: number;
  active: boolean;
}
export interface HospitalDetails {
  name: string;
  phone: string;
  address: string;
  legalName?: string;
  registrationNumber?: string;
  gstin?: string;
  email?: string;
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  logoUrl?: string;
}
export function localDay() {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}
export function validDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}
export function slots(d: Doctor) {
  if (!d) return [];
  const minutes = (s: string) => {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) {
      return NaN;
    }
    const [h, m] = s.split(':').map(Number);
    return h * 60 + m;
  };
  const start = minutes(d.start), end = minutes(d.end);
  if (!Number.isInteger(d.minutes) || d.minutes < 5 || d.minutes > 120 || !Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    return [];
  }
  const result: string[] = [];
  for (let t = start; t + d.minutes <= end; t += d.minutes)
    result.push(String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'));
  return result;
}
const STORAGE_KEY = 'galen_hospital_config_v2';

@Injectable({ providedIn: 'root' })
export class HospitalConfig {
  hospital: HospitalDetails = { name: '', phone: '', address: '', logoUrl: '' };
  departments = ['Administration', 'Front office', 'Nursing', 'Laboratory', 'Radiology', 'Pharmacy', 'Housekeeping', 'Medical'];
  inactiveDepartments: string[] = [];
  navigationModules = ['Dashboard', 'Patients', 'Appointments', 'OP Billing', 'IP Billing', 'Admissions & Beds', 'Laboratory', 'Radiology', 'Pharmacy', 'Nursing', 'Housekeeping', 'Employees', 'Memberships', 'Doctor payments', 'Tasks', 'MRD', 'Insurance / TPA', 'Operation theatre', 'Equipment', 'Settings'];
  categories = ['Consultation', 'Laboratory', 'Radiology', 'Procedure', 'Pharmacy', 'Nursing'];
  departmentModules: Record<string, string[]> = {
    'Administration': ['Dashboard', 'Employees', 'Settings'],
    'Front office': ['Patients', 'Appointments', 'OP Billing', 'Memberships'],
    'Nursing': ['Nursing', 'Admissions & Beds'],
    'Laboratory': ['Laboratory'],
    'Radiology': ['Radiology'],
    'Pharmacy': ['Pharmacy'],
    'Housekeeping': ['Housekeeping'],
    'Medical': ['Admissions & Beds', 'Operation theatre'],
  };
  roleAssignments: Record<string, {
    department: string;
    module?: string;
  }> = {
    'Administrator': { department: 'Administration', module: 'Settings' },
    'Receptionist': { department: 'Front office', module: 'Appointments' },
    'Nurse': { department: 'Nursing', module: 'Nursing' },
    'Lab technician': { department: 'Laboratory', module: 'Laboratory' },
    'Radiology technician': { department: 'Radiology', module: 'Radiology' },
    'Pharmacist': { department: 'Pharmacy', module: 'Pharmacy' },
    'Housekeeping staff': { department: 'Housekeeping', module: 'Housekeeping' },
    'Doctor': { department: 'Medical', module: 'Doctors' },
  };
  referrals: {
    name: string;
    phone: string;
    kind: 'Amount' | 'Percentage';
    value: number;
    notes: string;
  }[] = [];
  roles = ['Administrator', 'Receptionist', 'Nurse', 'Lab technician', 'Radiology technician', 'Pharmacist', 'Housekeeping staff', 'Doctor'];
  doctors: Doctor[] = [
    { id: 'DOC-001', name: 'Dr. Sarah Jenkins', specialty: 'General Medicine', start: '09:00', end: '13:00', minutes: 20, active: true },
    { id: 'DOC-002', name: 'Dr. Marcus Vance', specialty: 'Cardiology', start: '10:00', end: '14:00', minutes: 30, active: true },
  ];

  constructor() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
    }
  }

  persist() {
  }

  addCategory(name: string) {
    const trimmed = name.trim();
    if (!trimmed || this.categories.includes(trimmed)) return false;
    this.categories = [...this.categories, trimmed];
    this.persist();
    return true;
  }

  editCategory(oldName: string, newName: string) {
    const trimmed = newName.trim();
    if (!trimmed || (trimmed !== oldName && this.categories.includes(trimmed))) return false;
    this.categories = this.categories.map(c => c === oldName ? trimmed : c);
    this.persist();
    return true;
  }

  deleteCategory(name: string) {
    this.categories = this.categories.filter(c => c !== name);
    this.persist();
    return true;
  }

  addDepartment(name: string) {
    const trimmed = name.trim();
    if (!trimmed || this.departments.includes(trimmed)) return false;
    this.departments = [...this.departments, trimmed];
    this.persist();
    return true;
  }

  editDepartment(oldName: string, newName: string) {
    const trimmed = newName.trim();
    if (!trimmed || (trimmed !== oldName && this.departments.includes(trimmed))) return false;
    this.departments = this.departments.map(d => d === oldName ? trimmed : d);
    if (this.inactiveDepartments.includes(oldName)) {
      this.inactiveDepartments = this.inactiveDepartments.map(d => d === oldName ? trimmed : d);
    }
    this.persist();
    return true;
  }

  toggleDepartment(name: string) {
    if (this.inactiveDepartments.includes(name)) {
      this.inactiveDepartments = this.inactiveDepartments.filter(d => d !== name);
    } else {
      this.inactiveDepartments = [...this.inactiveDepartments, name];
    }
    this.persist();
  }

  isDepartmentActive(name: string): boolean {
    return !this.inactiveDepartments.includes(name);
  }

  listAdded: (kind: 'departments' | 'roles' | 'categories', name: string, assignment?: {
    department: string;
    module?: string;
  }) => void = () => {};
  departmentModulesSaved: (department: string, modules: string[]) => void = () => {};
  referralAdded: (r: {
    name: string;
    phone: string;
    kind: 'Amount' | 'Percentage';
    value: number;
    notes: string;
  }) => void = () => {};
  hospitalSaved: (h: HospitalDetails) => void = () => {};
  hospitalLoaded: (h: HospitalDetails) => void = () => {};
}
