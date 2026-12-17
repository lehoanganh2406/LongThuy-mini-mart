'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useConfirm } from '@/components/Confirm';
import { ProductPicker } from '@/components/ProductPicker';
import { useSession } from '@/components/SessionContext';
import { SupplierModal } from '@/components/SupplierModal';
import { useToast } from '@/components/Toast';
import { ErrorState, Field, InfoBox, PageHeader } from '@/components/ui';
import { api, ApiError, errorMessage } from '@/lib/api';
import { lastUnitCost, PURCHASE_PREFILL_KEY, type PurchasePrefillLine } from '@/lib/catalog';
import { formatMoney, parseNum, todayVN } from '@/lib/format';
import { useApi } from '@/lib/useApi';
import type { Product, PurchaseReceipt, Supplier } from '@/lib/types';

interface Line {
  key: number;
  product: Product;
  quantity: string;
  unitCost: string;
  lotCode: string;
  expiryDate: string;
}

let lineSeq = 0;

export default function NewPurchasePage() {
  const { storeId, canReceive } = useSession();
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const suppliers = useApi(() => api<Supplier[]>('/suppliers'), []);
  const [supplierId, setSupplierId] = useState('');
  const [receivedDate, setReceivedDate] = useState(todayVN());
  const [code, setCode] = useState('');
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [showSupplier, setShowSupplier] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [fromSuggestion, setFromSuggestion] = useState(false);

  const addProduct = async (p: Product, quantity = '') => {
    const key = ++lineSeq;
    setLines((ls) => [...ls, { key, product: p, quantity, unitCost: '', lotCode: '', expiryDate: '' }]);
    const cost = await lastUnitCost(storeId, p.id);
    if (cost !== null) setLines((ls) => ls.map((l) => (l.key === key && !l.unitCost ? { ...l, unitCost: String(cost) } : l)));
  };

  // Điền sẵn từ trang Gợi ý nhập hàng
  useEffect(() => {
    let raw: string | null = null;
    try {
      raw = sessionStorage.getItem(PURCHASE_PREFILL_KEY);
      sessionStorage.removeItem(PURCHASE_PREFILL_KEY);
    } catch {
      /* bỏ qua */
    }
    if (!raw) return;
    const pre = JSON.parse(raw) as PurchasePrefillLine[];
    setFromSuggestion(true);
    (async () => {
      for (const l of pre) {
        try {
          const p = await api<Product>(`/products/${l.productId}`);
          await addProduct(p, String(l.quantity));
        } catch (e) {
          toast.error(`Không tải được sản phẩm: ${errorMessage(e)}`);
        }
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const update = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const lineErrors = (l: Line): string[] => {
    const errs: string[] = [];
    if (!(parseNum(l.quantity) > 0)) errs.push('số lượng');
    const c = parseNum(l.unitCost);
    if (!Number.isFinite(c) || c < 0) errs.push('đơn giá');
    if (l.product.tracksExpiry && !l.expiryDate) errs.push('hạn dùng');
    return errs;
  };

  const total = lines.reduce((s, l) => s + (parseNum(l.quantity) || 0) * (parseNum(l.unitCost) || 0), 0);

  const save = async (post: boolean) => {
    setSubmitted(true);
    setError(null);
    if (!lines.length) return setError('Thêm ít nhất 1 dòng hàng');
    const bad = lines.find((l) => lineErrors(l).length);
    if (bad) return setError(`Dòng “${bad.product.name}” thiếu/sai: ${lineErrors(bad).join(', ')}`);

    if (post) {
      const ok = await confirm({
        title: 'Lưu và ghi sổ phiếu nhập?',
        message: (
          <>
            <p>
              Hệ thống sẽ tạo <b>{lines.length} lô hàng</b> và cộng tồn kho, tổng giá trị <b>{formatMoney(total)}</b>.
            </p>
            <p>
              <b>Phiếu đã ghi sổ không thể sửa hay hủy.</b> Nếu sai, phải lập bút toán điều chỉnh kho.
            </p>
          </>
        ),
        confirmText: 'Ghi sổ',
      });
      if (ok === null) return;
    }

    setSaving(true);
    try {
      const body = {
        supplierId: supplierId || null,
        ...(code.trim() ? { code: code.trim() } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
        ...(receivedDate && receivedDate !== todayVN() ? { receivedAt: `${receivedDate}T12:00:00+07:00` } : {}),
        lines: lines.map((l) => ({
          productId: l.product.id,
          quantity: parseNum(l.quantity),
          unitCost: Math.round(parseNum(l.unitCost)),
          lotCode: l.lotCode.trim() || null,
          expiryDate: l.expiryDate || null,
        })),
      };
      const receipt = await api<PurchaseReceipt>(`/stores/${storeId}/purchase-receipts`, { method: 'POST', body });
      if (post) {
        try {
          await api(`/purchase-receipts/${receipt.id}/post`, { method: 'POST' });
          toast.success(`Đã ghi sổ phiếu ${receipt.code}`);
        } catch (e) {
          toast.error(`Đã lưu nháp ${receipt.code} nhưng ghi sổ lỗi: ${errorMessage(e)}`);
        }
      } else {
        toast.success(`Đã lưu phiếu nháp ${receipt.code}`);
      }
      router.push(`/purchases/${receipt.id}`);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  if (!canReceive) return <ErrorState error={new ApiError('Cần vai trò chủ cửa hàng, quản lý hoặc thủ kho', 403)} />;

  return (
    <>
      <PageHeader
        title="Tạo phiếu nhập"
        subtitle={
          <>
            <Link href="/purchases">← Danh sách phiếu nhập</Link>
          </>
        }
      />
      {fromSuggestion && (
        <InfoBox tone="green" title="Điền sẵn từ gợi ý nhập hàng.">
          Số lượng theo gợi ý; đơn giá lấy theo lần nhập gần nhất (nếu có). Kiểm tra lại, nhập hạn dùng cho hàng có HSD rồi lưu.
        </InfoBox>
      )}

      <div className="card">
        <div className="form-grid">
          <Field label="Nhà cung cấp">
            <div className="inline-form">
              <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                <option value="">— Không chọn —</option>
                {suppliers.data?.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                    {s.phone ? ` · ${s.phone}` : ''}
                  </option>
                ))}
              </select>
              <button type="button" className="btn" onClick={() => setShowSupplier(true)}>
                + Mới
              </button>
            </div>
          </Field>
          <Field label="Ngày nhận hàng">
            <input type="date" value={receivedDate} max={todayVN()} onChange={(e) => setReceivedDate(e.target.value)} />
          </Field>
          <Field label="Mã phiếu" hint="Trống = hệ thống tự sinh">
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="PN-…" />
          </Field>
          <Field label="Ghi chú" className="span-3">
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Số hóa đơn NCC, người giao…" />
          </Field>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h2>Hàng nhập</h2>
          <span className="muted small">Số lượng tính theo đơn vị cơ sở (lon, hộp, kg…)</span>
        </div>
        <ProductPicker onPick={(p) => addProduct(p)} />
        {lines.length === 0 ? (
          <div className="state empty">Chưa có dòng hàng. Tìm sản phẩm ở ô trên để thêm.</div>
        ) : (
          <div className="table-wrap">
            <table className="table compact lines-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Sản phẩm</th>
                  <th className="num">Số lượng</th>
                  <th className="num">Đơn giá nhập</th>
                  <th>Mã lô</th>
                  <th>Hạn dùng</th>
                  <th className="num">Thành tiền</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {lines.map((l, i) => {
                  const errs = submitted ? lineErrors(l) : [];
                  const amount = (parseNum(l.quantity) || 0) * (parseNum(l.unitCost) || 0);
                  return (
                    <tr key={l.key} className={errs.length ? 'row-error' : undefined}>
                      <td className="muted">{i + 1}</td>
                      <td>
                        <strong>{l.product.name}</strong>
                        <div className="muted small">
                          {l.product.sku} · {l.product.baseUnit}
                        </div>
                      </td>
                      <td>
                        <input className={`num${errs.includes('số lượng') ? ' invalid' : ''}`} inputMode="decimal" value={l.quantity} onChange={(e) => update(l.key, { quantity: e.target.value })} />
                      </td>
                      <td>
                        <input className={`num${errs.includes('đơn giá') ? ' invalid' : ''}`} inputMode="numeric" value={l.unitCost} onChange={(e) => update(l.key, { unitCost: e.target.value })} />
                      </td>
                      <td>
                        <input value={l.lotCode} onChange={(e) => update(l.key, { lotCode: e.target.value })} placeholder="tùy chọn" />
                      </td>
                      <td>
                        {l.product.tracksExpiry ? (
                          <input type="date" className={errs.includes('hạn dùng') ? 'invalid' : undefined} value={l.expiryDate} onChange={(e) => update(l.key, { expiryDate: e.target.value })} title="Bắt buộc: sản phẩm theo dõi hạn dùng" />
                        ) : (
                          <span className="muted small">không theo dõi</span>
                        )}
                        {l.product.tracksExpiry && <em className="req"> *</em>}
                      </td>
                      <td className="num">{formatMoney(amount)}</td>
                      <td>
                        <button className="icon-btn" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} aria-label="Xóa dòng">
                          ×
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={6} className="num">
                    <b>Tổng cộng</b>
                  </td>
                  <td className="num">
                    <b>{formatMoney(total)}</b>
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      <InfoBox tone="amber" title="Lưu ý:">
        Phiếu <b>nháp</b> chưa cộng tồn và không sửa được sau khi lưu (sai thì hủy phiếu nháp rồi tạo lại). <b>Ghi sổ</b> sẽ sinh lô, cộng tồn — sau đó phiếu bị khóa vĩnh viễn.
      </InfoBox>
      {error && <div className="form-error">{error}</div>}
      <div className="form-actions">
        <Link href="/purchases" className="btn">
          Hủy bỏ
        </Link>
        <button className="btn" disabled={saving} onClick={() => save(false)}>
          Lưu nháp
        </button>
        <button className="btn btn-primary" disabled={saving} onClick={() => save(true)}>
          {saving ? 'Đang lưu…' : 'Lưu & ghi sổ'}
        </button>
      </div>

      {showSupplier && (
        <SupplierModal
          onClose={() => setShowSupplier(false)}
          onCreated={(s) => {
            setShowSupplier(false);
            suppliers.setData([...(suppliers.data ?? []), s]);
            setSupplierId(s.id);
            toast.success(`Đã thêm nhà cung cấp ${s.name}`);
          }}
        />
      )}
    </>
  );
}
