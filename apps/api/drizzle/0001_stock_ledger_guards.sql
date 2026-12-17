-- =====================================================================
-- Bảo vệ sổ kho ở tầng database (không phụ thuộc code ứng dụng)
-- =====================================================================

-- 1) Ràng buộc dấu số lượng theo loại phát sinh
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_quantity_sign_chk" CHECK (
  CASE "type"
    WHEN 'purchase_receipt' THEN "quantity" > 0
    WHEN 'sale_return'      THEN "quantity" > 0
    WHEN 'transfer_in'      THEN "quantity" > 0
    WHEN 'sale'             THEN "quantity" < 0
    WHEN 'supplier_return'  THEN "quantity" < 0
    WHEN 'write_off'        THEN "quantity" < 0
    WHEN 'transfer_out'     THEN "quantity" < 0
    ELSE "quantity" <> 0          -- adjustment, stock_count: ± nhưng khác 0
  END
);--> statement-breakpoint

ALTER TABLE "purchase_receipt_lines" ADD CONSTRAINT "purchase_receipt_lines_qty_pos_chk" CHECK ("quantity" > 0 AND "unit_cost" >= 0);--> statement-breakpoint
ALTER TABLE "order_lines" ADD CONSTRAINT "order_lines_qty_pos_chk" CHECK ("quantity" > 0 AND "base_quantity" > 0);--> statement-breakpoint

-- 2) Append-only: cấm UPDATE / DELETE / TRUNCATE trên sổ kho
CREATE OR REPLACE FUNCTION stock_movements_append_only() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'stock_movements là sổ chỉ ghi thêm: không được %. Hãy ghi bút toán bù.', TG_OP
    USING ERRCODE = 'restrict_violation';
END;
$$;--> statement-breakpoint

CREATE TRIGGER stock_movements_no_update_delete
  BEFORE UPDATE OR DELETE ON "stock_movements"
  FOR EACH ROW EXECUTE FUNCTION stock_movements_append_only();--> statement-breakpoint

CREATE TRIGGER stock_movements_no_truncate
  BEFORE TRUNCATE ON "stock_movements"
  FOR EACH STATEMENT EXECUTE FUNCTION stock_movements_append_only();--> statement-breakpoint

-- 3) Kiểm tra lô thuộc đúng sản phẩm + cập nhật projection stock_balances
--    trong CÙNG transaction với dòng sổ kho → tồn kho không bao giờ lệch sổ.
CREATE OR REPLACE FUNCTION stock_movements_apply() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  lot_product uuid;
BEGIN
  SELECT product_id INTO lot_product FROM lots WHERE id = NEW.lot_id;
  IF lot_product IS DISTINCT FROM NEW.product_id THEN
    RAISE EXCEPTION 'Lô % không thuộc sản phẩm %', NEW.lot_id, NEW.product_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  INSERT INTO stock_balances (store_id, lot_id, product_id, quantity, updated_at)
  VALUES (NEW.store_id, NEW.lot_id, NEW.product_id, NEW.quantity, now())
  ON CONFLICT (store_id, lot_id)
  DO UPDATE SET quantity = stock_balances.quantity + EXCLUDED.quantity,
                updated_at = now();
  RETURN NEW;
END;
$$;--> statement-breakpoint

CREATE TRIGGER stock_movements_apply_balance
  AFTER INSERT ON "stock_movements"
  FOR EACH ROW EXECUTE FUNCTION stock_movements_apply();--> statement-breakpoint

-- 4) View đọc tồn theo sản phẩm (cộng các lô) — tiện cho báo cáo / POS
CREATE VIEW "product_stock" AS
SELECT b.store_id, b.product_id, SUM(b.quantity) AS quantity,
       MIN(l.expiry_date) FILTER (WHERE b.quantity > 0) AS nearest_expiry
FROM stock_balances b
JOIN lots l ON l.id = b.lot_id
GROUP BY b.store_id, b.product_id;
--> statement-breakpoint

-- 5) Hóa đơn: HĐ gốc không trỏ HĐ nào; HĐ thay thế/điều chỉnh bắt buộc trỏ HĐ gốc
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_kind_original_chk" CHECK (
  ("kind" = 'original') = ("original_invoice_id" IS NULL)
);
