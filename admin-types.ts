import type { Account, PublicOrder } from "./commerce";

export type Product = {
  id: string;
  type: "Storefront" | "PC component";
  name: string;
  title: string;
  brand: string;
  kind: string;
  specs: string;
  fields: [string, string][];
  description: string;
  price: number;
  originalPrice?: number | null;
  stock: number | null;
  condition: string;
  archived: boolean;
  image: string;
  thumbnail?: string;
  priceVariant?: string;
};
export type Order = PublicOrder & {
  id: string;
  couponId: string | null;
  accountId: string | null;
  customer: {
    name: string;
    email: string;
    phone: string;
    city: string;
    pin: string;
    address: string;
  };
  source: {
    channel: string;
    source: string;
    medium: string;
    campaign: string;
    referrer: string;
  };
  notes: string;
  adminNote: string;
  history: { status: string; at: string }[];
};
export type Coupon = {
  id: string;
  code: string;
  type: "Percent" | "Fixed";
  value: number;
  min: number;
  limit: number | null;
  active: boolean;
  starts: string;
  ends: string;
};
export type Data = {
  products: Product[];
  orders: Order[];
  accounts: Account[];
  coupons: Coupon[];
  customerNotes: Record<string, string>;
  statuses: Record<string, string[]>;
  shopKinds: string[];
  partKinds: string[];
};
export type Customer = {
  email: string;
  name: string;
  phone: string;
  account?: Account;
  orders: Order[];
  note: string;
};
export type Selection =
  | { type: "product"; value: Product }
  | { type: "order"; value: Order }
  | { type: "customer"; value: Customer }
  | { type: "coupon"; value: Coupon };
export type Save = (path: string, input: object) => Promise<void>;

export const blankProduct = (): Product => ({
  id: "",
  type: "Storefront",
  archived: false,
  name: "",
  title: "",
  brand: "",
  kind: "Laptops",
  specs: "",
  fields: [],
  description: "",
  price: 0,
  originalPrice: null,
  stock: 0,
  image: "",
  condition: "",
});
export const blankCoupon = (): Coupon => ({
  id: "",
  code: "",
  type: "Percent",
  value: 0,
  min: 0,
  limit: null,
  active: true,
  starts: "",
  ends: "",
});

export const dateKey = (date: Date) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
export const productStatus = (p: Product) =>
  p.archived ? "Archived" : p.stock === 0 ? "Out of stock" : "Active";
export const couponStatus = (coupon: Coupon, today: string) =>
  !coupon.active
    ? "Disabled"
    : coupon.ends && coupon.ends < today
      ? "Ended"
      : coupon.starts > today
        ? "Scheduled"
        : "Active";

export function customersOf(data: Data) {
  const rows = new Map<string, Customer>();
  for (const account of data.accounts) {
    rows.set(account.id, {
      email: account.email,
      name: account.name,
      phone: account.phone,
      account,
      orders: [],
      note:
        data.customerNotes[account.id] ||
        data.customerNotes[account.email] ||
        "",
    });
  }
  for (const order of data.orders) {
    const { email, name, phone } = order.customer;
    const key = order.accountId || email;
    const row = rows.get(key) || {
      email,
      name,
      phone,
      orders: [],
      note: data.customerNotes[key] || "",
    };
    row.orders.push(order);
    if (!row.phone) row.phone = phone;
    rows.set(key, row);
  }
  return [...rows.values()];
}
