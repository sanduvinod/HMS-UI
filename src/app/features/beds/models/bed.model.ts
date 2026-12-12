export type BedStatus = 'Available' | 'Occupied' | 'Cleaning required' | 'Out of service';
export const BED_STATUSES: BedStatus[] = ['Available', 'Occupied', 'Cleaning required', 'Out of service'];

export interface BedRow {
  apiId: string; number: string; wardId: string; ward: string; room: string; rate: number; cleaningCharge: number; status: BedStatus;
  patientName: string; patientId: string | null; admissionId: string | null; admissionNumber: string; createdAtUtc: string;
}

export interface BedDto {
  id: string; wardId: string; wardName: string; bedNumber: string; roomNumber?: string | null; dailyRate: number; cleaningCharge: number; status: string;
  currentPatientId?: string | null; currentPatientName?: string | null; currentAdmissionId?: string | null; currentAdmissionNumber?: string | null; createdAtUtc?: string;
}

export function bedFromDto(b: BedDto): BedRow {
  return {
    apiId: b.id, number: b.bedNumber, wardId: b.wardId, ward: b.wardName, room: b.roomNumber ?? '', rate: b.dailyRate, cleaningCharge: b.cleaningCharge ?? 0,
    status: (BED_STATUSES.includes(b.status as BedStatus) ? b.status : 'Out of service') as BedStatus,
    patientName: b.currentPatientName ?? '', patientId: b.currentPatientId ?? null, admissionId: b.currentAdmissionId ?? null,
    admissionNumber: b.currentAdmissionNumber ?? '', createdAtUtc: b.createdAtUtc ?? '',
  };
}

export interface WardRow { id: string; name: string; totalBeds: number; availableBeds: number }

export interface CreateBedForm { bedNumber: string; ward: string; roomNumber: string; dailyRate: number; cleaningCharge: number }

export interface BedListFilter { search: string; status: string; wardId: string; page: number; pageSize: number; sortField: string; sortOrder: number }

export interface BedListResponse { items: BedRow[]; totalCount: number; totalAll: number; statusCounts: Record<string, number>; page: number; pageSize: number }

export interface BedHistoryEntry { atUtc: string; by: string; action: string; changes: { field: string; from: string; to: string }[] }
export interface BedHistory { registeredAtUtc: string; registeredBy: string; entries: BedHistoryEntry[] }

export interface BedState {
  items: BedRow[]; totalRecords: number; totalAll: number; statusCounts: Record<string, number>;
  loading: boolean; error: string | null; filters: BedListFilter;
  wards: WardRow[];
  available: BedRow[]; availableLoading: boolean;
  saving: boolean;
  history: BedHistory | null; historyLoading: boolean; historyError: string | null;
}

export const initialBedFilters: BedListFilter = { search: '', status: '', wardId: '', page: 1, pageSize: 10, sortField: 'date', sortOrder: -1 };

export const initialBedState: BedState = {
  items: [], totalRecords: 0, totalAll: 0, statusCounts: {}, loading: false, error: null, filters: initialBedFilters, wards: [],
  available: [], availableLoading: false, saving: false, history: null, historyLoading: false, historyError: null,
};
