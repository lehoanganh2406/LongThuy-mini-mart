'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { useSession } from '@/components/SessionContext';
import { WriteOffModal, type WriteOffTarget } from '@/components/stock/WriteOffModal';
import { useToast } from '@/components/Toast';
import { AsyncBlock, Badge, DaysLeftBadge, InfoBox, PageHeader, StatCard, Tabs } from '@/components/ui';
import { api } from '@/lib/api';
import { PURCHASE_PREFILL_KEY, type PurchasePrefillLine } from '@/lib/catalog';
import { formatDate, formatMoney, formatQty, parseNum } from '@/lib/format';
import { useApi, useInitialQuery } from '@/lib/useApi';
import type { ClearanceItem, ReorderItem } from '@/lib/types';

type Tab = 'reorder' | 'clearance';

export default function SuggestionsPage() {
  const initial = useInitialQuery();
  const [tab, setTab] = useState<Tab>('reorder');
  useEffect(() => {
    if (initial.get('tab') === 'clearance') setTab('clearance');
  }, [initial]);

  return (
    <>
      <PageHeader
        title="Gợi ý nhập & xả hàng"
        subtitle="Gợi ý dựa trên tốc độ bán 14 ngày gần nhất và HẠN DÙNG của từng lô — mỗi con số đều kèm lý do để bạn kiểm tra lại."
      />
      <Tabs
        tabs={[
          { key: 'reorder', label: 'Gợi ý nhập hàng' },
          { key: 'clearance', label: 'Gợi ý xả hàng cận date' },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'reorder' ? <ReorderTab /> : <ClearanceTab />}
    </>
  );
}

function ReorderTab() {
  const { storeId, canReceive } = useSession();
  const router = useRouter();
  const toast = useToast();
  const [coverDays, setCoverDays] = useState('7');
  const cover = Math.max(1, Math.min(60, Math.round(parseNum(coverDays)) || 7));
  const data = useApi(() => api<ReorderItem[]>(`/stores/${storeId}/reports/reorder`, { query: { coverDays: cover } }), [storeId, cover]);
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const [qty, setQty] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!data.data) return;
    setPicked(Object.fromEntries(data.data.map((r) => [r.productId, true])));
    setQty(Object.fromEntries(data.data.map((r) => [r.productId, String(r.suggestQty)])));
  }, [data.data]);

  const selected = useMemo(() => (data.data ?? []).filter((r) => picked[r.productId] && parseNum(qty[r.productId] ?? '') > 0), [data.data, picked, qty]);

  const createDraft = () => {
    if (!selected.length) return toast.error('Chọn ít nhất 1 mặt hàng có số lượng > 0');
    const lines: PurchasePrefillLine[] = selected.map((r) => ({ productId: r.productId, quantity: parseNum(qty[r.productId]) }));
    try {
      sessionStorage.setItem(PURCHASE_PREFILL_KEY, JSON.stringify(lines));
    } catch {
      return toast.error('Trình duyệt chặn lưu tạm, không chuyển được dữ liệu');
    }
    router.push('/purchases/new');
  };

  return (
    <>
      <InfoBox tone="blue" title="Cách tính:">
        <p>
          Cần = <b>bán TB/ngày × (số ngày chờ hàng + số ngày dự trữ) + tồn tối thiểu</b>. Gợi ý nhập = Cần − <b>tồn còn dùng được</b>.
        </p>
        <p>
          Điểm khác biệt: phần tồn <b>sẽ hết hạn trước khi hàng mới về</b> không được tính là còn hàng, nên hàng tươi/cận date không bị “tưởng còn mà thực ra phải hủy”.
          Số ngày chờ hàng lấy theo từng sản phẩm (mặc định 2 ngày).
        </p>
      </InfoBox>

      <div className="toolbar">
        <label className="inline-label">
          Dự trữ thêm
          <input className="input-xs num" inputMode="numeric" value={coverDays} onChange={(e) => setCoverDays(e.target.value)} />
          ngày sau khi hàng về
        </label>
        <div className="spacer" />
        {canReceive && (
          <button className="btn btn-primary" disabled={!selected.length} onClick={createDraft}>
            Tạo phiếu nhập nháp ({selected.length} mặt hàng)
          </button>
        )}
      </div>

      <div className="card no-pad">
        <AsyncBlock state={data} isEmpty={(d) => d.length === 0} empty="Không có mặt hàng nào cần nhập lúc này.">
          {(rows) => (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th className="check-col">
                      <input
                        type="checkbox"
                        checked={rows.every((r) => picked[r.productId])}
                        onChange={(e) => setPicked(Object.fromEntries(rows.map((r) => [r.productId, e.target.checked])))}
                        aria-label="Chọn tất cả"
                      />
                    </th>
                    <th>Sản phẩm</th>
                    <th className="num">Bán TB/ngày</th>
                    <th className="num">Tồn</th>
                    <th className="num">Sẽ hết hạn trước khi hàng về</th>
                    <th className="num">Gợi ý nhập</th>
                    <th>Lý do</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.productId} className={picked[r.productId] ? undefined : 'dim'}>
                      <td className="check-col">
                        <input type="checkbox" checked={!!picked[r.productId]} onChange={(e) => setPicked((p) => ({ ...p, [r.productId]: e.target.checked }))} />
                      </td>
                      <td>
                        <strong>{r.name}</strong>
                        <div className="muted small mono">{r.sku}</div>
                      </td>
                      <td className="num">{formatQty(r.avgDaily)}</td>
                      <td className="num">
                        {formatQty(r.stock)} <span className="muted">{r.baseUnit}</span>
                      </td>
                      <td className="num">{r.expiringBeforeArrival > 0 ? <Badge tone="amber">{formatQty(r.expiringBeforeArrival)}</Badge> : <span className="muted">0</span>}</td>
                      <td className="num">
                        <input
                          className="input-sm num"
                          inputMode="decimal"
                          value={qty[r.productId] ?? ''}
                          onChange={(e) => setQty((q) => ({ ...q, [r.productId]: e.target.value }))}
                          aria-label={`Số lượng nhập ${r.name}`}
                        />
                        <div className="muted small">gợi ý {formatQty(r.suggestQty)} {r.baseUnit}</div>
                      </td>
                      <td>
                        <ul className="reasons">
                          {r.reasons.map((x, i) => (
                            <li key={i}>{x}</li>
                          ))}
                        </ul>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </AsyncBlock>
      </div>
    </>
  );
}

function ClearanceTab() {
  const { storeId, canReceive } = useSession();
  const data = useApi(() => api<ClearanceItem[]>(`/stores/${storeId}/reports/clearance`), [storeId]);
  const [writeOff, setWriteOff] = useState<WriteOffTarget | null>(null);

  return (
    <>
      <InfoBox tone="blue" title="Cách tính:">
        <p>
          Duyệt các lô theo thứ tự hết hạn trước (FEFO). Đến ngày hết hạn của mỗi lô, dự kiến bán được <b>bán TB/ngày × số ngày còn lại</b>; phần tồn vượt quá là{' '}
          <b>có nguy cơ phải hủy</b>.
        </p>
        <p>
          Mức giảm giá gợi ý: còn ≤ 1 ngày: <b>50%</b> · ≤ 3 ngày: <b>30%</b> · còn lại: <b>15%</b>. Đã hết hạn: không bán, cần hủy hoặc trả NCC. Giá xả làm tròn 500đ.
        </p>
      </InfoBox>

      <AsyncBlock state={data} isEmpty={(d) => d.length === 0} empty="Không có lô nào có nguy cơ phải hủy. Tốt lắm!">
        {(rows) => {
          const totalRisk = rows.reduce((s, r) => s + r.valueAtRisk, 0);
          const expired = rows.filter((r) => r.daysLeft <= 0);
          return (
            <>
              <div className="grid-3">
                <StatCard label="Giá trị có nguy cơ hủy (giá vốn)" value={formatMoney(totalRisk)} tone="red" />
                <StatCard label="Số lô cần xả" value={rows.length - expired.length} tone="amber" />
                <StatCard label="Lô đã hết hạn" value={expired.length} tone={expired.length ? 'red' : undefined} hint={expired.length ? 'Cần hủy / trả NCC' : undefined} />
              </div>
              <div className="card no-pad">
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Sản phẩm / lô</th>
                        <th>Hạn dùng</th>
                        <th className="num">Tồn lô</th>
                        <th className="num">Bán TB/ngày</th>
                        <th className="num">Có nguy cơ tồn</th>
                        <th className="num">Gợi ý giảm</th>
                        <th className="num">Giá xả gợi ý</th>
                        <th className="num">Giá trị rủi ro</th>
                        <th>Lý do</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r) => (
                        <tr key={r.lotId} className={r.daysLeft <= 0 ? 'row-error' : undefined}>
                          <td>
                            <strong>{r.name}</strong>
                            <div className="muted small">
                              {r.sku} · lô {r.lotCode ?? '—'}
                            </div>
                          </td>
                          <td>
                            {formatDate(r.expiryDate)}
                            <div>
                              <DaysLeftBadge days={r.daysLeft} />
                            </div>
                          </td>
                          <td className="num">
                            {formatQty(r.quantity)} <span className="muted">{r.baseUnit}</span>
                          </td>
                          <td className="num">{formatQty(r.avgDaily)}</td>
                          <td className="num">
                            <b className="text-red">{formatQty(r.atRiskQty)}</b>
                          </td>
                          <td className="num">{r.discountPercent ? <Badge tone="amber">−{r.discountPercent}%</Badge> : <span className="muted">—</span>}</td>
                          <td className="num">{r.suggestedPrice !== null ? <b>{formatMoney(r.suggestedPrice)}</b> : <span className="muted">Không bán</span>}</td>
                          <td className="num">{formatMoney(r.valueAtRisk)}</td>
                          <td className="small">{r.reason}</td>
                          <td className="right">
                            {canReceive && (
                              <button
                                className="btn btn-sm btn-danger-outline"
                                onClick={() =>
                                  setWriteOff({
                                    lotId: r.lotId,
                                    productName: r.name,
                                    baseUnit: r.baseUnit,
                                    lotCode: r.lotCode,
                                    expiryDate: r.expiryDate,
                                    quantity: r.quantity,
                                    unitCost: r.unitCost,
                                    defaultReason: r.daysLeft <= 0 ? 'Hết hạn sử dụng' : '',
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
              </div>
              <p className="muted small">
                Giá xả gợi ý tính từ giá bán chung của sản phẩm. Áp dụng tại quầy bằng cách giảm giá dòng hàng trên POS, hoặc dán nhãn giá xả cho lô.
              </p>
            </>
          );
        }}
      </AsyncBlock>

      {writeOff && (
        <WriteOffModal
          target={writeOff}
          onClose={() => setWriteOff(null)}
          onDone={() => {
            setWriteOff(null);
            data.reload();
          }}
        />
      )}
    </>
  );
}
