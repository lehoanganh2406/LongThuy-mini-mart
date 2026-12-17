/** Ca bán: mở được khi offline (UUID do POS sinh, đồng bộ sau), chốt ca cần online + đã đồng bộ hết đơn. */
import { get, post } from './api';
import { outboxByShift, putShift, type LocalShift } from './db';
import { isoWithOffset } from './orders';
import { syncStore } from './store';
import { syncAll } from './sync';
import type { ShiftSummary } from './types';

export async function openShift(storeId: string, deviceId: string, openingCash: number): Promise<LocalShift> {
  const shift: LocalShift = {
    id: crypto.randomUUID(),
    storeId,
    deviceId,
    openingCash,
    openedAt: isoWithOffset(new Date()),
    status: 'open',
    synced: false,
    lastError: null,
  };
  await putShift(shift);
  syncStore.set({ shiftRev: syncStore.get().shiftRev + 1 });
  void syncAll(); // đẩy lên ngay nếu có mạng; 409 SHIFT_ALREADY_OPEN → nhận ca của server
  return shift;
}

/** Lý do chưa chốt được ca (null = chốt được). */
export async function closeBlocker(shift: LocalShift): Promise<string | null> {
  if (!navigator.onLine) return 'Đang mất mạng — cần có mạng để chốt ca.';
  if (!shift.synced) {
    return shift.lastError ? `Ca chưa lên được máy chủ: ${shift.lastError}` : 'Ca chưa được đồng bộ lên máy chủ — vui lòng chờ.';
  }
  const orders = await outboxByShift(shift.id);
  const pending = orders.filter((o) => o.status === 'pending').length;
  const errors = orders.filter((o) => o.status === 'error').length;
  if (pending) return `Còn ${pending} đơn chưa đồng bộ — chờ đồng bộ xong để tiền két khớp với máy chủ.`;
  if (errors) return `Có ${errors} đơn lỗi chưa xử lý — mở "Đơn lỗi" để gửi lại hoặc đánh dấu đã xử lý.`;
  return null;
}

export function shiftSummary(shiftId: string) {
  return get<ShiftSummary>(`/shifts/${shiftId}/summary`);
}

export async function closeShift(shift: LocalShift, countedCash: number, note?: string): Promise<ShiftSummary> {
  const result = await post<ShiftSummary>(`/shifts/${shift.id}/close`, { countedCash, note: note || undefined });
  await putShift({ ...shift, status: 'closed' });
  syncStore.set({ shiftRev: syncStore.get().shiftRev + 1 });
  return result;
}
