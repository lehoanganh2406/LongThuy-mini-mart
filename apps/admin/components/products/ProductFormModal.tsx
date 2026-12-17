'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Modal } from '@/components/Modal';
import { useSession } from '@/components/SessionContext';
import { useToast } from '@/components/Toast';
import { Field, InfoBox, Loading } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { formatMoney, formatQty, parseNum } from '@/lib/format';
import type { Barcode, Category, ProductDetail } from '@/lib/types';
import { useApi } from '@/lib/useApi';
import { isIllustration, mediaUrl, uploadImage } from '@/lib/image';

interface BarcodeDraft {
  barcode: string;
  unitName: string;
  unitFactor: string;
  salePrice: string;
}

interface FormState {
  categoryId: string;
  imageUrl: string;
  sku: string;
  name: string;
  baseUnit: string;
  salePrice: string;
  vatRate: string; // '' = không chịu thuế / không xác định
  tracksExpiry: boolean;
  nearExpiryDays: string;
  soldByWeight: boolean;
  pluCode: string;
  minStock: string;
  leadTimeDays: string;
  isActive: boolean;
}

const EMPTY: FormState = {
  categoryId: '',
  imageUrl: '',
  sku: '',
  name: '',
  baseUnit: '',
  salePrice: '',
  vatRate: '8',
  tracksExpiry: false,
  nearExpiryDays: '',
  soldByWeight: false,
  pluCode: '',
  minStock: '0',
  leadTimeDays: '',
  isActive: true,
};

const emptyBarcode = (): BarcodeDraft => ({ barcode: '', unitName: '', unitFactor: '1', salePrice: '' });

function fromProduct(p: ProductDetail): FormState {
  return {
    categoryId: p.categoryId ?? '',
    imageUrl: p.imageUrl ?? '',
    sku: p.sku,
    name: p.name,
    baseUnit: p.baseUnit,
    salePrice: String(p.salePrice),
    vatRate: p.vatRate === null ? '' : String(Number(p.vatRate)),
    tracksExpiry: p.tracksExpiry,
    nearExpiryDays: p.nearExpiryDays?.toString() ?? '',
    soldByWeight: p.soldByWeight,
    pluCode: p.pluCode ?? '',
    minStock: String(Number(p.minStock)),
    leadTimeDays: p.leadTimeDays?.toString() ?? '',
    isActive: p.isActive,
  };
}

interface Props {
  productId: string | null; // null = tạo mới
  storePrice?: number;
  onClose: () => void;
  onSaved: () => void;
}

export function ProductFormModal({ productId, storePrice, onClose, onSaved }: Props) {
  const categories = useApi(() => api<Category[]>('/categories'), []);
  const { storeId, store, canManage } = useSession();
  const toast = useToast();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [existing, setExisting] = useState<Barcode[]>([]);
  const [newCodes, setNewCodes] = useState<BarcodeDraft[]>(productId ? [] : [emptyBarcode()]);
  const [loading, setLoading] = useState(!!productId);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [storePriceInput, setStorePriceInput] = useState('');
  const [savingPrice, setSavingPrice] = useState(false);
  const [basePrice, setBasePrice] = useState<number | null>(null);

  const storePriceRef = useRef(storePrice);
  storePriceRef.current = storePrice;

  useEffect(() => {
    if (!productId) return;
    api<ProductDetail>(`/products/${productId}`)
      .then((p) => {
        const sp = storePriceRef.current;
        setForm(fromProduct(p));
        setExisting(p.barcodes);
        setBasePrice(p.salePrice);
        setStorePriceInput(sp !== undefined && sp !== p.salePrice ? String(sp) : '');
      })
      .catch((e) => setError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, [productId]);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));
  const setCode = (i: number, patch: Partial<BarcodeDraft>) => setNewCodes((xs) => xs.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  const optInt = (s: string) => (s.trim() === '' ? null : Math.round(parseNum(s)));

  const validate = (): string | null => {
    if (!form.sku.trim() || !form.name.trim() || !form.baseUnit.trim()) return 'Cần nhập mã SKU, tên và đơn vị cơ sở';
    const price = parseNum(form.salePrice);
    if (!Number.isFinite(price) || price < 0) return 'Giá bán không hợp lệ';
    if (form.soldByWeight && form.pluCode && !/^\d{5}$/.test(form.pluCode)) return 'Mã PLU gồm đúng 5 chữ số';
    for (const c of newCodes) {
      if (!c.barcode.trim() && !c.unitName.trim()) continue;
      if (!c.barcode.trim() || !c.unitName.trim()) return 'Mỗi mã vạch cần có mã và tên quy cách';
      const f = parseNum(c.unitFactor);
      if (!(f > 0)) return `Hệ số quy đổi của mã ${c.barcode} phải > 0`;
    }
    return null;
  };

  const barcodeBody = (c: BarcodeDraft) => ({
    barcode: c.barcode.trim(),
    unitName: c.unitName.trim(),
    unitFactor: parseNum(c.unitFactor),
    salePrice: c.salePrice.trim() === '' ? null : Math.round(parseNum(c.salePrice)),
  });

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const v = validate();
    if (v) return setError(v);
    setError(null);
    setSaving(true);
    const body = {
      categoryId: form.categoryId || null,
      imageUrl: form.imageUrl.trim() || null,
      sku: form.sku.trim(),
      name: form.name.trim(),
      baseUnit: form.baseUnit.trim(),
      salePrice: Math.round(parseNum(form.salePrice)),
      vatRate: form.vatRate === '' ? null : Number(form.vatRate),
      tracksExpiry: form.tracksExpiry,
      nearExpiryDays: form.tracksExpiry ? optInt(form.nearExpiryDays) : null,
      soldByWeight: form.soldByWeight,
      pluCode: form.soldByWeight && form.pluCode.trim() ? form.pluCode.trim() : null,
      minStock: parseNum(form.minStock) || 0,
      leadTimeDays: optInt(form.leadTimeDays),
    };
    const codes = newCodes.filter((c) => c.barcode.trim()).map(barcodeBody);
    try {
      if (!productId) {
        await api('/products', { method: 'POST', body: { ...body, barcodes: codes } });
        toast.success(`Đã tạo sản phẩm ${body.name}`);
      } else {
        await api(`/products/${productId}`, { method: 'PATCH', body: { ...body, isActive: form.isActive } });
        for (const c of codes) await api(`/products/${productId}/barcodes`, { method: 'POST', body: c });
        toast.success(`Đã lưu ${body.name}`);
      }
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const saveStorePrice = async () => {
    if (!productId) return;
    const p = parseNum(storePriceInput);
    if (!Number.isFinite(p) || p < 0) return toast.error('Giá riêng không hợp lệ');
    setSavingPrice(true);
    try {
      await api(`/stores/${storeId}/products/${productId}/price`, { method: 'PUT', body: { salePrice: Math.round(p) } });
      toast.success(`Đã đặt giá ${formatMoney(p)} tại ${store.name}`);
      onSaved();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSavingPrice(false);
    }
  };

  const readOnly = !canManage;

  return (
    <Modal
      title={productId ? `Sửa sản phẩm${form.name ? `: ${form.name}` : ''}` : 'Thêm sản phẩm'}
      onClose={onClose}
      size="lg"
      footer={
        <>
          <button className="btn" onClick={onClose} type="button">
            Đóng
          </button>
          {!readOnly && (
            <button className="btn btn-primary" form="product-form" disabled={saving || loading}>
              {saving ? 'Đang lưu…' : productId ? 'Lưu thay đổi' : 'Tạo sản phẩm'}
            </button>
          )}
        </>
      }
    >
      {loading ? (
        <Loading />
      ) : (
        <form id="product-form" onSubmit={onSubmit} className="form-stack">
          {readOnly && <InfoBox tone="amber">Chỉ chủ cửa hàng / quản lý được sửa danh mục.</InfoBox>}
          <fieldset disabled={readOnly} className="plain">
            <div className="form-grid">
              <Field label="Mã SKU" required>
                <input value={form.sku} onChange={(e) => set('sku', e.target.value)} />
              </Field>
              <Field label="Tên sản phẩm" required className="span-2">
                <input value={form.name} onChange={(e) => set('name', e.target.value)} />
              </Field>
              <Field
                label="Ảnh sản phẩm"
                className="span-2"
                hint="Hiển thị trên website. Trên điện thoại, bấm “Chụp / chọn ảnh” để mở camera. Ảnh tự thu nhỏ trước khi tải lên."
              >
                <div className="image-field">
                  <div className="image-preview">
                    {form.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={mediaUrl(form.imageUrl)} alt="" />
                    ) : (
                      <span className="muted">Chưa có ảnh</span>
                    )}
                    {isIllustration(form.imageUrl) && <span className="image-note">Ảnh minh họa</span>}
                  </div>
                  <div className="image-actions">
                    <label className={`btn${uploading ? ' disabled' : ''}`}>
                      {uploading ? 'Đang tải ảnh…' : '📷 Chụp / chọn ảnh'}
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        hidden
                        disabled={uploading}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          setUploading(true);
                          try {
                            set('imageUrl', await uploadImage(file));
                            toast.success('Đã tải ảnh — bấm Lưu để áp dụng');
                          } catch (err) {
                            toast.error(errorMessage(err));
                          } finally {
                            setUploading(false);
                          }
                        }}
                      />
                    </label>
                    {form.imageUrl && (
                      <button type="button" className="btn btn-ghost" onClick={() => set('imageUrl', '')}>
                        Bỏ ảnh
                      </button>
                    )}
                    <input
                      className="image-url"
                      placeholder="…hoặc dán link ảnh https://"
                      value={form.imageUrl.startsWith('/') ? '' : form.imageUrl}
                      onChange={(e) => set('imageUrl', e.target.value)}
                    />
                  </div>
                </div>
              </Field>
              <Field label="Nhóm hàng">
                <select value={form.categoryId} onChange={(e) => set('categoryId', e.target.value)}>
                  <option value="">— Chưa phân nhóm —</option>
                  {categories.data?.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Đơn vị cơ sở" required hint="Đơn vị nhỏ nhất để tính tồn: lon, hộp, kg…">
                <input value={form.baseUnit} onChange={(e) => set('baseUnit', e.target.value)} />
              </Field>
              <Field label="Giá bán (đ / đơn vị cơ sở)" required>
                <input inputMode="numeric" value={form.salePrice} onChange={(e) => set('salePrice', e.target.value)} />
              </Field>
              <Field label="Thuế suất GTGT">
                <select value={form.vatRate} onChange={(e) => set('vatRate', e.target.value)}>
                  <option value="">Không chịu thuế / KCT</option>
                  <option value="0">0%</option>
                  <option value="5">5%</option>
                  <option value="8">8%</option>
                  <option value="10">10%</option>
                </select>
              </Field>
              <Field label="Tồn tối thiểu" hint="Dưới mức này sẽ cảnh báo cần nhập">
                <input inputMode="decimal" value={form.minStock} onChange={(e) => set('minStock', e.target.value)} />
              </Field>
              <Field label="Thời gian chờ hàng (ngày)" hint="Từ lúc đặt đến khi hàng về; trống = 2 ngày">
                <input inputMode="numeric" value={form.leadTimeDays} onChange={(e) => set('leadTimeDays', e.target.value)} />
              </Field>
            </div>

            <div className="form-grid">
              <div className="check-block">
                <label className="check">
                  <input type="checkbox" checked={form.tracksExpiry} onChange={(e) => set('tracksExpiry', e.target.checked)} />
                  Theo dõi hạn sử dụng
                </label>
                {form.tracksExpiry && (
                  <Field label="Cảnh báo cận date trước (ngày)" hint="Trống = 7 ngày">
                    <input inputMode="numeric" value={form.nearExpiryDays} onChange={(e) => set('nearExpiryDays', e.target.value)} />
                  </Field>
                )}
              </div>
              <div className="check-block">
                <label className="check">
                  <input type="checkbox" checked={form.soldByWeight} onChange={(e) => set('soldByWeight', e.target.checked)} />
                  Hàng cân (bán theo trọng lượng)
                </label>
                {form.soldByWeight && (
                  <Field label="Mã PLU (5 số)" hint="Mã trong tem cân EAN-13: 2x PPPPP WWWWW C">
                    <input inputMode="numeric" maxLength={5} value={form.pluCode} onChange={(e) => set('pluCode', e.target.value.replace(/\D/g, ''))} />
                  </Field>
                )}
              </div>
              {productId && (
                <div className="check-block">
                  <label className="check">
                    <input type="checkbox" checked={form.isActive} onChange={(e) => set('isActive', e.target.checked)} />
                    Đang kinh doanh
                  </label>
                </div>
              )}
            </div>

            <h3 className="subsection">Mã vạch & quy cách bán</h3>
            <p className="muted small">
              Mỗi mã vạch là một quy cách: vd. “lon” hệ số 1, “thùng 24” hệ số 24. Giá riêng để trống = giá bán × hệ số.
            </p>
            <table className="table compact">
              <thead>
                <tr>
                  <th>Mã vạch</th>
                  <th>Quy cách</th>
                  <th className="num">Hệ số</th>
                  <th className="num">Giá riêng</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {existing.map((b) => (
                  <tr key={b.id}>
                    <td className="mono">{b.barcode}</td>
                    <td>{b.unitName}</td>
                    <td className="num">{formatQty(b.unitFactor)}</td>
                    <td className="num">{b.salePrice !== null ? formatMoney(b.salePrice) : <span className="muted">tự tính</span>}</td>
                    <td className="muted small">đã lưu</td>
                  </tr>
                ))}
                {newCodes.map((c, i) => (
                  <tr key={`n${i}`}>
                    <td>
                      <input value={c.barcode} onChange={(e) => setCode(i, { barcode: e.target.value })} placeholder="893…" />
                    </td>
                    <td>
                      <input value={c.unitName} onChange={(e) => setCode(i, { unitName: e.target.value })} placeholder={form.baseUnit || 'lon'} />
                    </td>
                    <td>
                      <input className="num" inputMode="decimal" value={c.unitFactor} onChange={(e) => setCode(i, { unitFactor: e.target.value })} />
                    </td>
                    <td>
                      <input className="num" inputMode="numeric" value={c.salePrice} onChange={(e) => setCode(i, { salePrice: e.target.value })} placeholder="tự tính" />
                    </td>
                    <td>
                      <button type="button" className="icon-btn" onClick={() => setNewCodes((xs) => xs.filter((_, j) => j !== i))} aria-label="Xóa dòng">
                        ×
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button type="button" className="btn btn-sm" onClick={() => setNewCodes((xs) => [...xs, emptyBarcode()])}>
              + Thêm mã vạch
            </button>
            {productId && existing.length > 0 && <p className="muted small">Mã đã lưu không sửa/xóa được ở đây (đã dùng trên POS).</p>}
          </fieldset>

          {error && <div className="form-error">{error}</div>}
        </form>
      )}

      {productId && !loading && canManage && (
        <div className="store-price-box">
          <h3 className="subsection">Giá riêng tại {store.name}</h3>
          <p className="muted small">
            Giá chung: <b>{formatMoney(basePrice)}</b>. Giá áp dụng tại cửa hàng này: <b>{formatMoney(storePrice ?? basePrice)}</b>. Đặt giá riêng để ghi đè cho riêng cửa hàng.
          </p>
          <div className="inline-form">
            <input inputMode="numeric" value={storePriceInput} onChange={(e) => setStorePriceInput(e.target.value)} placeholder="Giá riêng (đ)" />
            <button type="button" className="btn" disabled={savingPrice || !storePriceInput.trim()} onClick={saveStorePrice}>
              {savingPrice ? 'Đang lưu…' : 'Lưu giá riêng'}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
