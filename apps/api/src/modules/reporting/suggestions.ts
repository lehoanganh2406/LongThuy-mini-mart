/**
 * Gợi ý nhập & xả hàng bằng RULE GIẢI THÍCH ĐƯỢC (chưa dùng ML — cần dữ liệu thật trước).
 * Tách thành hàm thuần để test và để chủ cửa hàng hiểu vì sao hệ thống gợi ý như vậy.
 */

export interface ReorderInput {
  avgDaily: number; // lượng bán TB/ngày (đơn vị cơ sở)
  usableStock: number; // tồn còn bán được khi hàng mới về (đã loại phần hết hạn trước đó)
  expiringBeforeArrival: number; // tồn sẽ hết hạn trước khi hàng mới về
  minStock: number;
  leadTimeDays: number;
  coverDays: number; // muốn đủ hàng thêm bao nhiêu ngày sau khi hàng về
}

export interface ReorderSuggestion {
  suggestQty: number;
  reasons: string[];
}

/**
 * Mô hình (s, S) chuẩn của quản lý tồn kho:
 *  - Điểm đặt hàng s = bán TB × số ngày chờ hàng + tồn tối thiểu. Tồn còn dùng được > s → chưa cần nhập.
 *  - Khi chạm s: nhập bù lên mức S = bán TB × (chờ hàng + dự trữ) + tồn tối thiểu.
 * Nhờ vậy danh sách chỉ gồm hàng THẬT SỰ cần đặt hôm nay, không phải mọi thứ "chưa đầy kệ".
 */
export function reorderSuggestion(i: ReorderInput): ReorderSuggestion {
  const reorderPoint = i.avgDaily * i.leadTimeDays + i.minStock;
  const need = i.avgDaily * (i.leadTimeDays + i.coverDays) + i.minStock;
  const suggestQty = i.usableStock > reorderPoint ? 0 : Math.max(0, Math.ceil(need - i.usableStock));
  const reasons: string[] = [];
  if (suggestQty > 0) {
    reasons.push(
      `Tồn còn dùng được ${round(i.usableStock)} ≤ điểm đặt hàng ${round(reorderPoint)} (bán ${round(i.avgDaily)}/ngày × ${i.leadTimeDays} ngày chờ hàng + tồn tối thiểu ${round(i.minStock)})`,
      `Nhập bù lên ${round(need)} = đủ bán ${i.leadTimeDays} ngày chờ + ${i.coverDays} ngày dự trữ + tồn tối thiểu`,
    );
    if (i.expiringBeforeArrival > 0) {
      reasons.push(`Không tính ${round(i.expiringBeforeArrival)} sẽ hết hạn trước khi hàng mới về`);
    }
  }
  return { suggestQty, reasons };
}

export interface LotRisk {
  lotId: string;
  quantity: number;
  daysLeft: number;
}

export interface ClearanceSuggestion {
  lotId: string;
  atRiskQty: number;
  discountPercent: number;
  reason: string;
}

/**
 * Xả hàng: duyệt lô theo FEFO. Đến ngày hết hạn của lô k, dự kiến bán được avgDaily × daysLeft(k)
 * — phần đó dùng cho các lô hết hạn trước nó trước. Phần tồn cộng dồn vượt quá → có nguy cơ hủy.
 */
export function clearanceSuggestions(lots: LotRisk[], avgDaily: number): ClearanceSuggestion[] {
  const sorted = [...lots].sort((a, b) => a.daysLeft - b.daysLeft);
  const out: ClearanceSuggestion[] = [];
  let cumulative = 0;
  let alreadyAtRisk = 0;
  for (const lot of sorted) {
    cumulative += lot.quantity;
    const sellable = Math.max(0, avgDaily * Math.max(0, lot.daysLeft));
    const atRiskTotal = Math.max(0, cumulative - sellable);
    const atRisk = Math.min(lot.quantity, Math.max(0, atRiskTotal - alreadyAtRisk));
    alreadyAtRisk += atRisk;
    if (atRisk > 0) {
      // < 0: đã hết hạn → hủy; 0: hết hạn cuối ngày hôm nay → giảm sâu để bán nốt
      const discountPercent = lot.daysLeft < 0 ? 0 : lot.daysLeft <= 1 ? 50 : lot.daysLeft <= 3 ? 30 : 15;
      out.push({
        lotId: lot.lotId,
        // hàng cân (số lẻ) giữ 3 chữ số; hàng đếm cái làm tròn lên
        atRiskQty: Number.isInteger(lot.quantity) ? Math.ceil(atRisk) : Math.round(atRisk * 1000) / 1000,
        discountPercent,
        reason:
          lot.daysLeft < 0
            ? 'Đã hết hạn — cần hủy hoặc trả NCC'
            : lot.daysLeft === 0
              ? `Hết hạn hôm nay — giảm giá bán nốt, tốc độ bán ${round(avgDaily)}/ngày`
              : `Còn ${lot.daysLeft} ngày, với tốc độ bán ${round(avgDaily)}/ngày dự kiến tồn ${round(atRisk)} khi hết hạn`,
      });
    }
  }
  return out;
}

const round = (n: number) => Math.round(n * 10) / 10;
