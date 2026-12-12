export type HkStatus = 'Open' | 'In progress' | 'Awaiting review' | 'Approved';
export const HK_STATUSES: HkStatus[] = ['Open', 'In progress', 'Awaiting review', 'Approved'];
export const HK_KINDS = ['Routine cleaning', 'Discharge cleaning', 'Spill cleanup'];
export const HK_PRIORITIES = ['Normal', 'High'];
export const HK_COMMON_AREAS = ['Reception', 'Pharmacy', 'OPD corridor', 'Operation theatre', 'ICU', 'Washroom', 'Waiting area'];

export interface HkPhoto { name: string; contentType: string }

export interface HkTask {
  id: string; number: string; area: string; kind: string; priority: string; assigneeId: string | null; assignee: string; status: HkStatus;
  checklist: string[]; checks: boolean[]; before: HkPhoto | null; after: HkPhoto | null;
  bedNumber: string; cleaningCycle: number | null; history: string[]; createdAtUtc: string;
}

export interface HkTaskDto {
  id: string; taskNumber: string; area: string; kind: string; priority: string; assigneeEmployeeId?: string | null; assigneeName?: string | null; status: string;
  checklist?: string[]; checks?: boolean[]; before?: HkPhoto | null; after?: HkPhoto | null;
  bedNumber?: string | null; cleaningCycle?: number | null; history?: string[]; createdAtUtc?: string;
}

export function hkFromDto(d: HkTaskDto): HkTask {
  return {
    id: d.id, number: d.taskNumber, area: d.area, kind: d.kind, priority: d.priority, assigneeId: d.assigneeEmployeeId ?? null, assignee: d.assigneeName ?? '',
    status: (HK_STATUSES.includes(d.status as HkStatus) ? d.status : 'Open') as HkStatus,
    checklist: d.checklist ?? [], checks: d.checks ?? [], before: d.before ?? null, after: d.after ?? null,
    bedNumber: d.bedNumber ?? '', cleaningCycle: d.cleaningCycle ?? null, history: d.history ?? [], createdAtUtc: d.createdAtUtc ?? '',
  };
}

export interface HkStaff { id: string; code: string; name: string }

export interface HkFilter { search: string; status: string; priority: string; kind: string; assigneeId: string; page: number; pageSize: number; sortField: string; sortOrder: number }

export interface HkListResponse { items: HkTask[]; totalCount: number; totalAll: number; statusCounts: Record<string, number>; highPending: number; page: number; pageSize: number }

export interface CreateHkForm { area: string; kind: string; priority: string; assigneeId: string | null }

export interface HkState {
  items: HkTask[]; totalRecords: number; totalAll: number; statusCounts: Record<string, number>; highPending: number;
  loading: boolean; error: string | null; filters: HkFilter; staff: HkStaff[];
  selected: HkTask | null; saving: boolean;
}

export const initialHkFilters: HkFilter = { search: '', status: '', priority: '', kind: '', assigneeId: '', page: 1, pageSize: 10, sortField: 'date', sortOrder: -1 };

export const initialHkState: HkState = {
  items: [], totalRecords: 0, totalAll: 0, statusCounts: {}, highPending: 0, loading: false, error: null, filters: initialHkFilters, staff: [], selected: null, saving: false,
};

export function hkTimeline(lines: string[]): { when: string; text: string }[] {
  return lines.map(l => {
    const i = l.indexOf(' · ');
    return i > 0 && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(l.slice(0, i)) ? { when: l.slice(0, i), text: l.slice(i + 3) } : { when: '', text: l };
  }).reverse();
}
