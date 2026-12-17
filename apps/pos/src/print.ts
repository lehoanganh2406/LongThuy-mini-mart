/** In hóa đơn bán lẻ bằng window.print() — nội dung nằm trong <ReceiptPrint/>, chỉ hiện khi in. */
import { get } from './api';
import { getOutbox, type OutboxOrder } from './db';
import { createStore } from './store';
import type { Invoice, ReceiptData } from './types';

export const printStore = createStore<{ receipt: ReceiptData | null; invoiceLine: string; nonce: number }>({
  receipt: null,
  invoiceLine: '',
  nonce: 0,
});

const PENDING = 'HĐĐT: chờ phát hành';

/**
 * Dòng hóa đơn điện tử: chỉ hỏi server khi đơn đã đồng bộ và đang có mạng (timeout ngắn
 * để không giữ thu ngân); còn lại in "chờ phát hành" — khách tra cứu sau.
 */
async function invoiceLine(o: OutboxOrder): Promise<string> {
  if (o.status !== 'synced' || !navigator.onLine) return PENDING;
  try {
    const invoices = await get<Invoice[]>(`/orders/${o.id}/invoices`, 2500);
    const inv = invoices.find((i) => i.lookupCode) ?? invoices[0];
    if (inv?.lookupCode) {
      return `HĐĐT: mã tra cứu ${inv.lookupCode}${inv.lookupUrl ? ` tại ${inv.lookupUrl}` : ''}`;
    }
  } catch {
    /* không có mạng / lỗi → in chờ phát hành */
  }
  return PENDING;
}

function doPrint(receipt: ReceiptData, line: string) {
  printStore.set({ receipt, invoiceLine: line, nonce: printStore.get().nonce + 1 });
  // chờ React vẽ xong nội dung in rồi mới mở hộp thoại in
  requestAnimationFrame(() => setTimeout(() => window.print(), 50));
}

/** In ngay sau thanh toán — không gọi mạng (đơn chưa kịp đồng bộ). */
export function printNew(o: OutboxOrder) {
  doPrint(o.receipt, PENDING);
}

/** In lại: đọc bản mới nhất trong outbox (có thể đã đồng bộ → có mã tra cứu). */
export async function reprint(orderId: string): Promise<boolean> {
  const o = await getOutbox(orderId);
  if (!o) return false;
  doPrint(o.receipt, await invoiceLine(o));
  return true;
}
