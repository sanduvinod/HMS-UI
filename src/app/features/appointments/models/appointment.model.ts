
export type AppointmentStatus = 'Booked' | 'Checked in' | 'In Consultation' | 'Completed' | 'Cancelled' | 'No Show';

export interface AppointmentDto {
  id: string;
  tokenNumber: string;
  patientId: string;
  patientName: string;
  patientPhone: string;
  patientAge: number | null;
  patientSex: string | null;
  doctorId: string;
  doctorName: string;
  appointmentDate: string;
  appointmentTime: string;
  consultationFee: number;
  paymentReceived: boolean;
  invoiceId?: string | null;
  allowedActions?: string[];
  paymentMode: string;
  paymentReference: string | null;
  status: string;
  notes: string | null;
  createdAtUtc: string;
}

export interface AppointmentHistoryLine {
  when: string;
  action: string;
  details: string;
}

export interface AppointmentRow {
  apiId: string;
  token: string;
  patientApiId: string;
  patientName: string;
  patientPhone: string;
  patientAge: number | null;
  patientSex: string;
  doctorApiId: string;
  doctorName: string;
  date: string;
  time: string;
  fee: number;
  paymentMode: string;
  paymentReference: string | null;
  paymentReceived: boolean;
  /** The OP invoice this visit was billed on, once billed. */
  invoiceId: string | null;
  /** Buttons the API offers for this row. */
  allowedActions: string[];
  status: AppointmentStatus;
  createdAtUtc: string;
  history: AppointmentHistoryLine[];
}

export type AppointmentPeriod = 'all' | 'today' | 'week' | 'month' | 'year' | 'custom';

export interface AppointmentListFilter {
  search: string;
  status: string;
  doctorId: string;
  period: AppointmentPeriod;
  from: string;
  to: string;
  page: number;
  pageSize: number;
  sortField: string;
  sortOrder: number;
}

export interface AppointmentListResponse {
  items: AppointmentRow[];
  totalCount: number;
  totalAll: number;
  periodCount: number;
  statusCounts: Record<string, number>;
  page: number;
  pageSize: number;
}

export interface BookAppointmentRequest {
  patientId: string;
  doctorId: string;
  appointmentDate: string;
  appointmentTime: string;
  consultationFee: number;
  paymentReceived: boolean;
  paymentMode: string;
  paymentReference?: string | null;
}

export interface RescheduleAppointmentRequest {
  appointmentDate: string;
  appointmentTime: string;
  doctorId: string;
  reason: string;
}

export function parseHistory(notes: string | null): AppointmentHistoryLine[] {
  return (notes || '')
    .split('\n')
    .filter(Boolean)
    .map(line => {
      const parts = line.split(' · ');
      return parts.length >= 2
        ? { when: parts[0], action: parts[1], details: parts.slice(2).join(' · ') }
        : { when: '', action: line, details: '' };
    });
}

export function appointmentFromDto(a: AppointmentDto): AppointmentRow {
  const known: AppointmentStatus[] = ['Booked', 'Checked in', 'In Consultation', 'Completed', 'Cancelled', 'No Show'];
  return {
    apiId: a.id,
    token: a.tokenNumber,
    patientApiId: a.patientId,
    patientName: a.patientName,
    patientPhone: a.patientPhone,
    patientAge: a.patientAge,
    patientSex: a.patientSex || '',
    doctorApiId: a.doctorId,
    doctorName: a.doctorName,
    date: a.appointmentDate,
    time: a.appointmentTime,
    fee: a.consultationFee,
    paymentMode: a.paymentMode,
    paymentReference: a.paymentReference ?? null,
    paymentReceived: a.paymentReceived,
    invoiceId: a.invoiceId ?? null,
    allowedActions: a.allowedActions ?? [],
    status: (known.includes(a.status as AppointmentStatus) ? a.status : 'Booked') as AppointmentStatus,
    createdAtUtc: a.createdAtUtc,
    history: parseHistory(a.notes),
  };
}

export interface AppointmentState {
  items: AppointmentRow[];
  totalRecords: number;
  totalAll: number;
  periodCount: number;
  statusCounts: Record<string, number>;
  loading: boolean;
  error: string | null;
  filters: AppointmentListFilter;

  current: AppointmentRow | null;
  currentLoading: boolean;
  currentError: string | null;

  saving: boolean;
  saveSuccess: boolean;
  saveError: string | null;
}

export const initialAppointmentFilters: AppointmentListFilter = {
  search: '',
  status: '',
  doctorId: '',
  period: 'all',
  from: '',
  to: '',
  page: 1,
  pageSize: 10,
  sortField: 'date',
  sortOrder: -1,
};

export const initialAppointmentState: AppointmentState = {
  items: [],
  totalRecords: 0,
  totalAll: 0,
  periodCount: 0,
  statusCounts: {},
  loading: false,
  error: null,
  filters: initialAppointmentFilters,
  current: null,
  currentLoading: false,
  currentError: null,
  saving: false,
  saveSuccess: false,
  saveError: null,
};
