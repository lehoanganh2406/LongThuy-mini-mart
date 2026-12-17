-- Doanh số & giá vốn theo (cửa hàng, sản phẩm, ngày theo giờ VN). Làm mới định kỳ (REFRESH CONCURRENTLY).
-- Doanh thu dòng chưa trừ giảm giá cấp đơn — báo cáo tổng doanh thu lấy từ bảng orders.
CREATE MATERIALIZED VIEW "daily_product_sales" AS
WITH sales AS (
  SELECT o.tenant_id, o.store_id, ol.product_id,
         (o.sold_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day,
         SUM(ol.base_quantity) AS quantity,
         SUM(ol.line_total) AS revenue,
         COUNT(DISTINCT o.id) AS orders
  FROM orders o
  JOIN order_lines ol ON ol.order_id = o.id
  WHERE o.status = 'completed'
  GROUP BY 1, 2, 3, 4
),
cogs AS (
  SELECT o.store_id, m.product_id,
         (o.sold_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day,
         SUM(-m.quantity * m.unit_cost) AS cost
  FROM orders o
  JOIN stock_movements m ON m.ref_type = 'order' AND m.ref_id = o.id AND m.type = 'sale'
  WHERE o.status = 'completed'
  GROUP BY 1, 2, 3
)
SELECT s.tenant_id, s.store_id, s.product_id, s.day, s.quantity, s.revenue, s.orders,
       ROUND(COALESCE(c.cost, 0))::bigint AS cost
FROM sales s
LEFT JOIN cogs c ON c.store_id = s.store_id AND c.product_id = s.product_id AND c.day = s.day;
--> statement-breakpoint
CREATE UNIQUE INDEX "daily_product_sales_pk" ON "daily_product_sales" ("store_id", "product_id", "day");
--> statement-breakpoint
CREATE INDEX "daily_product_sales_day_idx" ON "daily_product_sales" ("store_id", "day");
