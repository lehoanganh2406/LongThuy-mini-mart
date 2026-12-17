/** 22000 → "22.000đ" (tự định dạng để không phụ thuộc ICU của trình duyệt). */
export function money(n: number): string {
  const v = Math.round(Number(n) || 0);
  const s = Math.abs(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (v < 0 ? '-' : '') + s + 'đ';
}

/** 1.5 → "1,5"; 2 → "2" */
export function num(n: number): string {
  const v = Math.round(Number(n) * 1000) / 1000;
  return v.toString().replace('.', ',');
}

/** Bỏ dấu tiếng Việt + chữ thường, dùng cho tìm kiếm không dấu. */
export function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Mọi từ khóa (không dấu) đều xuất hiện trong tên. */
export function matchesQuery(name: string, query: string): boolean {
  const q = normalize(query);
  if (!q) return false;
  const n = normalize(name);
  return q.split(' ').every((t) => n.includes(t));
}

/** Chuẩn hóa SĐT Việt Nam giống server: bỏ khoảng trắng, +84 → 0. Trả về null nếu không hợp lệ. */
export function normalizePhone(raw: string): string | null {
  const d = raw.replace(/[^\d+]/g, '').replace(/^\+84/, '0').replace(/^84(?=\d{9}$)/, '0');
  return /^0[235789]\d{8}$/.test(d) ? d : null;
}

export function dateTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (x: number) => String(x).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())} ${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
}
