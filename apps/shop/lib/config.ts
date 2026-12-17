export const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api').replace(/\/$/, '');
export const TENANT = process.env.NEXT_PUBLIC_SHOP_TENANT || 'demo';
export const BANK_INFO = process.env.NEXT_PUBLIC_SHOP_BANK || 'Vietcombank · 0123456789 · LONG THUY MART';
export const OPEN_HOURS = '06:00 – 22:00';
