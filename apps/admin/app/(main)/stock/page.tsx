'use client';

import { useEffect, useState } from 'react';
import { useSession } from '@/components/SessionContext';
import { StockDetailModal } from '@/components/stock/StockDetailModal';
import { WriteOffModal, type WriteOffTarget } from '@/components/stock/WriteOffModal';
import { AsyncBlock, Badge, DaysLeftBadge, PageHeader, Tabs } from '@/components/ui';
import { api } from '@/lib/api';
import { formatDate, formatMoney, formatQty } from '@/lib/format';
import { useApi, useDebounced, useInitialQuery } from '@/lib/useApi';
import type { NearExpiryLot, StockRow } from '@/lib/types';

type View = 'stock' | 'near-expiry';

function stockStatus(r: StockRow) {
  const q = Number(r.quantity);
  if (q < 0) return <Badge tone="red">Tồn âm</Badge>;
  if (q <= Number(r.minStock)) return <Badge tone="amber">Cần nhập</Badge>;
  return <Badge tone="green">Đủ hàng</Badge>;
}

export default function StockPage() {
  const { storeId, canReceive } = useSession();
  const initial = useInitialQuery();
  const [view, setView] = useState<View>('stock');
  const [q, setQ] = useState('');
  const dq = useDebounced(q);
  const [belowMin, setBelowMin] = useState(false);
  const [negativeOnly, setNegativeOnly] = useState(false);
  const [selected, setSelected] = useState<StockRow | null>(null);
  const [writeOff, setWriteOff] = useState<WriteOffTarget | null>(null);

  useEffect(() => {
    if (initial.get('belowMin')) setBelowMin(true);
    if (initial.get('negative')) setNegativeOnly(true);
    if (initial.get('view') === 'near-expiry') setView('near-expiry');
  }, [initial]);

  const stock = useApi(
    view === 'stock' ? () => api<StockRow[]>(`/stores/${storeId}/stock`, { query: { q: dq, belowMin: belowMin ? 'true' : undefined } }) : null,
    [storeId, dq, belowMin, view],
  );
  const near = useApi(view === 'near-expiry' ? () => api<NearExpiryLot[]>(`/stores/${storeId}/stock/near-expiry`) : null, [storeId, view]);

  return (
    <>
      <PageHeader title="Tồn kho" subtitle="Tồn tính theo đơn vị cơ sở, tổng hợp từ sổ kho (chỉ ghi thêm). Bấm vào một dòng để xem lô và thẻ kho." />
      <Tabs
        tabs={[
          { key: 'stock', label: 'Tồn theo sản phẩm' },
          { key: 'near-expiry', label: 'Lô cận date / hết hạn' },
        ]}
        value={view}
        onChange={setView}
      />

      {view === 'stock' ? (
        <>
          <div className="toolbar">
            <input className="search" placeholder="Tìm theo tên hoặc SKU…" value={q} onChange={(e) => setQ(e.target.value)} />
            <label className="check">
              <input type="checkbox" checked={belowMin} onChange={(e) => setBelowMin(e.target.checked)} /> Chỉ hàng cần nhập
            </label>
            <label className="check">
              <input type="checkbox" checked={negativeOnly} onChange={(e) => setNegativeOnly(e.target.checked)} /> Chỉ tồn âm (lệch kho)
            </label>
          </div>
          <div className="card no-pad">
            <AsyncBlock state={stock}>
              {(rows) => {
                const shown = negativeOnly ? rows.filter((r) => Number(r.quantity) < 0) : rows;
                if (!shown.length)
                  return <div className="state empty">{negativeOnly ? 'Không có sản phẩm tồn âm' : belowMin ? 'Không có hàng dưới tồn tối thiểu' : 'Không có sản phẩm'}</div>;
                return (
                  <div className="table-wrap">
                    <table className="table hover">
                      <thead>
                        <tr>
                          <th>SKU</th>
                          <th>Sản phẩm</th>
                          <th className="num">Tồn</th>
                          <th className="num">Tối thiểu</th>
                          <th>HSD gần nhất</th>
                          <th>Trạng thái</th>
                        </tr>
                      </thead>
                      <tbody>
                        {shown.map((r) => {
                          const qn = Number(r.quantity);
                          return (
                            <tr key={r.productId} className="clickable" onClick={() => setSelected(r)}>
                              <td className="mono">{r.sku}</td>
                              <td>
                                <strong>{r.name}</strong>
                              </td>
                              <td className={`num${qn < 0 ? ' text-red' : ''}`}>
                                <b>{formatQty(r.quantity)}</b> <span className="muted">{r.baseUnit}</span>
                              </td>
                              <td className="num">{formatQty(r.minStock)}</td>
                              <td>{formatDate(r.nearestExpiry)}</td>
                              <td>{stockStatus(r)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                );
              }}
            </AsyncBlock>
          </div>
          {negativeOnly && (
            <p className="muted small">
              Tồn âm xảy ra khi đơn bán offline được đồng bộ lúc kho đã hết — hệ thống vẫn ghi nhận đơn. Hãy kiểm đếm thực tế và điều chỉnh tồn hoặc nhập bổ sung.
            </p>
          )}
        </>
      ) : (
        <div className="card no-pad">
          <AsyncBlock state={near} isEmpty={(d) => d.length === 0} empty="Không có lô nào cận date">
            {(rows) => (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Sản phẩm</th>
                      <th>Mã lô</th>
                      <th>Hạn dùng</th>
                      <th className="num">Tồn lô</th>
                      <th className="num">Giá trị (giá vốn)</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((l) => (
                      <tr key={l.lotId}>
                        <td>
                          <strong>{l.name}</strong> <span className="muted mono small">{l.sku}</span>
                        </td>
                        <td>{l.lotCode ?? <span className="muted">—</span>}</td>
                        <td>
                          {formatDate(l.expiryDate)} <DaysLeftBadge days={l.daysLeft} />
                        </td>
                        <td className="num">{formatQty(l.quantity)}</td>
                        <td className="num">{formatMoney(l.valueAtCost)}</td>
                        <td className="right">
                          {canReceive && (
                            <button
                              className="btn btn-sm btn-danger-outline"
                              onClick={() =>
                                setWriteOff({
                                  lotId: l.lotId,
                                  productName: l.name,
                                  lotCode: l.lotCode,
                                  expiryDate: l.expiryDate,
                                  quantity: l.quantity,
                                  unitCost: Number(l.unitCost),
                                  defaultReason: l.daysLeft < 0 ? 'Hết hạn sử dụng' : '',
                                })
                              }
                            >
                              Hủy hàng
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </AsyncBlock>
          <p className="muted small pad">Ngưỡng cận date theo từng sản phẩm (“Cảnh báo cận date trước”), mặc định 7 ngày. Xem mục Gợi ý xả hàng để biết nên giảm giá bao nhiêu.</p>
        </div>
      )}

      {selected && <StockDetailModal row={selected} onClose={() => setSelected(null)} onChanged={stock.reload} />}
      {writeOff && (
        <WriteOffModal
          target={writeOff}
          onClose={() => setWriteOff(null)}
          onDone={() => {
            setWriteOff(null);
            near.reload();
          }}
        />
      )}
    </>
  );
}
