'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { useSession } from '@/components/SessionContext';
import { ReceiptStatusBadge } from '@/components/StatusBadges';
import { AsyncBlock, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { formatDateTime, formatMoney } from '@/lib/format';
import { useApi } from '@/lib/useApi';
import type { PurchaseReceipt, ReceiptStatus, Supplier } from '@/lib/types';

export default function PurchasesPage() {
  const { storeId, canReceive } = useSession();
  const router = useRouter();
  const [status, setStatus] = useState<'' | ReceiptStatus>('');
  const receipts = useApi(() => api<PurchaseReceipt[]>(`/stores/${storeId}/purchase-receipts`), [storeId]);
  const suppliers = useApi(() => api<Supplier[]>('/suppliers'), []);
  const supplierName = useMemo(() => new Map(suppliers.data?.map((s) => [s.id, s.name]) ?? []), [suppliers.data]);

  return (
    <>
      <PageHeader
        title="Nhập hàng"
        subtitle="Phiếu nháp chưa ảnh hưởng tồn kho. Chỉ khi “Ghi sổ” hệ thống mới tạo lô và cộng tồn."
        actions={
          canReceive && (
            <Link href="/purchases/new" className="btn btn-primary">
              + Tạo phiếu nhập
            </Link>
          )
        }
      />
      <div className="toolbar">
        <select value={status} onChange={(e) => setStatus(e.target.value as '' | ReceiptStatus)}>
          <option value="">Tất cả trạng thái</option>
          <option value="draft">Nháp</option>
          <option value="posted">Đã ghi sổ</option>
          <option value="cancelled">Đã hủy</option>
        </select>
      </div>
      <div className="card no-pad">
        <AsyncBlock state={receipts} isEmpty={(d) => d.length === 0} empty="Chưa có phiếu nhập nào">
          {(rows) => {
            const shown = rows.filter((r) => !status || r.status === status);
            return (
              <div className="table-wrap">
                <table className="table hover">
                  <thead>
                    <tr>
                      <th>Mã phiếu</th>
                      <th>Nhà cung cấp</th>
                      <th>Ngày nhận</th>
                      <th className="num">Tổng tiền</th>
                      <th>Trạng thái</th>
                      <th>Ghi sổ lúc</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((r) => (
                      <tr key={r.id} className="clickable" onClick={() => router.push(`/purchases/${r.id}`)}>
                        <td className="mono">
                          <Link href={`/purchases/${r.id}`}>{r.code}</Link>
                        </td>
                        <td>{r.supplierId ? supplierName.get(r.supplierId) ?? '…' : <span className="muted">Không có</span>}</td>
                        <td>{formatDateTime(r.receivedAt)}</td>
                        <td className="num">{formatMoney(r.totalAmount)}</td>
                        <td>
                          <ReceiptStatusBadge status={r.status} />
                        </td>
                        <td>{formatDateTime(r.postedAt)}</td>
                      </tr>
                    ))}
                    {shown.length === 0 && (
                      <tr>
                        <td colSpan={6} className="muted center">
                          Không có phiếu ở trạng thái này
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            );
          }}
        </AsyncBlock>
      </div>
    </>
  );
}
