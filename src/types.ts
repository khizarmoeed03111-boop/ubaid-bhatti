import { Timestamp } from 'firebase/firestore';

export type MenuCategory = 'Hot Coffee' | 'Iced Coffee' | 'Tea & Matcha' | 'Bakery';

export type DrinkSize = 'Regular' | 'Large';
export type MilkOption = 'Whole Milk' | 'Oat Milk' | 'Almond Milk' | 'No Milk';
export type FulfillmentType = 'delivery' | 'pickup';
export type PaymentMethod = 'cash_on_delivery' | 'pay_at_counter';
export type OrderStatus =
  | 'pending'
  | 'preparing'
  | 'out_for_delivery'
  | 'ready_for_pickup'
  | 'completed'
  | 'cancelled';

export interface MenuItem {
  id: string;
  name: string;
  category: MenuCategory;
  description: string;
  price: number;
  imageUrl: string;
  available: boolean;
  featured: boolean;
  prepMinutes: number;
  calories: number;
  sortOrder: number;
  updatedAt?: Timestamp;
}

export interface CartItem {
  cartKey: string;
  menuItemId: string;
  name: string;
  category: MenuCategory;
  imageUrl: string;
  size: DrinkSize;
  milk: MilkOption;
  extraShot: boolean;
  unitPrice: number;
  quantity: number;
  notes: string;
}

export interface OrderLineItem {
  menuItemId: string;
  name: string;
  size: string;
  milk: string;
  extraShot: boolean;
  price: number;
  quantity: number;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  fulfillmentType: FulfillmentType;
  deliveryAddress: string;
  deliveryNotes: string;
  paymentMethod: PaymentMethod;
  items: OrderLineItem[];
  itemsSummary: string;
  subtotal: number;
  deliveryFee: number;
  total: number;
  status: OrderStatus;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface StoreSettings {
  deliveryFee: number;
  freeDeliveryThreshold: number;
  etaMinutes: number;
  acceptingOrders: boolean;
  address: string;
  hoursLabel: string;
  phone: string;
  updatedAt?: Timestamp;
}

export type ActiveView = 'menu' | 'delivery' | 'orders' | 'manage';
