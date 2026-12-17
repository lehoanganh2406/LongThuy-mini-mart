import { TENANT } from './config';
import { load, save } from './storage';

export interface SavedCustomer {
  name: string;
  phone: string;
  address: string;
}

export interface RecentOrder {
  code: string;
  phone: string;
  total: number;
  createdAt: string;
}

const CUSTOMER_KEY = `shop:${TENANT}:customer`;
const ORDERS_KEY = `shop:${TENANT}:orders`;

export const loadCustomer = () => load<SavedCustomer>(CUSTOMER_KEY, { name: '', phone: '', address: '' });
export const saveCustomer = (c: SavedCustomer) => save(CUSTOMER_KEY, c);

export const loadRecentOrders = () => {
  const list = load<RecentOrder[]>(ORDERS_KEY, []);
  return Array.isArray(list) ? list : [];
};
export const rememberOrder = (o: RecentOrder) =>
  save(ORDERS_KEY, [o, ...loadRecentOrders().filter((x) => x.code !== o.code)].slice(0, 10));
