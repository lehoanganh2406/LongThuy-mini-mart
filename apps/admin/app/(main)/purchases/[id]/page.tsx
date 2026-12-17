'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { useConfirm } from '@/components/Confirm';
import { useSession } from '@/components/SessionContext';
import { ReceiptStatusBadge } from '@/components/StatusBadges';
import { useToast } from '@/components/Toast';
import { AsyncBlock, InfoBox, PageHeader } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { fetchAllProducts } from '@/lib/catalog';
import { formatDate, formatDateTime, formatMoney, formatQty } from '@/lib/format';
import { useApi } from '@/lib/useApi';
import type { PurchaseReceiptDetail, Supplier } from '@/lib/types';

export default function PurchaseDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { canReceive } = useSession();
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const receipt = useApi(() => api<PurchaseReceiptDetail>(`/purchase-receipts/${id}`), [id]);
  const suppliers = useApi(() => api<Supplier[]>('/suppliers'), []);
  const products = useApi(() => fetchAllProducts(), []);
  const productMap = useMemo(() => new Map(products.data?.map((p) => [p.id, p]) ?? []), [products.data]);

  const post = async (r: PurchaseReceiptDetail) => {
    const ok = await confirm({
      title: `Ghi sổ phiếu ${r.code}?`,
      message: (
        <>
          <p>
            Hệ thống sẽ tạo <b>{r.lines.length} lô</b> và cộng tồn kho, giá trị <b>{formatMoney(r.totalAmount)}</b>.
          </p>
          <p>
            <b>Sau khi ghi sổ, phiếu không thể sửa hoặc hủy.</b> Sai sót phải xử lý bằng điều chỉnh kho / trả hàng NCC.
          </p>
        </>
      ),
      confirmText: 'Ghi sổ',
    });
    if (ok === null) return;
    setBusy(true);
    try {
      await api(`/purchase-receipts/${r.id}/post`, { method: 'POST' });
      toast.success(`Đã ghi sổ phiếu ${r.code} — tồn kho đã được cộng`);
      receipt.reload();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (r: PurchaseReceiptDetail) => {
    const ok = await confirm({
      title: `Hủy phiếu nháp ${r.code}?`,
      message: 'Phiếu nháp sẽ chuyển sang “Đã hủy”. Tồn kho không thay đổi (phiếu nháp chưa cộng tồn).',
      confirmText: 'Hủy phiếu',
      danger: true,
    });
    if (ok === null) return;
    setBusy(true);
    try {
      await api(`/purchase-receipts/${r.id}/cancel`, { method: 'POST' });
      toast.success(`Đã hủy phiếu ${r.code}`);
      receipt.reload();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AsyncBlock state={receipt}>
      {(r) => (
        <>
          <PageHeader
            title={`Phiếu nhập ${r.code}`}
            subtitle={<Link href="/purchases">← Danh sách phiếu nhập</Link>}
            actions={
              r.status === 'draft' &&
              canReceive && (
                <>
                  <button className="btn btn-danger-outline" disabled={busy} onClick={() => cancel(r)}>
                    Hủy phiếu
                  </button>
                  <button className="btn btn-primary" disabled={busy} onClick={() => post(r)}>
                    Ghi sổ
                  </button>
                </>
              )
            }
          />

          {r.status === 'draft' && (
            <InfoBox tone="amber" title="Phiếu nháp — chưa cộng tồn kho.">
              Kiểm tra số lượng, đơn giá, hạn dùng rồi bấm <b>Ghi sổ</b>. Phiếu nháp không sửa được; nếu sai hãy <b>Hủy phiếu</b> và tạo phiếu mới.
              Sau khi ghi sổ, phiếu bị khóa vĩnh viễn.
            </InfoBox>
          )}
          {r.status === 'posted' && (
            <InfoBox tone="green" title="Đã ghi sổ.">
              Lô hàng đã được tạo và cộng vào tồn kho lúc {formatDateTime(r.postedAt)}. Phiếu không thể sửa/hủy — sai sót xử lý bằng điều chỉnh kho.
            </InfoBox>
          )}
          {r.status === 'cancelled' && <InfoBox tone="gray">Phiếu đã hủy, không ảnh hưởng tồn kho.</InfoBox>}

          <div className="card">
            <dl className="meta-grid">
              <div>
                <dt>Trạng thái</dt>
                <dd>
                  <ReceiptStatusBadge status={r.status} />
                </dd>
              </div>
              <div>
                <dt>Nhà cung cấp</dt>
                <dd>{r.supplierId ? suppliers.data?.find((s) => s.id === r.supplierId)?.name ?? '…' : '—'}</dd>
              </div>
              <div>
                <dt>Ngày nhận</dt>
                <dd>{formatDateTime(r.receivedAt)}</dd>
              </div>
              <div>
                <dt>Tổng tiền</dt>
                <dd>
                  <b>{formatMoney(r.totalAmount)}</b>
                </dd>
              </div>
              <div>
                <dt>Đã trả NCC</dt>
                <dd>{formatMoney(r.paidAmount)}</dd>
              </div>
              <div>
                <dt>Ghi chú</dt>
                <dd>{r.note || '—'}</dd>
              </div>
            </dl>
          </div>

          <div className="card no-pad">
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Sản phẩm</th>
                    <th className="num">Số lượng</th>
                    <th className="num">Đơn giá</th>
                    <th>Mã lô</th>
                    <th>Hạn dùng</th>
                    <th className="num">Thành tiền</th>
                  </tr>
                </thead>
                <tbody>
                  {r.lines.map((l) => {
                    const p = productMap.get(l.productId);
                    const missing = r.status === 'draft' && p?.tracksExpiry && !l.expiryDate;
                    return (
                      <tr key={l.id} className={missing ? 'row-error' : undefined}>
                        <td className="muted">{l.lineNo}</td>
                        <td>
                          <strong>{p?.name ?? '…'}</strong>
                          <div className="muted small">{p?.sku}</div>
                        </td>
                        <td className="num">
                          {formatQty(l.quantity)} {p?.baseUnit}
                        </td>
                        <td className="num">{formatMoney(l.unitCost)}</td>
                        <td>{l.lotCode || <span className="muted">—</span>}</td>
                        <td>{missing ? <span className="text-red">Thiếu HSD</span> : formatDate(l.expiryDate)}</td>
                        <td className="num">{formatMoney(Math.round(Number(l.quantity) * l.unitCost))}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </AsyncBlock>
  );
}
