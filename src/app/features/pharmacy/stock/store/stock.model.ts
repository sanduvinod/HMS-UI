export type StockStatus = 'In stock' | 'Low stock' | 'Expiring soon' | 'Expired' | 'Out of stock';

export interface StockRow {
  id: string; medicineId: string; medicineName: string; medicineCode: string; genericName: string | null; form: string; unit: string; reorderLevel: number;
  batchNumber: string; expiryDate: string; quantity: number; receivedQuantity: number; rate: number; category: string; supplier: string | null; invoiceReference: string | null;
  receivedAtUtc: string; manufacturer: string | null; majorCategoryName: string | null; minorCategoryName: string | null; storageLabel: string; status: StockStatus;
}

export interface StockFilter { search: string; status: '' | StockStatus; page: number; pageSize: number }
export const initialStockFilter: StockFilter = { search: '', status: '', page: 1, pageSize: 10 };

export interface StockPage { items: StockRow[]; totalCount: number; totalAll: number; statusCounts: Record<string, number>; page: number; pageSize: number }

export interface ReceiveRequest {
  medicineId: string; supplierId: string; invoiceReference: string | null; batchNumber: string; expiryDate: string; quantity: number; rate: number;
}

export interface StockState {
  items: StockRow[]; total: number; totalAll: number; statusCounts: Record<string, number>; loading: boolean; error: string | null; filters: StockFilter;
  recent: StockRow[]; receiving: boolean;
}
export const initialStockState: StockState = {
  items: [], total: 0, totalAll: 0, statusCounts: {}, loading: false, error: null, filters: { ...initialStockFilter }, recent: [], receiving: false,
};
