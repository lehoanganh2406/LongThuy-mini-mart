'use client';

import Link from 'next/link';
import { BarChart } from '@/components/BarChart';
import { useSession } from '@/components/SessionContext';
import { AlertCard, AsyncBlock, PageHeader, StatCard } from '@/components/ui';
import { api } from '@/lib/api';
import { addDays, dayRange, formatDate, formatMoney, todayVN } from '@/lib/format';
import { useApi } from '@/lib/useApi';
import type { Dashboard, SalesReport } from '@/lib/types';

const WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

export default function DashboardPage() {
  const { storeId, store } = useSession();
  const today = todayVN();
  const from = addDays(today, -6);

  const dash = useApi(() => api<Dashboard>(`/stores/${storeId}/reports/dashboard`), [storeId]);
  const sales = useApi(
    () => api<SalesReport>(`/stores/${storeId}/reports/sales`, { query: { from, to: addDays(today, 1) } }),
    [storeId, from, today],
  );

  return (
    <>
      <PageHeader
        title="Tổng quan"
        subtitle={`${store.name} · hôm nay ${formatDate(today)}`}
        actions={
          <button className="btn" onClick={() => (dash.reload(), sales.reload())}>
            Làm mới
          </button>
        }
      />

      <AsyncBlock state={dash}>
        {(d) => (
          <>
            <div className="grid-4">
              <StatCard label="Doanh thu hôm nay" value={formatMoney(d.today.revenue)} hint={d.today.voided ? `${d.today.voided} đơn đã hủy (không tính)` : undefined} />
              <StatCard label="Số đơn" value={d.today.orders} />
              <StatCard label="Giá trị TB / đơn" value={formatMoney(d.today.avgBasket)} />
              <StatCard
                label="Lãi gộp"
                value={formatMoney(d.today.grossProfit)}
                hint={d.today.revenue ? `Biên ${Math.round((d.today.grossProfit / d.today.revenue) * 100)}% · giá vốn ${formatMoney(d.today.cost)}` : `Giá vốn ${formatMoney(d.today.cost)}`}
                tone={d.today.grossProfit < 0 ? 'red' : undefined}
              />
            </div>

            <h2 className="section-title">Cần chú ý</h2>
            <div className="grid-alerts">
              <AlertCard href="/stock?belowMin=1" tone="amber" count={d.alerts.lowStock} label="Hàng dưới tồn tối thiểu" desc="Xem danh sách và gợi ý nhập hàng" />
              <AlertCard href="/stock?negative=1" tone="red" count={d.alerts.negativeStock} label="Tồn âm / lệch kho" desc="Bán vượt tồn (thường do đơn offline) — cần kiểm tra" />
              <AlertCard href="/suggestions?tab=clearance" tone="amber" count={d.alerts.nearExpiry} label="Lô cận date" desc="Xem gợi ý xả hàng trước khi phải hủy" />
              <AlertCard href="/invoices?status=pending" tone="blue" count={d.alerts.invoicesPending} label="Hóa đơn chờ phát hành" desc="Đang chờ / đang gửi sang nhà cung cấp" />
              <AlertCard href="/invoices?problem=1" tone="red" count={d.alerts.invoicesProblem} label="Hóa đơn lỗi / không rõ" desc="Cần xử lý hoặc đang đối soát" />
            </div>
          </>
        )}
      </AsyncBlock>

      <div className="card">
        <div className="card-head">
          <h2>Doanh thu 7 ngày</h2>
          <Link href="/reports" className="btn btn-link">
            Xem báo cáo ›
          </Link>
        </div>
        <AsyncBlock state={sales}>
          {(s) => {
            const byDay = new Map(s.days.map((d) => [d.day, d]));
            const bars = dayRange(from, today).map((day) => {
              const wd = WEEKDAYS[new Date(`${day}T00:00:00Z`).getUTCDay()];
              return {
                label: `${wd} ${day.slice(8)}/${day.slice(5, 7)}`,
                value: byDay.get(day)?.revenue ?? 0,
                sub: `${byDay.get(day)?.orders ?? 0} đơn`,
              };
            });
            return (
              <>
                <BarChart bars={bars} />
                <div className="chart-foot muted">
                  Tổng 7 ngày: <b>{formatMoney(s.total.revenue)}</b> · {s.total.orders} đơn · lãi gộp {formatMoney(s.total.grossProfit)}
                </div>
              </>
            );
          }}
        </AsyncBlock>
      </div>
    </>
  );
}
