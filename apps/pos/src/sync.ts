/**
 * Hàng đợi đồng bộ — trái tim của chế độ offline.
 *
 * Nguyên tắc:
 *  1. Đơn LUÔN được ghi vào outbox (IndexedDB) trước, rồi mới gửi. Thu ngân không bao giờ chờ mạng.
 *  2. Gửi lại bao nhiêu lần cũng an toàn: server dùng `id` (UUID do POS sinh) làm khóa idempotent
 *     → 201 = đơn mới, 200 + duplicate = đơn đã có. Cả hai đều coi là "đã đồng bộ".
 *  3. Phân loại lỗi:
 *       - mất mạng / timeout / 5xx  → giữ "pending", thử lại với backoff lũy thừa.
 *       - 409 INSUFFICIENT_STOCK    → thu ngân đang xem đơn: hỏi "Vẫn bán?" → allowNegativeStock;
 *                                     đồng bộ nền: gửi lại với offline=true (đơn đã bán ngoài đời, phải ghi nhận).
 *       - 401                       → về màn đăng nhập, giữ nguyên outbox.
 *       - 4xx khác                  → "error", hiện ở danh sách Đơn lỗi (không xóa dữ liệu).
 *  4. Ca phải lên server trước đơn của ca đó (đơn tham chiếu shiftId).
 */
import { ApiError, NetworkError, get, onReachabilityChange, request } from './api';
import { catalogStore, refreshCatalog } from './catalog';
import {
  allShifts,
  db,
  deleteShift,
  getOutbox,
  openLocalShift,
  outboxByStatus,
  pruneOutbox,
  putOutbox,
  putShift,
  reassignShift,
  type LocalShift,
  type OutboxOrder,
} from './db';
import { syncStore, toast } from './store';
import type { CreateOrderResponse, ServerShift } from './types';
import { formatQty, toMilli } from './money';

interface SyncContext {
  storeId: string;
  deviceId: string;
}

export interface StockConfirmInfo {
  orderNo: string;
  productName: string;
  available: string;
  requested: string;
}

/**
 * Hỏi thu ngân khi server báo thiếu hàng. Trả về:
 *   true  → vẫn bán (gửi lại với allowNegativeStock)
 *   false → không bán (đơn chuyển sang "Đơn lỗi")
 *   null  → thu ngân đã chuyển sang đơn khác → xử lý như đồng bộ nền
 */
export type StockConfirmHandler = (info: StockConfirmInfo) => Promise<boolean | null>;

let ctx: SyncContext | null = null;
let stockConfirm: StockConfirmHandler | null = null;
let loopTimer: ReturnType<typeof setInterval> | null = null;
let catalogTimer: ReturnType<typeof setInterval> | null = null;
let running = false;
let rerun = false;
const inFlight = new Set<string>();
let detachReach: (() => void) | null = null;

const LOOP_MS = 5000;
const CATALOG_REFRESH_MS = 10 * 60_000;
const MAX_BACKOFF_MS = 5 * 60_000;

export function setStockConfirmHandler(fn: StockConfirmHandler | null) {
  stockConfirm = fn;
}

/** 2s, 4s, 8s, ... tối đa 5 phút, cộng ngẫu nhiên ±20% để nhiều quầy không dồn cùng lúc. */
function backoffMs(attempts: number): number {
  const base = Math.min(MAX_BACKOFF_MS, 2000 * 2 ** Math.max(0, attempts - 1));
  return Math.round(base * (0.8 + Math.random() * 0.4));
}

function isRetryable(e: unknown): boolean {
  return e instanceof NetworkError || (e instanceof ApiError && (e.status >= 500 || e.status === 408 || e.status === 429));
}

function bumpOutbox() {
  syncStore.set({ outboxRev: syncStore.get().outboxRev + 1 });
}
function bumpShift() {
  syncStore.set({ shiftRev: syncStore.get().shiftRev + 1 });
}

export async function refreshCounts() {
  const d = await db();
  const [pending, errors] = await Promise.all([
    d.countFromIndex('outbox', 'byStatus', 'pending'),
    d.countFromIndex('outbox', 'byStatus', 'error'),
  ]);
  syncStore.set({ pending, errors });
}

// ======================================================================= vòng đời

const onOnline = () => {
  syncStore.set({ online: true });
  void retryAllNow();
  if (ctx) void refreshCatalog(ctx.storeId);
};
const onOffline = () => syncStore.set({ online: false });

export function startSync(c: SyncContext) {
  stopSync();
  ctx = c;
  window.addEventListener('online', onOnline);
  window.addEventListener('offline', onOffline);
  detachReach = onReachabilityChange((reachable) => {
    if (syncStore.get().reachable !== reachable) syncStore.set({ reachable });
  });
  loopTimer = setInterval(() => void syncAll(), LOOP_MS);
  catalogTimer = setInterval(() => void refreshCatalog(c.storeId), CATALOG_REFRESH_MS);
  void pruneOutbox();
  void refreshCounts();
  void (async () => {
    await reconcileShift();
    await syncAll();
  })();
}

export function stopSync() {
  window.removeEventListener('online', onOnline);
  window.removeEventListener('offline', onOffline);
  if (loopTimer) clearInterval(loopTimer);
  if (catalogTimer) clearInterval(catalogTimer);
  detachReach?.();
  loopTimer = catalogTimer = null;
  detachReach = null;
  ctx = null;
}

/** Có mạng trở lại / người dùng bấm "Đồng bộ ngay": bỏ qua thời gian chờ backoff. */
export async function retryAllNow() {
  const rows = await outboxByStatus('pending');
  for (const r of rows) if (r.nextAttemptAt > Date.now()) await putOutbox({ ...r, nextAttemptAt: 0 });
  await syncAll();
}

/** Chạy một lượt đồng bộ: ca trước, đơn sau. Không chạy chồng lượt. */
export async function syncAll(): Promise<void> {
  if (!ctx) return;
  if (running) {
    rerun = true;
    return;
  }
  running = true;
  syncStore.set({ syncing: true });
  try {
    do {
      rerun = false;
      const shiftsOk = await syncShifts();
      if (shiftsOk !== 'auth') await syncDueOrders();
    } while (rerun && ctx);
  } finally {
    running = false;
    syncStore.set({ syncing: false });
    await refreshCounts();
  }
}

// ======================================================================= ca

/** Đối chiếu ca local với server khi mở app (có mạng). */
export async function reconcileShift(): Promise<void> {
  if (!ctx) return;
  const { storeId, deviceId } = ctx;
  let server: ServerShift | null;
  try {
    server = (await get<{ shift: ServerShift | null }>(`/stores/${storeId}/shifts/current?deviceId=${encodeURIComponent(deviceId)}`)).shift;
  } catch {
    return; // offline → dùng ca local
  }
  const local = await openLocalShift(storeId, deviceId);
  if (local && !local.synced) return; // ca mở offline — syncShifts sẽ đẩy lên (hoặc nhận ca server nếu 409)
  if (server && (!local || local.id !== server.id)) {
    if (local) await putShift({ ...local, status: 'closed' });
    await putShift(fromServer(server));
    bumpShift();
  } else if (!server && local) {
    // ca đã được chốt ở nơi khác (vd. máy khác cùng mã quầy)
    await putShift({ ...local, status: 'closed' });
    bumpShift();
  }
}

function fromServer(s: ServerShift): LocalShift {
  return {
    id: s.id,
    storeId: s.storeId,
    deviceId: s.deviceId,
    openingCash: s.openingCash,
    openedAt: s.openedAt,
    status: s.status,
    synced: true,
    lastError: null,
  };
}

/** Đẩy các ca mở offline lên server. POST /shifts idempotent theo id → gửi lại không sao. */
async function syncShifts(): Promise<'ok' | 'auth'> {
  const pending = (await allShifts()).filter((s) => !s.synced);
  for (const s of pending) {
    try {
      await request<ServerShift>(`/stores/${s.storeId}/shifts`, {
        method: 'POST',
        body: { id: s.id, deviceId: s.deviceId, openingCash: s.openingCash, openedAt: s.openedAt },
      });
      await putShift({ ...s, synced: true, lastError: null });
      bumpShift();
    } catch (e) {
      if (isRetryable(e)) return 'ok'; // mất mạng: thử lại lượt sau
      if (!(e instanceof ApiError)) throw e;
      if (e.status === 401) return 'auth';
      if (e.status === 409 && e.code === 'SHIFT_ALREADY_OPEN' && e.body?.shift) {
        await adoptServerShift(s, e.body.shift as ServerShift);
      } else {
        await putShift({ ...s, lastError: e.message });
        bumpShift();
      }
    }
  }
  return 'ok';
}

/**
 * Quầy đã có ca mở trên server (mở từ trước / máy khác cùng mã quầy) → dùng ca đó.
 * Các đơn chưa gửi của ca local được chuyển sang ca server rồi mới gửi.
 */
async function adoptServerShift(local: LocalShift, server: ServerShift) {
  await putShift(fromServer(server));
  await reassignShift(local.id, server.id);
  await deleteShift(local.id);
  toast('Quầy này đã có ca đang mở trên máy chủ — đã chuyển sang dùng ca đó.', 'warn', 8000);
  bumpShift();
  bumpOutbox();
}

// ======================================================================= đơn

async function syncDueOrders() {
  const now = Date.now();
  const shifts = new Map((await allShifts()).map((s) => [s.id, s]));
  const due = (await outboxByStatus('pending'))
    .filter((o) => o.nextAttemptAt <= now)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  for (const o of due) {
    const shift = shifts.get(o.shiftId);
    if (shift && !shift.synced) continue; // chờ ca lên server trước
    const r = await sendOrder(o.id, false);
    if (r === 'retry' || r === 'auth') break; // mất mạng / hết phiên: dừng lượt này
  }
}

export type SendResult = 'synced' | 'retry' | 'error' | 'auth' | 'skipped';

/** Tên sản phẩm để hỏi thu ngân (payload chỉ có productId). */
function productName(o: OutboxOrder, productId: string): string {
  const idx = o.payload.lines.findIndex((l) => l.productId === productId);
  return o.receipt.lines[idx]?.name ?? catalogStore.get().index.items.find((i) => i.id === productId)?.name ?? 'sản phẩm';
}

/**
 * Gửi một đơn. `interactive` = gọi ngay sau khi thanh toán (thu ngân có thể vẫn đang nhìn đơn).
 * Đọc lại bản ghi từ IndexedDB mỗi lần để luôn gửi payload mới nhất.
 */
export async function sendOrder(id: string, interactive: boolean): Promise<SendResult> {
  if (inFlight.has(id)) return 'skipped';
  inFlight.add(id);
  try {
    let o: OutboxOrder | undefined = await getOutbox(id);
    if (!o || o.status !== 'pending') return 'skipped';
    const shift = (await allShifts()).find((s) => s.id === o!.shiftId);
    if (shift && !shift.synced) return 'skipped';

    // Tối đa vài vòng gửi lại ngay (sau khi thêm allowNegativeStock / offline)
    for (let round = 0; round < 3; round++) {
      try {
        const { data }: { data: CreateOrderResponse } = await request<CreateOrderResponse>(`/stores/${o.storeId}/orders`, {
          method: 'POST',
          body: o.payload,
        });
        o = { ...o, status: 'synced', syncedAt: new Date().toISOString(), lastError: null, attempts: o.attempts + 1, stockWarnings: data.stockWarnings };
        await putOutbox(o);
        if (!data.duplicate && data.stockWarnings?.length) {
          const names = data.stockWarnings.map((w) => `${productName(o!, w.productId)} (tồn ${formatQty(toMilli(w.quantity))})`);
          toast(`Đơn ${o.payload.orderNo}: tồn kho âm — ${names.join(', ')}. Báo quản lý kiểm kho.`, 'warn', 8000);
        }
        return 'synced';
      } catch (e) {
        if (isRetryable(e)) {
          // Lần gửi ĐẦU TIÊN thất bại vì mạng → đơn coi như bán offline (server sẽ luôn ghi nhận).
          const firstNetworkFail = o.attempts === 0 && e instanceof NetworkError;
          const attempts = o.attempts + 1;
          o = {
            ...o,
            payload: firstNetworkFail ? { ...o.payload, offline: true } : o.payload,
            attempts,
            nextAttemptAt: Date.now() + backoffMs(attempts),
            lastError: (e as Error).message,
          };
          await putOutbox(o);
          return 'retry';
        }
        if (!(e instanceof ApiError)) throw e;
        if (e.status === 401) return 'auth'; // giữ pending, đăng nhập lại sẽ gửi tiếp

        if (e.status === 409 && e.code === 'INSUFFICIENT_STOCK') {
          const info: StockConfirmInfo = {
            orderNo: o.payload.orderNo,
            productName: productName(o, e.body.productId),
            available: String(e.body.available),
            requested: String(e.body.requested),
          };
          const answer = interactive && stockConfirm ? await stockConfirm(info) : null;
          if (answer === true) {
            o = { ...o, payload: { ...o.payload, allowNegativeStock: true } };
            await putOutbox(o);
            continue;
          }
          if (answer === false) {
            o = { ...o, status: 'error', attempts: o.attempts + 1, lastError: `Thu ngân không bán: thiếu ${info.productName} (còn ${info.available})` };
            await putOutbox(o);
            return 'error';
          }
          if (!o.payload.offline) {
            // đồng bộ nền: hàng đã giao cho khách → ghi nhận như đơn offline (tồn âm = cảnh báo lệch kho)
            o = { ...o, payload: { ...o.payload, offline: true } };
            await putOutbox(o);
            continue;
          }
        }

        // Ca đã bị chốt (ở máy khác) trong khi đơn còn nằm trong hàng đợi → đơn offline vẫn được nhận.
        if (e.status === 409 && !o.payload.offline && /ca đã chốt/i.test(e.message)) {
          o = { ...o, payload: { ...o.payload, offline: true } };
          await putOutbox(o);
          continue;
        }

        // 4xx khác: dữ liệu sai — không retry tự động, giữ lại để xử lý tay.
        o = { ...o, status: 'error', attempts: o.attempts + 1, lastError: e.message };
        await putOutbox(o);
        toast(`Đơn ${o.payload.orderNo} lỗi: ${e.message}`, 'error', 8000);
        return 'error';
      }
    }
    return 'retry';
  } finally {
    inFlight.delete(id);
    bumpOutbox();
    void refreshCounts();
  }
}

/** Thao tác tay ở danh sách "Đơn lỗi". */
export async function resendErrored(id: string, opts: { allowNegativeStock?: boolean } = {}) {
  const o = await getOutbox(id);
  if (!o) return;
  await putOutbox({
    ...o,
    status: 'pending',
    nextAttemptAt: 0,
    lastError: null,
    payload: opts.allowNegativeStock ? { ...o.payload, allowNegativeStock: true, offline: true } : o.payload,
  });
  bumpOutbox();
  await sendOrder(id, false);
}

export async function dismissErrored(id: string) {
  const o = await getOutbox(id);
  if (!o) return;
  await putOutbox({ ...o, status: 'dismissed' });
  bumpOutbox();
  await refreshCounts();
}
