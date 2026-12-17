'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Modal } from '@/components/Modal';
import { useSession } from '@/components/SessionContext';
import { AsyncBlock, Badge, DaysLeftBadge, ErrorState, Loading, StatCard } from '@/components/ui';
import { api } from '@/lib/api';
import { formatDate, formatDateTime, formatMoney, formatQty, MOVEMENT_LABELS, todayVN } from '@/lib/format';
import { useApi } from '@/lib/useApi';
import type { Lot, Product, StockMovement, StockRow } from '@/lib/types';
import { AdjustModal } from './AdjustModal';
import { WriteOffModal, type WriteOffTarget } from './WriteOffModal';

function daysUntil(date: string | null): number | null {
  if (!date) return null;
  const today = new Date(`${todayVN()}T00:00:00Z`).getTime();
  return Math.round((new Date(`${date}T00:00:00Z`).getTime() - today) / 86_400_000);
}

const REF_LINK: Record<string, (id: string) => string> = {
  purchase_receipt: (id) => `/purchases/${id}`,
  order: (id) => `/orders?id=${id}`,
};

/** Chi tiết tồn của một sản phẩm: lô theo FEFO + thẻ kho, kèm thao tác hủy hàng / điều chỉnh. */
export function StockDetailModal({ row, onClose, onChanged }: { row: StockRow; onClose: () => void; onChanged: () => void }) {
  const { storeId, canManage, canReceive } = useSession();
  const [tick, setTick] = useState(0);
  const [writeOff, setWriteOff] = useState<WriteOffTarget | null>(null);
  const [adjusting, setAdjusting] = useState(false);

  const product = useApi(() => api<Product>(`/products/${row.productId}`), [row.productId]);
  const lots = useApi(() => api<Lot[]>(`/stores/${storeId}/products/${row.productId}/lots`), [storeId, row.productId, tick]);
  const moves = useApi(
    () => api<StockMovement[]>(`/stores/${storeId}/stock/movements`, { query: { productId: row.productId, limit: 200 } }),
    [storeId, row.productId, tick],
  );

  const refresh = () => {
    setTick((t) => t + 1);
    onChanged();
  };

  const total = lots.data?.reduce((s, l) => s + Number(l.quantity), 0) ?? Number(row.quantity);
  const value = lots.data?.reduce((s, l) => s + Math.max(0, Number(l.quantity)) * l.unitCost, 0) ?? 0;
  const lotLabel = new Map(lots.data?.map((l) => [l.lotId, l.lotCode ?? (l.expiryDate ? `HSD ${formatDate(l.expiryDate)}` : formatDate(l.receivedAt))]) ?? []);

  return (
    <>
      <Modal title={`${row.name} · ${row.sku}`} onClose={onClose} size="xl">
        <div className="grid-4 compact-stats">
          <StatCard label="Tồn hiện tại" value={`${formatQty(total)} ${row.baseUnit}`} tone={total < 0 ? 'red' : total <= Number(row.minStock) ? 'amber' : undefined} />
          <StatCard label="Tồn tối thiểu" value={formatQty(row.minStock)} />
          <StatCard label="Giá trị tồn (giá vốn)" value={formatMoney(value)} />
          <StatCard label="HSD gần nhất" value={formatDate(row.nearestExpiry)} />
        </div>

        <div className="section-head">
          <h3>Tồn theo lô (thứ tự FEFO: hết hạn trước bán trước)</h3>
          {canManage && product.data && (
            <button className="btn btn-sm" onClick={() => setAdjusting(true)}>
              Điều chỉnh tồn…
            </button>
          )}
        </div>
        <AsyncBlock state={lots} isEmpty={(d) => d.length === 0} empty="Chưa có lô nào. Nhập hàng hoặc điều chỉnh tồn đầu kỳ để tạo lô.">
          {(rows) => (
            <div className="table-wrap">
              <table className="table compact">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Mã lô</th>
                    <th>Hạn dùng</th>
                    <th>Ngày nhập</th>
                    <th className="num">Giá vốn</th>
                    <th className="num">Tồn</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((l, i) => {
                    const q = Number(l.quantity);
                    return (
                      <tr key={l.lotId} className={q === 0 ? 'dim' : undefined}>
                        <td className="muted">{i + 1}</td>
                        <td>{l.lotCode ?? <span className="muted">—</span>}</td>
                        <td>
                          {formatDate(l.expiryDate)} {l.expiryDate && q > 0 && <DaysLeftBadge days={daysUntil(l.expiryDate)} />}
                        </td>
                        <td>{formatDate(l.receivedAt)}</td>
                        <td className="num">{formatMoney(l.unitCost)}</td>
                        <td className={`num${q < 0 ? ' text-red' : ''}`}>
                          <b>{formatQty(l.quantity)}</b>
                        </td>
                        <td className="right">
                          {canReceive && q > 0 && (
                            <button
                              className="btn btn-sm btn-danger-outline"
                              onClick={() =>
                                setWriteOff({
                                  lotId: l.lotId,
                                  productName: row.name,
                                  baseUnit: row.baseUnit,
                                  lotCode: l.lotCode,
                                  expiryDate: l.expiryDate,
                                  quantity: l.quantity,
                                  unitCost: l.unitCost,
                                  defaultReason: (daysUntil(l.expiryDate) ?? 1) < 0 ? 'Hết hạn sử dụng' : '',
                                })
                              }
                            >
                              Hủy hàng
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </AsyncBlock>

        <div className="section-head">
          <h3>Thẻ kho (sổ phát sinh — chỉ ghi thêm, không sửa/xóa)</h3>
        </div>
        {moves.error ? (
          <ErrorState error={moves.error} />
        ) : !moves.data ? (
          <Loading />
        ) : moves.data.length === 0 ? (
          <div className="state empty">Chưa có phát sinh</div>
        ) : (
          <div className="table-wrap scroll-y">
            <table className="table compact">
              <thead>
                <tr>
                  <th>Thời điểm</th>
                  <th>Loại</th>
                  <th>Lô</th>
                  <th className="num">Số lượng</th>
                  <th className="num">Giá vốn</th>
                  <th>Ghi chú / chứng từ</th>
                </tr>
              </thead>
              <tbody>
                {moves.data.map((m) => {
                  const q = Number(m.quantity);
                  const link = m.refType && m.refId && REF_LINK[m.refType]?.(m.refId);
                  return (
                    <tr key={m.id}>
                      <td>{formatDateTime(m.occurredAt)}</td>
                      <td>
                        <Badge tone={q >= 0 ? 'green' : m.type === 'write_off' ? 'red' : 'gray'}>{MOVEMENT_LABELS[m.type] ?? m.type}</Badge>
                      </td>
                      <td className="small">{lotLabel.get(m.lotId) ?? <span className="muted">lô đã hết</span>}</td>
                      <td className={`num ${q >= 0 ? 'text-green' : 'text-red'}`}>
                        {q > 0 ? '+' : ''}
                        {formatQty(m.quantity)}
                      </td>
                      <td className="num">{formatMoney(m.unitCost)}</td>
                      <td className="small">
                        {m.note}
                        {link && (
                          <>
                            {m.note ? ' · ' : ''}
                            <Link href={link}>xem chứng từ</Link>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Modal>

      {writeOff && (
        <WriteOffModal
          target={writeOff}
          onClose={() => setWriteOff(null)}
          onDone={() => {
            setWriteOff(null);
            refresh();
          }}
        />
      )}
      {adjusting && product.data && (
        <AdjustModal
          product={product.data}
          currentQty={String(total)}
          onClose={() => setAdjusting(false)}
          onDone={() => {
            setAdjusting(false);
            refresh();
          }}
        />
      )}
    </>
  );
}
