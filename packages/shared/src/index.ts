import { z } from 'zod';

export interface ApiError {
  error: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  user: {
    id: string;
    email: string;
    name: string;
    roles: string[];
  };
}

export type TrackingType = 'INDIVIDUAL_ASSET' | 'QUANTITY_STOCK';

export interface InventoryItem {
  id: string;
  name: string;
  category: string;
  subcategory: string | null;
  tracking_type: TrackingType;
  quantity_mode: string | null;
  quantity: string | number | null;
  quantity_unit: string | null;
  pieces_per_package: string | number | null;
  original_quantity_description: string | null;
  legacy_code: string | null;
  current_inventory_code: string | null;
  status: string;
  estimated_value: string | number | null;
  currency: string;
  created_at: string;
  updated_at: string;
  department_id: string | null;
  description: string | null;
  barcode: string | null;
  serial_number: string | null;
  acquisition_type: string | null;
  giver: string | null;
  acquisition_date: string | null;
  purchase_cost: string | number | null;
  current_value: string | number | null;
  condition: string | null;
  physical_location: string | null;
  responsible_person: string | null;
  maintenance_status: string;
  years_in_service: string | number | null;
}

export interface Department {
  id: string;
  code: string;
  name: string;
  description: string | null;
  active: boolean;
  archived_at: string | null;
}

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters'),
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

export const googleAuthSchema = z.object({
  idToken: z.string().min(1, 'Google ID token is required'),
});

export const inventorySchema = z.object({
  name: z.string().min(1),
  category: z.string().min(1),
  subcategory: z.string().optional().nullable(),
  tracking_type: z.enum(['INDIVIDUAL_ASSET', 'QUANTITY_STOCK']),
  quantity_mode: z.string().optional().nullable(),
  quantity: z.coerce.number().optional().nullable(),
  quantity_unit: z.string().optional().nullable(),
  pieces_per_package: z.coerce.number().optional().nullable(),
  original_quantity_description: z.string().optional().nullable(),
  legacy_code: z.string().optional().nullable(),
  current_inventory_code: z.string().optional().nullable(),
  estimated_value: z.coerce.number().optional().nullable(),
  currency: z.string().optional().default('ETB'),
  department_id: z.string().uuid().optional().nullable(),
  description: z.string().optional().nullable(),
  barcode: z.string().optional().nullable(),
  serial_number: z.string().optional().nullable(),
  acquisition_type: z.string().optional().nullable(),
  giver: z.string().optional().nullable(),
  acquisition_date: z.string().optional().nullable(),
  purchase_cost: z.coerce.number().optional().nullable(),
  current_value: z.coerce.number().optional().nullable(),
  condition: z.string().optional().nullable(),
  physical_location: z.string().optional().nullable(),
  responsible_person: z.string().optional().nullable(),
  maintenance_status: z.string().optional().default('NONE'),
  years_in_service: z.coerce.number().optional().nullable(),
});

export type InventoryInput = z.infer<typeof inventorySchema>;
