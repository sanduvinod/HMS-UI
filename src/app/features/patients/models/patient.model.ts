
export interface Patient {
  id: string;
  apiId?: string;
  name: string;
  dob: string;
  age?: number | null;
  sex: string;
  phone: string;
  altPhone?: string;
  city?: string;
  address: string;
  emergencyName: string;
  emergencyPhone: string;
  registered: string;
  aadhaar?: string;
  email?: string;
  occupation?: string;
  referredBy?: string;
  registrationName?: string;
  registrationPhone?: string;
  postalCode?: string;
}

export interface PatientDto {
  id: string;
  uhid: string;
  fullName: string;
  dob: string | null;
  age: number | null;
  gender: string;
  bloodGroup: string | null;
  phone: string;
  alternatePhone: string | null;
  email: string | null;
  nationalId: string | null;
  occupation: string | null;
  referredBy: string | null;
  registrationName: string | null;
  registrationPhone: string | null;
  addressLine1: string | null;
  city: string | null;
  postalCode: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  registeredDate: string;
  isActive?: boolean;
}

export interface CreatePatientRequest {
  uhid?: string | null;
  fullName: string;
  dob?: string | null;
  age?: number | null;
  gender: string;
  bloodGroup?: string | null;
  phone: string;
  alternatePhone?: string | null;
  email?: string | null;
  nationalId?: string | null;
  occupation?: string | null;
  referredBy?: string | null;
  registrationName?: string | null;
  registrationPhone?: string | null;
  addressLine1?: string | null;
  city?: string | null;
  postalCode?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
}

export interface UpdatePatientRequest {
  fullName: string;
  dob?: string | null;
  age?: number | null;
  clearDob?: boolean;
  gender: string;
  bloodGroup?: string | null;
  phone: string;
  alternatePhone?: string | null;
  email?: string | null;
  nationalId?: string | null;
  occupation?: string | null;
  referredBy?: string | null;
  registrationName?: string | null;
  registrationPhone?: string | null;
  addressLine1?: string | null;
  city?: string | null;
  postalCode?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
}

export type PatientPeriod = 'all' | 'today' | 'week' | 'month' | 'year' | 'custom';

export interface PatientListFilter {
  search: string;
  gender: string;
  period?: PatientPeriod;
  from?: string;
  to?: string;
  page: number;
  pageSize: number;
  sortField?: string;
  sortOrder?: number;
}

export interface PatientListResponse {
  items: Patient[];
  totalCount: number;
  totalAll?: number;
  periodCount?: number;
  genderCounts?: Record<string, number>;
  page: number;
  pageSize: number;
}

export function patientFromDto(d: PatientDto): Patient {
  return {
    apiId: d.id,
    id: (d.uhid && d.uhid.trim()) ? d.uhid.trim() : (d.id || ('pat-' + Math.random().toString(36).substring(2, 9))),
    name: d.fullName,
    dob: d.dob || '',
    age: d.age ?? null,
    sex: d.gender,
    phone: d.phone,
    altPhone: d.alternatePhone || '',
    city: d.city || '',
    address: d.addressLine1 || '',
    emergencyName: d.emergencyContactName || '',
    emergencyPhone: d.emergencyContactPhone || '',
    registered: d.registeredDate,
    aadhaar: d.nationalId || '',
    email: d.email || '',
    occupation: d.occupation || '',
    referredBy: d.referredBy || '',
    registrationName: d.registrationName || '',
    registrationPhone: d.registrationPhone || '',
    postalCode: d.postalCode || '',
  };
}

function blank(v?: string): string | null {
  return v && v.trim() ? v.trim() : null;
}

export function patientToCreateRequest(p: Patient): CreatePatientRequest {
  return {
    fullName: p.name.trim(),
    dob: p.dob || null,
    age: p.dob ? null : (p.age ?? null),
    gender: p.sex,
    phone: p.phone.replace(/\s/g, ''),
    alternatePhone: blank(p.altPhone)?.replace(/\s/g, '') ?? null,
    email: blank(p.email),
    nationalId: blank(p.aadhaar),
    occupation: blank(p.occupation),
    referredBy: blank(p.referredBy),
    registrationName: blank(p.registrationName),
    registrationPhone: blank(p.registrationName ? p.registrationPhone : ''),
    addressLine1: blank(p.address),
    city: blank(p.city),
    postalCode: blank(p.postalCode),
    emergencyContactName: blank(p.emergencyName),
    emergencyContactPhone: blank(p.emergencyPhone)?.replace(/\s/g, '') ?? null,
  };
}

export function patientToUpdateRequest(p: Patient): UpdatePatientRequest {
  return {
    fullName: p.name.trim(),
    dob: p.dob || null,
    age: p.dob ? null : (p.age ?? null),
    gender: p.sex,
    clearDob: !p.dob,
    phone: p.phone.replace(/\s/g, ''),
    alternatePhone: blank(p.altPhone)?.replace(/\s/g, '') ?? null,
    email: blank(p.email),
    nationalId: blank(p.aadhaar),
    occupation: blank(p.occupation),
    referredBy: blank(p.referredBy),
    registrationName: blank(p.registrationName),
    registrationPhone: blank(p.registrationName ? p.registrationPhone : ''),
    addressLine1: blank(p.address),
    city: blank(p.city),
    postalCode: blank(p.postalCode),
    emergencyContactName: blank(p.emergencyName),
    emergencyContactPhone: blank(p.emergencyPhone)?.replace(/\s/g, '') ?? null,
  };
}
