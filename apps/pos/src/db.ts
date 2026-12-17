/**
 * IndexedDB của POS — nơi giữ mọi thứ cần sống sót khi mất mạng / tắt trình duyệt:
 *  - catalog: danh mục + giá theo cửa hàng (tra mã vạch offline)
 *  - outbox:  đơn đã bán, chờ / đã đồng bộ (KHÔNG BAO GIỜ xóa đơn chưa đồng bộ)
 *  - shifts:  ca mở trên máy này (có thể mở khi offline, đồng bộ sau)
 *  - meta:    bộ đếm số đơn theo quầy/ngày, ...
 */
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { CatalogItem, OrderPayload, ReceiptData, StockWarning } from './types';

export interface CatalogCache {
  storeId: string;
  version: string;
  generatedAt: string;
  /** Lúc tải về thành công (giờ máy POS) */
  syncedAt: string;
  items: CatalogItem[];
}

export type OutboxStatus = 'pending' | 'synced' | 'error' | 'dismissed';

export interface OutboxOrder {
  id: string; // = payload.id (khóa idempotent)
  storeId: string;
  shiftId: string;
  payload: OrderPayload;
  receipt: ReceiptData;
  status: OutboxStatus;
  attempts: number;
  /** epoch ms — lần thử kế tiếp (backoff) */
  nextAttemptAt: number;
  lastError: string | null;
  createdAt: string;
  syncedAt: string | null;
  stockWarnings?: StockWarning[];
}

export interface LocalShift {
  id: string; // uuid do POS sinh — gửi lên server làm khóa idempotent
  storeId: string;
  deviceId: string;
  openingCash: number;
  openedAt: string;
  status: 'open' | 'closed';
  /** Server đã ghi nhận ca này chưa */
  synced: boolean;
  lastError: string | null;
}

interface PosDB extends DBSchema {
  catalog: { key: string; value: CatalogCache };
  outbox: { key: string; value: OutboxOrder; indexes: { byStatus: OutboxStatus; byShift: string } };
  shifts: { key: string; value: LocalShift };
  meta: { key: string; value: number | string };
}

let dbPromise: Promise<IDBPDatabase<PosDB>> | null = null;

export function db(): Promise<IDBPDatabase<PosDB>> {
  if (!dbPromise) {
    dbPromise = openDB<PosDB>('pos', 1, {
      upgrade(d) {
        d.createObjectStore('catalog', { keyPath: 'storeId' });
        const outbox = d.createObjectStore('outbox', { keyPath: 'id' });
        outbox.createIndex('byStatus', 'status');
        outbox.createIndex('byShift', 'shiftId');
        d.createObjectStore('shifts', { keyPath: 'id' });
        d.createObjectStore('meta');
      },
    });
  }
  return dbPromise;
}

// ---------- Catalog
export async function loadCatalogCache(storeId: string) {
  return (await db()).get('catalog', storeId);
}
export async function saveCatalogCache(c: CatalogCache) {
  await (await db()).put('catalog', c);
}

// ---------- Outbox
export async function putOutbox(o: OutboxOrder) {
  await (await db()).put('outbox', o);
}
export async function getOutbox(id: string) {
  return (await db()).get('outbox', id);
}
export async function outboxByStatus(status: OutboxStatus) {
  return (await db()).getAllFromIndex('outbox', 'byStatus', status);
}
export async function outboxByShift(shiftId: string) {
  return (await db()).getAllFromIndex('outbox', 'byShift', shiftId);
}

/**
 * Ca local bị thay bằng ca server (409 SHIFT_ALREADY_OPEN): chuyển các đơn CHƯA gửi thành công
 * sang ca mới. An toàn vì server chưa từng ghi nhận các đơn này (đơn đã synced thì không đụng).
 */
export async function reassignShift(fromShiftId: string, toShiftId: string) {
  const tx = (await db()).transaction('outbox', 'readwrite');
  const rows = await tx.store.index('byShift').getAll(fromShiftId);
  for (const o of rows) {
    if (o.status === 'synced') continue;
    await tx.store.put({ ...o, shiftId: toShiftId, payload: { ...o.payload, shiftId: toShiftId } });
  }
  await tx.done;
}

/** Dọn đơn đã đồng bộ quá 30 ngày (đơn chưa đồng bộ / lỗi giữ mãi). */
export async function pruneOutbox() {
  const cutoff = Date.now() - 30 * 86400_000;
  const tx = (await db()).transaction('outbox', 'readwrite');
  const rows = await tx.store.index('byStatus').getAll('synced');
  for (const o of rows) if (o.syncedAt && Date.parse(o.syncedAt) < cutoff) await tx.store.delete(o.id);
  await tx.done;
}

// ---------- Shifts
export async function putShift(s: LocalShift) {
  await (await db()).put('shifts', s);
}
export async function deleteShift(id: string) {
  await (await db()).delete('shifts', id);
}
export async function getShift(id: string) {
  return (await db()).get('shifts', id);
}
export async function allShifts() {
  return (await db()).getAll('shifts');
}
export async function openLocalShift(storeId: string, deviceId: string) {
  return (await allShifts()).find((s) => s.status === 'open' && s.storeId === storeId && s.deviceId === deviceId);
}

// ---------- Số đơn theo quầy / ngày
/**
 * Tăng bộ đếm trong một transaction để 2 lần thanh toán liên tiếp không bao giờ trùng số.
 * Khóa: seq:<deviceId>:<YYYYMMDD>.
 */
export async function nextOrderSeq(deviceId: string, ymd: string): Promise<number> {
  const tx = (await db()).transaction('meta', 'readwrite');
  const key = `seq:${deviceId}:${ymd}`;
  const cur = Number((await tx.store.get(key)) ?? 0);
  const next = cur + 1;
  await tx.store.put(next, key);
  await tx.done;
  return next;
}
