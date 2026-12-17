import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { DB, type Database } from '../../infra/database/database.module';
import { clearanceSuggestions, reorderSuggestion } from './suggestions';

const DEFAULT_LEAD_DAYS = 2;
const num = (v: unknown) => Number(v ?? 0);

@Injectable()
export class ReportingService {
  constructor(@Inject(DB) private readonly db: Database) {}

  /** Làm mới materialized view (job định kỳ hoặc bấm tay). CONCURRENTLY → không khóa người đọc. */
  async refresh() {
    await this.db.execute(sql`REFRESH MATERIALIZED VIEW CONCURRENTLY daily_product_sales`);
  }

  /** Tổng quan hôm nay — truy vấn trực tiếp (số liệu tức thời). */
  async dashboard(tenantId: string, storeId: string) {
    const [today] = (
      await this.db.execute(sql`
        SELECT COUNT(*) FILTER (WHERE status = 'completed') AS orders,
               COALESCE(SUM(total) FILTER (WHERE status = 'completed'), 0) AS revenue,
               COUNT(*) FILTER (WHERE status = 'voided') AS voided
        FROM orders
        WHERE tenant_id = ${tenantId} AND store_id = ${storeId}
          AND sold_at >= date_trunc('day', now() AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh'
      `)
    ).rows;
    const [cost] = (
      await this.db.execute(sql`
        SELECT COALESCE(SUM(-m.quantity * m.unit_cost), 0) AS cost
        FROM stock_movements m JOIN orders o ON o.id = m.ref_id AND m.ref_type = 'order'
        WHERE o.tenant_id = ${tenantId} AND o.store_id = ${storeId} AND o.status = 'completed' AND m.type = 'sale'
          AND o.sold_at >= date_trunc('day', now() AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh'
      `)
    ).rows;
    const [alerts] = (
      await this.db.execute(sql`
        SELECT
          (SELECT COUNT(*) FROM products p LEFT JOIN product_stock s ON s.product_id = p.id AND s.store_id = ${storeId}
            WHERE p.tenant_id = ${tenantId} AND p.is_active AND COALESCE(s.quantity, 0) <= p.min_stock) AS low_stock,
          (SELECT COUNT(*) FROM product_stock s JOIN products p ON p.id = s.product_id
            WHERE s.store_id = ${storeId} AND s.quantity < 0) AS negative_stock,
          (SELECT COUNT(*) FROM stock_balances b JOIN lots l ON l.id = b.lot_id JOIN products p ON p.id = b.product_id
            WHERE b.store_id = ${storeId} AND b.quantity > 0 AND l.expiry_date IS NOT NULL
              AND l.expiry_date <= CURRENT_DATE + COALESCE(p.near_expiry_days, 7)) AS near_expiry,
          (SELECT COUNT(*) FROM invoices WHERE store_id = ${storeId} AND status IN ('pending', 'issuing')) AS invoices_pending,
          (SELECT COUNT(*) FROM invoices WHERE store_id = ${storeId} AND status IN ('failed', 'unknown')) AS invoices_problem
      `)
    ).rows;
    const revenue = num(today.revenue);
    const orders = num(today.orders);
    return {
      today: {
        revenue,
        orders,
        voided: num(today.voided),
        avgBasket: orders ? Math.round(revenue / orders) : 0,
        cost: Math.round(num(cost.cost)),
        grossProfit: revenue - Math.round(num(cost.cost)),
      },
      alerts: {
        lowStock: num(alerts.low_stock),
        negativeStock: num(alerts.negative_stock),
        nearExpiry: num(alerts.near_expiry),
        invoicesPending: num(alerts.invoices_pending),
        invoicesProblem: num(alerts.invoices_problem),
      },
    };
  }

  /** Doanh thu, giá vốn, lãi gộp theo ngày. from/to: YYYY-MM-DD (to không tính). */
  async sales(tenantId: string, storeId: string, from: string, to: string) {
    const { rows } = await this.db.execute(sql`
      WITH d AS (
        SELECT (sold_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day,
               COUNT(*) AS orders, SUM(total) AS revenue, SUM(discount_total) AS discount
        FROM orders
        WHERE tenant_id = ${tenantId} AND store_id = ${storeId} AND status = 'completed'
          AND sold_at >= (${from}::date AT TIME ZONE 'Asia/Ho_Chi_Minh') AND sold_at < (${to}::date AT TIME ZONE 'Asia/Ho_Chi_Minh')
        GROUP BY 1
      ), c AS (
        SELECT day, SUM(cost) AS cost FROM daily_product_sales
        WHERE store_id = ${storeId} AND day >= ${from}::date AND day < ${to}::date GROUP BY 1
      )
      SELECT d.day::text AS day, d.orders, d.revenue, d.discount, COALESCE(c.cost, 0) AS cost
      FROM d LEFT JOIN c ON c.day = d.day ORDER BY d.day
    `);
    const days = rows.map((r) => ({
      day: r.day as string,
      orders: num(r.orders),
      revenue: num(r.revenue),
      discount: num(r.discount),
      cost: num(r.cost),
      grossProfit: num(r.revenue) - num(r.cost),
    }));
    const { rows: methods } = await this.db.execute(sql`
      SELECT p.method, SUM(p.amount) AS amount FROM payments p JOIN orders o ON o.id = p.order_id
      WHERE o.tenant_id = ${tenantId} AND o.store_id = ${storeId} AND o.status = 'completed'
        AND o.sold_at >= (${from}::date AT TIME ZONE 'Asia/Ho_Chi_Minh') AND o.sold_at < (${to}::date AT TIME ZONE 'Asia/Ho_Chi_Minh')
      GROUP BY 1
    `);
    const total = days.reduce(
      (s, d) => ({ orders: s.orders + d.orders, revenue: s.revenue + d.revenue, cost: s.cost + d.cost, grossProfit: s.grossProfit + d.grossProfit }),
      { orders: 0, revenue: 0, cost: 0, grossProfit: 0 },
    );
    return {
      from, to, days, total,
      byPaymentMethod: Object.fromEntries(methods.map((m) => [m.method as string, num(m.amount)])),
      note: 'Giá vốn lấy từ báo cáo tổng hợp, cập nhật mỗi 5 phút',
    };
  }

  async topProducts(tenantId: string, storeId: string, from: string, to: string, limit = 20) {
    const { rows } = await this.db.execute(sql`
      SELECT p.id AS "productId", p.name, p.sku, p.base_unit AS "baseUnit",
             SUM(s.quantity)::text AS quantity, SUM(s.revenue) AS revenue, SUM(s.cost) AS cost
      FROM daily_product_sales s JOIN products p ON p.id = s.product_id
      WHERE s.tenant_id = ${tenantId} AND s.store_id = ${storeId} AND s.day >= ${from}::date AND s.day < ${to}::date
      GROUP BY p.id ORDER BY SUM(s.revenue) DESC LIMIT ${limit}
    `);
    return rows.map((r) => ({ ...r, revenue: num(r.revenue), cost: num(r.cost), grossProfit: num(r.revenue) - num(r.cost) }));
  }

  /** Gợi ý nhập hàng — có tính hạn dùng. */
  async reorder(tenantId: string, storeId: string, opts: { lookbackDays?: number; coverDays?: number } = {}) {
    const lookback = opts.lookbackDays ?? 14;
    const cover = opts.coverDays ?? 7;
    const { rows } = await this.db.execute(sql`
      WITH sold AS (
        SELECT product_id, SUM(quantity) AS qty FROM daily_product_sales
        WHERE store_id = ${storeId} AND day >= CURRENT_DATE - ${lookback}::int GROUP BY 1
      ), stock AS (
        SELECT b.product_id,
               SUM(b.quantity) AS total,
               SUM(b.quantity) FILTER (
                 WHERE l.expiry_date IS NOT NULL AND b.quantity > 0
                   AND l.expiry_date <= CURRENT_DATE + COALESCE(p.lead_time_days, ${DEFAULT_LEAD_DAYS})
               ) AS expiring
        FROM stock_balances b JOIN lots l ON l.id = b.lot_id JOIN products p ON p.id = b.product_id
        WHERE b.store_id = ${storeId} GROUP BY 1
      )
      SELECT p.id AS "productId", p.name, p.sku, p.base_unit AS "baseUnit",
             p.min_stock AS "minStock", COALESCE(p.lead_time_days, ${DEFAULT_LEAD_DAYS}) AS "leadTimeDays",
             COALESCE(sold.qty, 0) AS sold, COALESCE(stock.total, 0) AS stock, COALESCE(stock.expiring, 0) AS expiring
      FROM products p
      LEFT JOIN sold ON sold.product_id = p.id
      LEFT JOIN stock ON stock.product_id = p.id
      WHERE p.tenant_id = ${tenantId} AND p.is_active
    `);
    return rows
      .map((r) => {
        const avgDaily = num(r.sold) / lookback;
        const stock = num(r.stock);
        const expiring = num(r.expiring);
        const s = reorderSuggestion({
          avgDaily,
          usableStock: stock - expiring,
          expiringBeforeArrival: expiring,
          minStock: num(r.minStock),
          leadTimeDays: num(r.leadTimeDays),
          coverDays: cover,
        });
        return {
          productId: r.productId, name: r.name, sku: r.sku, baseUnit: r.baseUnit,
          avgDaily: Math.round(avgDaily * 100) / 100, stock, expiringBeforeArrival: expiring, ...s,
        };
      })
      .filter((r) => r.suggestQty > 0)
      .sort((a, b) => b.suggestQty * (b.avgDaily || 1) - a.suggestQty * (a.avgDaily || 1));
  }

  /** Gợi ý xả hàng cận date theo lô. */
  async clearance(tenantId: string, storeId: string, opts: { lookbackDays?: number } = {}) {
    const lookback = opts.lookbackDays ?? 14;
    const { rows } = await this.db.execute(sql`
      WITH sold AS (
        SELECT product_id, SUM(quantity) AS qty FROM daily_product_sales
        WHERE store_id = ${storeId} AND day >= CURRENT_DATE - ${lookback}::int GROUP BY 1
      )
      SELECT p.id AS "productId", p.name, p.sku, p.base_unit AS "baseUnit", p.sale_price AS "salePrice",
             l.id AS "lotId", l.lot_code AS "lotCode", l.expiry_date::text AS "expiryDate", l.unit_cost AS "unitCost",
             (l.expiry_date - CURRENT_DATE) AS "daysLeft", b.quantity AS quantity, COALESCE(sold.qty, 0) AS sold
      FROM stock_balances b
      JOIN lots l ON l.id = b.lot_id
      JOIN products p ON p.id = b.product_id
      LEFT JOIN sold ON sold.product_id = p.id
      WHERE b.store_id = ${storeId} AND p.tenant_id = ${tenantId} AND b.quantity > 0 AND l.expiry_date IS NOT NULL
        AND l.expiry_date <= CURRENT_DATE + 60
    `);
    const byProduct = new Map<string, typeof rows>();
    for (const r of rows) byProduct.set(r.productId as string, [...(byProduct.get(r.productId as string) ?? []), r]);

    const out = [];
    for (const lotsOfProduct of byProduct.values()) {
      const avgDaily = num(lotsOfProduct[0].sold) / lookback;
      const suggestions = clearanceSuggestions(
        lotsOfProduct.map((l) => ({ lotId: l.lotId as string, quantity: num(l.quantity), daysLeft: num(l.daysLeft) })),
        avgDaily,
      );
      for (const s of suggestions) {
        const lot = lotsOfProduct.find((l) => l.lotId === s.lotId)!;
        const salePrice = num(lot.salePrice);
        out.push({
          productId: lot.productId, name: lot.name, sku: lot.sku, baseUnit: lot.baseUnit,
          lotId: s.lotId, lotCode: lot.lotCode, expiryDate: lot.expiryDate, daysLeft: num(lot.daysLeft),
          quantity: num(lot.quantity), avgDaily: Math.round(avgDaily * 100) / 100,
          atRiskQty: s.atRiskQty, discountPercent: s.discountPercent,
          suggestedPrice: s.discountPercent ? Math.round((salePrice * (100 - s.discountPercent)) / 100 / 500) * 500 : null,
          unitCost: num(lot.unitCost), valueAtRisk: Math.round(s.atRiskQty * num(lot.unitCost)),
          reason: s.reason,
        });
      }
    }
    return out.sort((a, b) => a.daysLeft - b.daysLeft || b.valueAtRisk - a.valueAtRisk);
  }
}
