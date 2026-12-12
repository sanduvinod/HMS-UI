export const paise = (rupees: number) => Math.round(rupees * 100);

export const twoDecimals = (v: number) => Math.abs(v * 100 - Math.round(v * 100)) <= 0.000001;

export const localDayOf = (iso: string) => {
  const d = new Date(iso);
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
};

export const toLocalInput = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return localDayOf(iso) + 'T' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
};

export const DEFAULT_PAGE_SIZE = 50;

export interface ListQueryParams {
  page?: number;
  pageSize?: number;
  search?: string;
  from?: string;
  to?: string;
  date?: string;
  status?: string;
  [key: string]: string | number | boolean | undefined | null;
}

export interface PagedResult<T> {
  items: T[];
  totalCount: number;
  page: number;
  pageSize: number;
  isServerPaged: boolean;
}

export function recentDateWindow(days = 30): { from: string; to: string } {
  const end = new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - Math.max(0, days));
  const fmt = (d: Date) =>
    [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  return { from: fmt(start), to: fmt(end) };
}

export function buildQueryPath(basePath: string, params?: ListQueryParams): string {
  if (!params) return basePath;
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '') continue;
    qs.set(k, String(v));
  }
  const encoded = qs.toString();
  if (!encoded) return basePath;
  return basePath + (basePath.includes('?') ? '&' : '?') + encoded;
}

export function unwrapListResponse<T>(raw: unknown, page = 1, pageSize = DEFAULT_PAGE_SIZE): PagedResult<T> {
  if (Array.isArray(raw)) {
    return { items: raw as T[], totalCount: raw.length, page, pageSize, isServerPaged: false };
  }
  if (raw && typeof raw === 'object') {
    const obj = raw as { items?: unknown; data?: unknown; totalCount?: number; total?: number; page?: number; pageSize?: number };
    const list = Array.isArray(obj.items) ? (obj.items as T[]) : Array.isArray(obj.data) ? (obj.data as T[]) : [];
    const totalCount = typeof obj.totalCount === 'number' ? obj.totalCount : typeof obj.total === 'number' ? obj.total : list.length;
    return {
      items: list,
      totalCount,
      page: typeof obj.page === 'number' ? obj.page : page,
      pageSize: typeof obj.pageSize === 'number' ? obj.pageSize : pageSize,
      isServerPaged: true,
    };
  }
  return { items: [], totalCount: 0, page, pageSize, isServerPaged: false };
}

export class LazyStoreLoader<P = ListQueryParams> {
  private loaded = false;
  private inFlight: Promise<void> | null = null;

  constructor(
    onResetSignal: (cb: () => void) => void,
    private readonly fetcher: (params?: P) => Promise<void>,
    private readonly resetState: () => void,
  ) {
    onResetSignal(() => {
      this.loaded = false;
      this.inFlight = null;
      this.resetState();
    });
  }

  get isLoaded(): boolean {
    return this.loaded;
  }

  ensure(params?: P): Promise<void> {
    if (this.loaded) return Promise.resolve();
    if (this.inFlight) return this.inFlight;
    return this.load(params);
  }

  load(params?: P): Promise<void> {
    if (this.inFlight && params === undefined) return this.inFlight;
    const run = this.fetcher(params)
      .then(() => { this.loaded = true; })
      .finally(() => {
        if (this.inFlight === run) this.inFlight = null;
      });
    this.inFlight = run;
    return run;
  }
}
