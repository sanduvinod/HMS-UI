export interface DiscountAuthority {
  id: string;
  name: string;
  email: string | null;
  percentage: number;
  description: string | null;
  isActive: boolean;
}

export interface SaveDiscountAuthority {
  name: string;
  email: string | null;
  percentage: number;
  description: string | null;
  isActive: boolean;
}
