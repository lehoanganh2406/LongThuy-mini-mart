/** Lập đơn từ giỏ hàng → ghi outbox → gửi nền. Không có await mạng nào trên đường thanh toán. */
import { cartTotals, lineTotal, type CartLine } from './cart';
import { nextOrderSeq, putOutbox, type OutboxOrder } from './db';
import { milliToNumber, toMilli } from './money';
import { refreshCounts, sendOrder } from './sync';
import type { OrderPayload, PaymentPayload, ReceiptData } from './types';

const pad = (n: number, w = 2) => String(Math.abs(n)).padStart(w, '0');

/** "20261217" theo giờ máy POS */
export function ymd(d: Date): string {
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
}

/** ISO kèm múi giờ máy POS: "2026-12-17T09:30:00+07:00" (server yêu cầu có offset). */
export function isoWithOffset(d: Date): string {
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-';
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` +
    `${sign}${pad(Math.floor(Math.abs(off) / 60))}:${pad(Math.abs(off) % 60)}`
  );
}

export interface CheckoutInput {
  storeId: string;
  storeName: string;
  shiftId: string;
  deviceId: string;
  cashierName: string;
  lines: CartLine[];
  orderDiscount: number;
  payments: PaymentPayload[];
}

/**
 * Hàm thuần: giỏ hàng + thanh toán → body API (đúng docs/api.md) + dữ liệu in.
 * `online` = navigator.onLine lúc bấm thanh toán.
 */
export function buildOrder(input: CheckoutInput, seq: number, now: Date, online: boolean): { payload: OrderPayload; receipt: ReceiptData } {
  const totals = cartTotals(input.lines, input.orderDiscount);
  const paid = input.payments.reduce((s, p) => s + p.amount, 0);
  if (paid !== totals.total) throw new Error('Tổng thanh toán không khớp tổng đơn');

  const id = crypto.randomUUID();
  const orderNo = `${input.deviceId}-${ymd(now)}-${pad(seq, 4)}`;

  const payload: OrderPayload = {
    id,
    shiftId: input.shiftId,
    deviceId: input.deviceId,
    orderNo,
    soldAt: isoWithOffset(now),
    lines: input.lines.map((l) => ({
      productId: l.productId,
      barcodeId: l.barcodeId,
      unitName: l.unitName,
      unitFactor: milliToNumber(toMilli(l.unitFactor)),
      quantity: milliToNumber(l.qtyMilli),
      unitPrice: l.unitPrice,
      discount: l.discount,
    })),
    discountTotal: totals.orderDiscount,
    payments: input.payments,
    buyer: null,
    // Tạo lúc mất mạng → server luôn ghi nhận (không chặn vì thiếu tồn / ca đã chốt)
    offline: !online,
    allowNegativeStock: false,
  };

  const change = input.payments
    .filter((p) => p.method === 'cash')
    .reduce((s, p) => s + (p.tendered != null ? p.tendered - p.amount : 0), 0);

  const receipt: ReceiptData = {
    orderId: id,
    storeName: input.storeName,
    orderNo,
    soldAt: payload.soldAt,
    cashierName: input.cashierName,
    deviceId: input.deviceId,
    lines: input.lines.map((l) => ({
      name: l.name,
      unitName: l.unitName,
      qtyMilli: l.qtyMilli,
      unitPrice: l.unitPrice,
      discount: l.discount,
      total: lineTotal(l),
    })),
    subtotal: totals.subtotal,
    discountTotal: totals.orderDiscount,
    total: totals.total,
    payments: input.payments,
    change,
  };
  return { payload, receipt };
}

export async function checkout(input: CheckoutInput): Promise<OutboxOrder> {
  const now = new Date();
  const seq = await nextOrderSeq(input.deviceId, ymd(now));
  const { payload, receipt } = buildOrder(input, seq, now, navigator.onLine);
  const id = payload.id;

  const record: OutboxOrder = {
    id,
    storeId: input.storeId,
    shiftId: input.shiftId,
    payload,
    receipt,
    status: 'pending',
    attempts: 0,
    nextAttemptAt: 0,
    lastError: null,
    createdAt: now.toISOString(),
    syncedAt: null,
  };
  await putOutbox(record); // ← từ đây đơn đã an toàn, kể cả khi tắt trình duyệt
  void refreshCounts();
  // Gửi nền ngay, KHÔNG await: thu ngân in hóa đơn và bán đơn tiếp theo.
  void sendOrder(id, true);
  return record;
}
