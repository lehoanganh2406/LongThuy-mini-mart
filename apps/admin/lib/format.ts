const moneyFmt = new Intl.NumberFormat('vi-VN');
const qtyFmt = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 3 });
const TZ = 'Asia/Ho_Chi_Minh';

/** 360000 → "360.000đ" */
export function formatMoney(n: number | string | null | undefined): string {
  if (n === null || n === undefined || n === '') return '—';
  return `${moneyFmt.format(Math.round(Number(n)))}đ`;
}

/** "48.000" (chuỗi từ API) → "48"; "5.500" → "5,5" */
export function formatQty(q: number | string | null | undefined): string {
  if (q === null || q === undefined || q === '') return '—';
  return qtyFmt.format(Number(q));
}

/** Ngày dạng YYYY-MM-DD (không múi giờ) hoặc ISO → "17/12/2026" */
export function formatDate(d: string | null | undefined): string {
  if (!d) return '—';
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
    const [y, m, day] = d.split('-');
    return `${day}/${m}/${y}`;
  }
  return new Date(d).toLocaleDateString('vi-VN', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function formatDateTime(d: string | null | undefined): string {
  if (!d) return '—';
  return new Date(d).toLocaleString('vi-VN', {
    timeZone: TZ,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Ngày hôm nay theo giờ Việt Nam, dạng YYYY-MM-DD */
export function todayVN(): string {
  return new Date().toLocaleDateString('sv-SE', { timeZone: TZ });
}

/** Cộng/trừ ngày cho chuỗi YYYY-MM-DD */
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Danh sách ngày [from, to] bao gồm cả hai đầu */
export function dayRange(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to && out.length < 400; d = addDays(d, 1)) out.push(d);
  return out;
}

/** Đầu ngày theo giờ VN dạng ISO có offset, dùng cho query from/to datetime */
export function startOfDayVN(day: string): string {
  return `${day}T00:00:00+07:00`;
}

export const PAYMENT_LABELS: Record<string, string> = {
  cash: 'Tiền mặt',
  bank_transfer: 'Chuyển khoản',
  card: 'Thẻ',
  ewallet: 'Ví điện tử',
};

export const ROLE_LABELS: Record<string, string> = {
  owner: 'Chủ cửa hàng',
  manager: 'Quản lý',
  cashier: 'Thu ngân',
  stock_keeper: 'Thủ kho',
};

export const MOVEMENT_LABELS: Record<string, string> = {
  purchase_receipt: 'Nhập hàng',
  supplier_return: 'Trả NCC',
  sale: 'Bán hàng',
  sale_return: 'Hoàn kho (hủy đơn/trả hàng)',
  adjustment: 'Điều chỉnh',
  stock_count: 'Kiểm kê',
  write_off: 'Hủy hàng',
  transfer_out: 'Chuyển kho đi',
  transfer_in: 'Chuyển kho đến',
};

/** Parse số từ ô nhập (chấp nhận dấu phẩy thập phân). NaN nếu rỗng/sai. */
export function parseNum(s: string): number {
  if (s.trim() === '') return NaN;
  return Number(s.replace(/\s/g, '').replace(',', '.'));
}
