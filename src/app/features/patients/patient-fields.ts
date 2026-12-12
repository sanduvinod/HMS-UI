import { Patient } from './patient-store';

export const PATIENT_LABELS = {
  name: 'Patient Name',
  uhid: 'Patient UHID',
  dob: 'Date of Birth',
  age: 'Age',
  sex: 'Gender',
  aadhaar: 'Aadhaar Number',
  phone: 'Mobile Number',
  altPhone: 'Alternate Mobile Number',
  email: 'Email Address',
  occupation: 'Occupation',
  referredBy: 'Referral Doctor',
  registrationName: 'Registration Name',
  registrationPhone: 'Registration Phone',
  registration: 'Registration',
  address: 'House Number, Street and Locality',
  city: 'City/Town',
  postalCode: 'Postal Code',
  emergencyName: 'Emergency Contact Name',
  emergencyPhone: 'Emergency Mobile Number',
  registered: 'Registered On',
} as const;

export type PatientField = keyof typeof PATIENT_LABELS;

export interface PatientFieldRow {
  field: PatientField;
  label: string;
  value: (p: Patient) => string;
  mono?: boolean;
  wide?: boolean;
}

export interface PatientSection {
  title: string;
  icon: string;
  tone: 'blue' | 'teal' | 'rose';
  rows: PatientFieldRow[];
}

export function ageText(p: Pick<Patient, 'age' | 'dob'>): string {
  const years = ageYears(p);
  return years === null ? '—' : years === 1 ? '1 yr' : years + ' yrs';
}

export function ageYears(p: Pick<Patient, 'age' | 'dob'>): number | null {
  if (p.dob) {
    const d = new Date(p.dob + 'T00:00:00');
    if (!isNaN(d.getTime())) {
      const t = new Date();
      let years = t.getFullYear() - d.getFullYear();
      if (t.getMonth() < d.getMonth() || (t.getMonth() === d.getMonth() && t.getDate() < d.getDate())) years--;
      return Math.max(years, 0);
    }
  }
  return p.age ?? null;
}

const dash = (v?: string | null) => (v && v.trim() ? v.trim() : '—');

export function dateText(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso.length === 10 ? iso + 'T00:00:00' : iso);
  return isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export const PATIENT_SECTIONS: PatientSection[] = [
  {
    title: 'Personal Details',
    icon: 'pi-user',
    tone: 'blue',
    rows: [
      { field: 'name', label: PATIENT_LABELS.name, value: p => dash(p.name) },
      { field: 'uhid', label: PATIENT_LABELS.uhid, value: p => dash(p.id), mono: true },
      { field: 'dob', label: PATIENT_LABELS.dob, value: p => dateText(p.dob) },
      { field: 'age', label: PATIENT_LABELS.age, value: p => ageText(p) },
      { field: 'sex', label: PATIENT_LABELS.sex, value: p => dash(p.sex) },
    ],
  },
  {
    title: 'Contact & Identification',
    icon: 'pi-id-card',
    tone: 'teal',
    rows: [
      { field: 'aadhaar', label: PATIENT_LABELS.aadhaar, value: p => dash(p.aadhaar), mono: true },
      { field: 'phone', label: PATIENT_LABELS.phone, value: p => (p.phone ? '+91 ' + p.phone : '—'), mono: true },
      { field: 'altPhone', label: PATIENT_LABELS.altPhone, value: p => (p.altPhone ? '+91 ' + p.altPhone : '—'), mono: true },
      { field: 'email', label: PATIENT_LABELS.email, value: p => dash(p.email) },
      { field: 'occupation', label: PATIENT_LABELS.occupation, value: p => dash(p.occupation) },
      { field: 'referredBy', label: PATIENT_LABELS.referredBy, value: p => dash(p.referredBy) },
      { field: 'registrationName', label: PATIENT_LABELS.registrationName, value: p => dash(p.registrationName) },
      { field: 'registrationPhone', label: PATIENT_LABELS.registrationPhone, value: p => dash(p.registrationPhone), mono: true },
      { field: 'address', label: PATIENT_LABELS.address, value: p => dash(p.address), wide: true },
      { field: 'city', label: PATIENT_LABELS.city, value: p => dash(p.city) },
      { field: 'postalCode', label: PATIENT_LABELS.postalCode, value: p => dash(p.postalCode), mono: true },
    ],
  },
  {
    title: 'Emergency Contact',
    icon: 'pi-phone',
    tone: 'rose',
    rows: [
      { field: 'emergencyName', label: PATIENT_LABELS.emergencyName, value: p => dash(p.emergencyName) },
      { field: 'emergencyPhone', label: PATIENT_LABELS.emergencyPhone, value: p => (p.emergencyPhone ? '+91 ' + p.emergencyPhone : '—'), mono: true },
    ],
  },
];
