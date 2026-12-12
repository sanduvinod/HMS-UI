export type PmKind = 'medicines' | 'categories' | 'manufacturers' | 'suppliers';

export interface MedicineRow {
  id: string; medicineCode: string; name: string; genericName: string | null; form: string; unit: string; manufacturer: string | null;
  unitPrice: number; reorderLevel: number; stockQuantity: number; batchNumber: string | null; expiryDate: string | null; drugSchedule: string; isActive: boolean;
  majorCategoryId: string | null; minorCategoryId: string | null; manufacturerId: string | null;
  majorCategoryName: string | null; minorCategoryName: string | null;
  storageFloor: string | null; storageRack: string | null; storageBox: string | null; storageLabel: string;
}
export interface CategoryRow {
  id: string; name: string; parentCategoryId: string | null; parentName: string | null; level: 'Major' | 'Minor';
  description: string | null; isActive: boolean; minorCount: number; medicineCount: number;
}
export interface ManufacturerRow { id: string; name: string; contactPerson: string | null; phone: string | null; address: string | null; isActive: boolean; medicineCount: number }
export interface SupplierRow {
  id: string; name: string; contactPerson: string | null; phone: string | null; email: string | null; address: string | null;
  gstNumber: string | null; drugLicenceNumber: string | null; isActive: boolean;
}
export interface LookupOption { id: string; name: string; detail: string | null }

export interface PmFilter {
  search: string; status: '' | 'Active' | 'Inactive'; level: '' | 'Major' | 'Minor';
  majorId: string; minorId: string; manufacturerId: string; page: number; pageSize: number;
}
export const initialPmFilter: PmFilter = { search: '', status: '', level: '', majorId: '', minorId: '', manufacturerId: '', page: 1, pageSize: 10 };

export interface PmPage<T> { items: T[]; totalCount: number; totalAll: number; activeCount: number; noLocation: number; page: number; pageSize: number }

export interface PmSlice<T> {
  items: T[]; total: number; totalAll: number; activeCount: number; noLocation: number; loading: boolean; error: string | null; filters: PmFilter;
}
export interface PmState {
  medicines: PmSlice<MedicineRow>; categories: PmSlice<CategoryRow>; manufacturers: PmSlice<ManufacturerRow>; suppliers: PmSlice<SupplierRow>;
  saving: boolean;
}

const slice = <T>(): PmSlice<T> => ({ items: [], total: 0, totalAll: 0, activeCount: 0, noLocation: 0, loading: false, error: null, filters: { ...initialPmFilter } });
export const initialPmState: PmState = { medicines: slice(), categories: slice(), manufacturers: slice(), suppliers: slice(), saving: false };
