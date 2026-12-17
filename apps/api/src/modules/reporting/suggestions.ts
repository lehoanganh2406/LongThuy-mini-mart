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

export function reorderSuggestion(i: ReorderInput): ReorderSuggestion {
  const need = i.avgDaily * (i.leadTimeDays + i.coverDays) + i.minStock;
  const suggestQty = Math.max(0, Math.ceil(need - i.usableStock));
  const reasons: string[] = [];
  if (suggestQty > 0) {
    reasons.push(
      `Bán TB ${round(i.avgDaily)}/ngày × (${i.leadTimeDays} ngày chờ hàng + ${i.coverDays} ngày dự trữ) + tồn tối thiểu ${round(i.minStock)} = cần ${round(need)}`,
      `Tồn còn dùng được ${round(i.usableStock)}`,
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
      const discountPercent = lot.daysLeft <= 0 ? 0 : lot.daysLeft <= 1 ? 50 : lot.daysLeft <= 3 ? 30 : 15;
      out.push({
        lotId: lot.lotId,
        atRiskQty: Math.ceil(atRisk),
        discountPercent,
        reason:
          lot.daysLeft <= 0
            ? 'Đã hết hạn — cần hủy hoặc trả NCC'
            : `Còn ${lot.daysLeft} ngày, với tốc độ bán ${round(avgDaily)}/ngày dự kiến tồn ${Math.ceil(atRisk)} khi hết hạn`,
      });
    }
  }
  return out;
}

const round = (n: number) => Math.round(n * 10) / 10;
