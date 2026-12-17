'use client';

import { useState } from 'react';
import { BarChart, HBar } from '@/components/BarChart';
import { useSession } from '@/components/SessionContext';
import { useToast } from '@/components/Toast';
import { AsyncBlock, PageHeader, StatCard } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { addDays, dayRange, formatDate, formatMoney, formatQty, PAYMENT_LABELS, todayVN } from '@/lib/format';
import { useApi } from '@/lib/useApi';
import type { SalesReport, TopProduct } from '@/lib/types';

export default function ReportsPage() {
  const { storeId } = useSession();
  const toast = useToast();
  const today = todayVN();
  const [from, setFrom] = useState(addDays(today, -6));
  const [to, setTo] = useState(today);
  const [refreshing, setRefreshing] = useState(false);

  // API: `to` không tính → gửi to + 1 ngày để khoảng chọn bao gồm cả ngày cuối
  const query = { from, to: addDays(to, 1) };
  const sales = useApi(() => api<SalesReport>(`/stores/${storeId}/reports/sales`, { query }), [storeId, from, to]);
  const top = useApi(() => api<TopProduct[]>(`/stores/${storeId}/reports/top-products`, { query }), [storeId, from, to]);

  const preset = (kind: '7' | '30' | 'month' | 'lastMonth') => {
    if (kind === '7' || kind === '30') {
      setFrom(addDays(today, -(Number(kind) - 1)));
      setTo(today);
    } else if (kind === 'month') {
      setFrom(`${today.slice(0, 8)}01`);
      setTo(today);
    } else {
      const firstThis = `${today.slice(0, 8)}01`;
      const lastPrev = addDays(firstThis, -1);
      setFrom(`${lastPrev.slice(0, 8)}01`);
      setTo(lastPrev);
    }
  };

  const refresh = async () => {
    setRefreshing(true);
    try {
      await api(`/stores/${storeId}/reports/refresh`, { method: 'POST' });
      toast.success('Đã làm mới số liệu tổng hợp');
      sales.reload();
      top.reload();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Báo cáo bán hàng"
        subtitle="Doanh thu tính trên đơn hoàn tất (không gồm đơn đã hủy). Giá vốn và top sản phẩm lấy từ số liệu tổng hợp, tự cập nhật mỗi 5 phút."
        actions={
          <button className="btn" disabled={refreshing} onClick={refresh}>
            {refreshing ? 'Đang làm mới…' : 'Làm mới số liệu tổng hợp'}
          </button>
        }
      />
      <div className="toolbar">
        <label className="inline-label">
          Từ <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="inline-label">
          đến <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
        </label>
        <div className="btn-group">
          <button className="btn btn-sm" onClick={() => preset('7')}>
            7 ngày
          </button>
          <button className="btn btn-sm" onClick={() => preset('30')}>
            30 ngày
          </button>
          <button className="btn btn-sm" onClick={() => preset('month')}>
            Tháng này
          </button>
          <button className="btn btn-sm" onClick={() => preset('lastMonth')}>
            Tháng trước
          </button>
        </div>
      </div>

      <AsyncBlock state={sales}>
        {(s) => {
          const byDay = new Map(s.days.map((d) => [d.day, d]));
          const days = dayRange(from, to);
          const methods = Object.entries(s.byPaymentMethod).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0));
          const methodTotal = methods.reduce((t, [, v]) => t + (v ?? 0), 0);
          const margin = s.total.revenue ? Math.round((s.total.grossProfit / s.total.revenue) * 100) : 0;
          return (
            <>
              <div className="grid-4">
                <StatCard label="Doanh thu" value={formatMoney(s.total.revenue)} />
                <StatCard label="Số đơn" value={s.total.orders} hint={s.total.orders ? `TB ${formatMoney(Math.round(s.total.revenue / s.total.orders))}/đơn` : undefined} />
                <StatCard label="Giá vốn" value={formatMoney(s.total.cost)} />
                <StatCard label="Lãi gộp" value={formatMoney(s.total.grossProfit)} hint={`Biên lãi ${margin}%`} tone={s.total.grossProfit < 0 ? 'red' : undefined} />
              </div>

              {days.length <= 45 && (
                <div className="card">
                  <h2 className="card-title">Doanh thu theo ngày</h2>
                  <BarChart bars={days.map((d) => ({ label: `${d.slice(8)}/${d.slice(5, 7)}`, value: byDay.get(d)?.revenue ?? 0 }))} height={160} />
                </div>
              )}

              <div className="two-col">
                <div className="card no-pad">
                  <h2 className="card-title pad">Chi tiết theo ngày</h2>
                  {s.days.length === 0 ? (
                    <div className="state empty">Không có đơn trong khoảng này</div>
                  ) : (
                    <div className="table-wrap">
                      <table className="table compact">
                        <thead>
                          <tr>
                            <th>Ngày</th>
                            <th className="num">Đơn</th>
                            <th className="num">Doanh thu</th>
                            <th className="num">Giảm giá</th>
                            <th className="num">Giá vốn</th>
                            <th className="num">Lãi gộp</th>
                          </tr>
                        </thead>
                        <tbody>
                          {s.days.map((d) => (
                            <tr key={d.day}>
                              <td>{formatDate(d.day)}</td>
                              <td className="num">{d.orders}</td>
                              <td className="num">{formatMoney(d.revenue)}</td>
                              <td className="num">{d.discount ? formatMoney(d.discount) : '—'}</td>
                              <td className="num">{formatMoney(d.cost)}</td>
                              <td className={`num${d.grossProfit < 0 ? ' text-red' : ''}`}>{formatMoney(d.grossProfit)}</td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr>
                            <td>
                              <b>Tổng</b>
                            </td>
                            <td className="num">
                              <b>{s.total.orders}</b>
                            </td>
                            <td className="num">
                              <b>{formatMoney(s.total.revenue)}</b>
                            </td>
                            <td className="num">{formatMoney(s.days.reduce((t, d) => t + d.discount, 0))}</td>
                            <td className="num">
                              <b>{formatMoney(s.total.cost)}</b>
                            </td>
                            <td className="num">
                              <b>{formatMoney(s.total.grossProfit)}</b>
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  )}
                </div>

                <div className="card">
                  <h2 className="card-title">Theo phương thức thanh toán</h2>
                  {methods.length === 0 ? (
                    <div className="state empty">Chưa có thanh toán</div>
                  ) : (
                    <table className="table compact">
                      <tbody>
                        {methods.map(([m, v]) => (
                          <tr key={m}>
                            <td>{PAYMENT_LABELS[m] ?? m}</td>
                            <td style={{ width: '40%' }}>
                              <HBar value={v ?? 0} max={methodTotal} />
                            </td>
                            <td className="num">{formatMoney(v)}</td>
                            <td className="num muted">{methodTotal ? Math.round(((v ?? 0) / methodTotal) * 100) : 0}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </>
          );
        }}
      </AsyncBlock>

      <div className="card no-pad">
        <h2 className="card-title pad">Sản phẩm bán chạy (theo doanh thu)</h2>
        <AsyncBlock state={top} isEmpty={(d) => d.length === 0} empty="Chưa có dữ liệu. Nếu vừa có đơn mới, bấm “Làm mới số liệu tổng hợp”.">
          {(rows) => {
            const max = Math.max(...rows.map((r) => r.revenue));
            return (
              <div className="table-wrap">
                <table className="table compact">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Sản phẩm</th>
                      <th className="num">Số lượng</th>
                      <th className="num">Doanh thu</th>
                      <th />
                      <th className="num">Lãi gộp</th>
                      <th className="num">Biên</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={r.productId}>
                        <td className="muted">{i + 1}</td>
                        <td>
                          <strong>{r.name}</strong> <span className="muted small mono">{r.sku}</span>
                        </td>
                        <td className="num">
                          {formatQty(r.quantity)} <span className="muted">{r.baseUnit}</span>
                        </td>
                        <td className="num">{formatMoney(r.revenue)}</td>
                        <td style={{ width: '18%' }}>
                          <HBar value={r.revenue} max={max} tone="green" />
                        </td>
                        <td className="num">{formatMoney(r.grossProfit)}</td>
                        <td className="num muted">{r.revenue ? Math.round((r.grossProfit / r.revenue) * 100) : 0}%</td>
                      </tr>
                    ))}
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
