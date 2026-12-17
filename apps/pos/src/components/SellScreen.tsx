/**
 * Màn bán hàng — ưu tiên bàn phím & máy quét USB (máy quét gõ dãy số rồi Enter).
 * Ô quét luôn giữ focus. Phím tắt: F2 tìm hàng · F4 giảm giá đơn · F9 thanh toán ·
 * ↑↓ chọn dòng · +/− đổi số lượng · Delete xóa dòng · Esc hủy đơn.
 * Có thể gõ "3*893..." để quét 3 cái một lần.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { lookupBarcode, type ScanHit } from '../barcode';
import { addHit, cartTotals, changeQty, lineGross, lineTotal, removeLine, setLineDiscount, setQty, type CartLine } from '../cart';
import { catalogStore } from '../catalog';
import type { LocalShift, OutboxOrder } from '../db';
import { formatQty, formatVnd, parseQtyMilli } from '../money';
import { checkout } from '../orders';
import { printNew } from '../print';
import { toast, useStore } from '../store';
import { setStockConfirmHandler, type StockConfirmInfo } from '../sync';
import type { PaymentPayload } from '../types';
import { ConfirmModal, PromptModal, beepError, isModalOpen } from './common';
import { PaymentModal } from './PaymentModal';
import { SearchModal } from './SearchModal';

type Dialog =
  | { kind: 'search'; initial: string }
  | { kind: 'pay' }
  | { kind: 'qty'; key: string }
  | { kind: 'lineDiscount'; key: string }
  | { kind: 'orderDiscount' }
  | { kind: 'clear' }
  | null;

interface Props {
  storeId: string;
  storeName: string;
  deviceId: string;
  cashierName: string;
  shift: LocalShift;
  onCheckedOut: (o: OutboxOrder) => void;
}

export function SellScreen(props: Props) {
  const { index } = useStore(catalogStore);
  const [lines, setLines] = useState<CartLine[]>([]);
  const [orderDiscount, setOrderDiscount] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [scan, setScan] = useState('');
  const [busy, setBusy] = useState(false);
  const [stockAsk, setStockAsk] = useState<{ info: StockConfirmInfo; resolve: (v: boolean | null) => void } | null>(null);
  const scanRef = useRef<HTMLInputElement>(null);
  const cartRef = useRef<HTMLDivElement>(null);

  const totals = cartTotals(lines, orderDiscount);

  // Ref để handler hỏi thiếu hàng (gọi từ sync.ts) đọc được trạng thái mới nhất
  const viewRef = useRef({ lines, dialog });
  viewRef.current = { lines, dialog };

  /**
   * Server báo thiếu hàng cho đơn vừa thanh toán. Chỉ hỏi nếu thu ngân vẫn đang "nhìn" đơn đó
   * (chưa quét hàng cho khách sau, không mở hộp thoại khác); ngược lại trả null → sync.ts
   * xử lý như đồng bộ nền (gửi lại với offline=true). Không trả lời sau 60s cũng coi như null.
   */
  useEffect(() => {
    setStockConfirmHandler(async (info) => {
      // chờ React vẽ xong việc xóa giỏ sau thanh toán rồi mới đọc trạng thái màn hình
      await new Promise((r) => setTimeout(r, 100));
      const v = viewRef.current;
      if (v.lines.length > 0 || v.dialog) return null;
      return new Promise<boolean | null>((resolve) => {
        const timer = setTimeout(() => {
          setStockAsk(null);
          resolve(null);
        }, 60_000);
        setStockAsk({
          info,
          resolve: (ans) => {
            clearTimeout(timer);
            setStockAsk(null);
            resolve(ans);
          },
        });
      });
    });
    return () => setStockConfirmHandler(null);
  }, []);

  const focusScan = useCallback(() => {
    if (!isModalOpen()) scanRef.current?.focus();
  }, []);

  // Giữ focus ở ô quét sau mỗi thao tác
  useEffect(() => {
    if (!dialog && !stockAsk) focusScan();
  }, [dialog, stockAsk, lines, focusScan]);

  const add = useCallback((hit: ScanHit, qtyMilli = 1000) => {
    setLines((ls) => {
      const r = addHit(ls, hit, qtyMilli);
      setSelected(r.key);
      return r.lines;
    });
  }, []);

  function onScanSubmit() {
    const raw = scan.trim();
    setScan('');
    if (!raw) return;
    // "3*8930000000019" → số lượng 3
    const m = /^(\d+(?:[.,]\d+)?)\*(.+)$/.exec(raw);
    const qty = m ? parseQtyMilli(m[1]) : 1000;
    const code = m ? m[2].trim() : raw;
    const hit = lookupBarcode(index, code);
    if (hit) {
      add(hit, qty ?? 1000);
      return;
    }
    if (/^\d{6,}$/.test(code)) {
      beepError();
      toast(`Không tìm thấy mã ${code}${index.items.length === 0 ? ' (chưa có danh mục — cần có mạng để tải lần đầu)' : ''}`, 'error');
    } else {
      setDialog({ kind: 'search', initial: code });
    }
  }

  const doPay = useCallback(
    async (payments: PaymentPayload[]) => {
      if (busy) return;
      setBusy(true);
      try {
        const order = await checkout({
          storeId: props.storeId,
          storeName: props.storeName,
          shiftId: props.shift.id,
          deviceId: props.deviceId,
          cashierName: props.cashierName,
          lines,
          orderDiscount: totals.orderDiscount,
          payments,
        });
        // Đơn đã nằm an toàn trong IndexedDB → xóa giỏ, in hóa đơn ngay
        setLines([]);
        setOrderDiscount(0);
        setSelected(null);
        setDialog(null);
        props.onCheckedOut(order);
        printNew(order);
      } catch (e) {
        toast(`Không lưu được đơn: ${(e as Error).message}`, 'error', 8000);
      } finally {
        setBusy(false);
      }
    },
    [busy, lines, totals.orderDiscount, props],
  );

  // Phím tắt toàn màn hình
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isModalOpen() || e.defaultPrevented) return;
      const scanEmpty = scanRef.current?.value === '';
      const idx = lines.findIndex((l) => l.key === selected);
      switch (e.key) {
        case 'F2':
          e.preventDefault();
          setDialog({ kind: 'search', initial: '' });
          break;
        case 'F4':
          e.preventDefault();
          if (lines.length) setDialog({ kind: 'orderDiscount' });
          break;
        case 'F9':
          e.preventDefault();
          if (lines.length && totals.total > 0) setDialog({ kind: 'pay' });
          break;
        case 'Escape':
          if (lines.length) {
            e.preventDefault();
            setDialog({ kind: 'clear' });
          }
          break;
        case 'ArrowUp':
        case 'ArrowDown':
          if (!lines.length) break;
          e.preventDefault();
          setSelected(lines[Math.max(0, Math.min(lines.length - 1, (idx < 0 ? lines.length : idx) + (e.key === 'ArrowUp' ? -1 : 1)))].key);
          break;
        case '+':
        case '-':
          if (scanEmpty && selected) {
            e.preventDefault();
            setLines((ls) => changeQty(ls, selected, e.key === '+' ? 1000 : -1000));
          }
          break;
        case 'Delete':
          if (scanEmpty && selected) {
            e.preventDefault();
            setLines((ls) => removeLine(ls, selected));
            setSelected(null);
          }
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lines, selected, totals.total]);

  useEffect(() => {
    cartRef.current?.querySelector('.cart-row.selected')?.scrollIntoView({ block: 'nearest' });
  }, [selected, lines.length]);

  const qtyLine = dialog?.kind === 'qty' ? lines.find((l) => l.key === dialog.key) : undefined;
  const discLine = dialog?.kind === 'lineDiscount' ? lines.find((l) => l.key === dialog.key) : undefined;

  return (
    <div className="sell">
      <section className="sell-main">
        <div className="scan-bar">
          <input
            ref={scanRef}
            className="input scan-input"
            placeholder="Quét mã vạch hoặc gõ tên hàng rồi Enter…"
            value={scan}
            onChange={(e) => setScan(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                onScanSubmit();
              }
            }}
            onBlur={() => {
              // máy quét gõ vào ô đang focus → kéo focus về ô quét nếu không có hộp thoại
              setTimeout(() => {
                const a = document.activeElement;
                if (!isModalOpen() && (!a || a === document.body)) focusScan();
              }, 0);
            }}
            autoComplete="off"
            spellCheck={false}
          />
          <button type="button" className="btn btn-lg" onClick={() => setDialog({ kind: 'search', initial: scan })}>
            Tìm hàng <kbd>F2</kbd>
          </button>
        </div>

        <div className="cart" ref={cartRef}>
          {lines.length === 0 ? (
            <div className="cart-empty">
              <p>Chưa có hàng trong giỏ</p>
              <p className="muted">Quét mã vạch để bắt đầu</p>
            </div>
          ) : (
            <table className="cart-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Tên hàng</th>
                  <th>ĐVT</th>
                  <th className="num">Đơn giá</th>
                  <th className="center">Số lượng</th>
                  <th className="num">Giảm</th>
                  <th className="num">Thành tiền</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {lines.map((l, i) => (
                  <tr key={l.key} className={`cart-row ${l.key === selected ? 'selected' : ''}`} onClick={() => setSelected(l.key)}>
                    <td className="muted">{i + 1}</td>
                    <td>
                      <div className="line-name">{l.name}</div>
                      <div className="muted small">{l.sku}</div>
                    </td>
                    <td>{l.unitName}</td>
                    <td className="num">{formatVnd(l.unitPrice)}</td>
                    <td className="center">
                      <div className="qty">
                        <button type="button" className="btn btn-qty" onClick={() => setLines((ls) => changeQty(ls, l.key, -1000))} aria-label="Giảm">
                          −
                        </button>
                        <button type="button" className="qty-value" onClick={() => setDialog({ kind: 'qty', key: l.key })} title="Sửa số lượng">
                          {formatQty(l.qtyMilli)}
                        </button>
                        <button type="button" className="btn btn-qty" onClick={() => setLines((ls) => changeQty(ls, l.key, 1000))} aria-label="Tăng">
                          +
                        </button>
                      </div>
                    </td>
                    <td className="num">
                      <button type="button" className="btn-link" onClick={() => setDialog({ kind: 'lineDiscount', key: l.key })}>
                        {l.discount ? `-${formatVnd(l.discount)}` : 'Giảm'}
                      </button>
                    </td>
                    <td className="num strong">{formatVnd(lineTotal(l))}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-icon btn-remove"
                        onClick={(e) => {
                          e.stopPropagation();
                          setLines((ls) => removeLine(ls, l.key));
                        }}
                        aria-label="Xóa dòng"
                      >
                        ×
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      <aside className="sell-side">
        <div className="totals">
          <div className="t-row">
            <span>Số dòng</span>
            <span>{lines.length}</span>
          </div>
          <div className="t-row">
            <span>Tiền hàng</span>
            <span>{formatVnd(totals.subtotal + totals.lineDiscounts)}</span>
          </div>
          {totals.lineDiscounts > 0 && (
            <div className="t-row">
              <span>Giảm giá dòng</span>
              <span>-{formatVnd(totals.lineDiscounts)}</span>
            </div>
          )}
          <div className="t-row">
            <span>Giảm giá đơn</span>
            <button type="button" className="btn-link" disabled={!lines.length} onClick={() => setDialog({ kind: 'orderDiscount' })}>
              {totals.orderDiscount ? `-${formatVnd(totals.orderDiscount)}` : 'Thêm'} <kbd>F4</kbd>
            </button>
          </div>
          <div className="t-total">
            <span>Khách trả</span>
            <strong>{formatVnd(totals.total)}</strong>
          </div>
        </div>
        <button
          type="button"
          className="btn btn-primary btn-pay"
          disabled={!lines.length || totals.total <= 0 || busy}
          onClick={() => setDialog({ kind: 'pay' })}
        >
          Thanh toán <kbd>F9</kbd>
        </button>
        <button type="button" className="btn btn-lg btn-block" disabled={!lines.length} onClick={() => setDialog({ kind: 'clear' })}>
          Hủy đơn <kbd>Esc</kbd>
        </button>
        <div className="shortcut-help muted small">
          ↑↓ chọn dòng · +/− số lượng · Delete xóa dòng · “3*mã” quét 3 cái
        </div>
      </aside>

      {dialog?.kind === 'search' && (
        <SearchModal
          initial={dialog.initial}
          onClose={() => setDialog(null)}
          onPick={(hit) => {
            add(hit);
            setDialog(null);
          }}
        />
      )}
      {dialog?.kind === 'pay' && <PaymentModal total={totals.total} onClose={() => setDialog(null)} onConfirm={doPay} />}
      {qtyLine && (
        <PromptModal
          title={`Số lượng — ${qtyLine.name}`}
          label={`Số lượng (${qtyLine.unitName})`}
          initial={formatQty(qtyLine.qtyMilli)}
          hint={qtyLine.soldByWeight || qtyLine.fromScale ? 'Hàng cân: nhập số lẻ, vd 1,25' : undefined}
          onClose={() => setDialog(null)}
          onSubmit={(v) => {
            let m = parseQtyMilli(v);
            if (m == null) return toast('Số lượng không hợp lệ', 'error');
            if (!qtyLine.soldByWeight && !qtyLine.fromScale) m = Math.max(1000, Math.round(m / 1000) * 1000);
            setLines((ls) => setQty(ls, qtyLine.key, m!));
            setDialog(null);
          }}
        />
      )}
      {discLine && (
        <PromptModal
          title={`Giảm giá dòng — ${discLine.name}`}
          label={`Số tiền giảm (tối đa ${formatVnd(lineGross(discLine))})`}
          initial={String(discLine.discount)}
          money
          onClose={() => setDialog(null)}
          onSubmit={(v) => {
            setLines((ls) => setLineDiscount(ls, discLine.key, Number(v)));
            setDialog(null);
          }}
        />
      )}
      {dialog?.kind === 'orderDiscount' && (
        <PromptModal
          title="Giảm giá đơn"
          label={`Số tiền giảm (tối đa ${formatVnd(totals.subtotal)})`}
          initial={String(orderDiscount)}
          money
          onClose={() => setDialog(null)}
          onSubmit={(v) => {
            setOrderDiscount(Math.min(Number(v) || 0, totals.subtotal));
            setDialog(null);
          }}
        />
      )}
      {dialog?.kind === 'clear' && (
        <ConfirmModal
          title="Hủy đơn đang bán?"
          message="Toàn bộ hàng trong giỏ sẽ bị xóa."
          confirmText="Hủy đơn"
          danger
          onCancel={() => setDialog(null)}
          onConfirm={() => {
            setLines([]);
            setOrderDiscount(0);
            setSelected(null);
            setDialog(null);
          }}
        />
      )}
      {stockAsk && (
        <ConfirmModal
          title="Thiếu hàng"
          message={
            <>
              <p>
                Hệ thống báo thiếu hàng <strong>{stockAsk.info.productName}</strong> (còn {formatQty(Math.round(Number(stockAsk.info.available) * 1000))}).
                Vẫn bán?
              </p>
              <p className="muted small">Đơn {stockAsk.info.orderNo} đã in. Chọn “Vẫn bán” để ghi nhận (tồn kho sẽ âm và được cảnh báo cho quản lý).</p>
            </>
          }
          confirmText="Vẫn bán"
          cancelText="Không bán"
          onCancel={() => stockAsk.resolve(false)}
          onConfirm={() => stockAsk.resolve(true)}
        />
      )}
    </div>
  );
}
