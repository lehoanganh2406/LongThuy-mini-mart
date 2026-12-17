-- Test ràng buộc sổ kho ở tầng DB. Chạy: pnpm --filter api test:db
-- Toàn bộ trong 1 transaction và ROLLBACK cuối file → không để lại dữ liệu.
\set ON_ERROR_STOP on
BEGIN;

DO $$
DECLARE
  t uuid; s uuid; p uuid; p2 uuid; lot_old uuid; lot_new uuid; lot_p2 uuid;
  q numeric; first_lot uuid; ok boolean;
BEGIN
  INSERT INTO tenants(code, name) VALUES ('sqltest-' || gen_random_uuid(), 'Test') RETURNING id INTO t;
  INSERT INTO stores(tenant_id, name) VALUES (t, 'CH1') RETURNING id INTO s;
  INSERT INTO products(tenant_id, sku, name, base_unit, sale_price, tracks_expiry)
    VALUES (t, 'SUA01', 'Sữa tươi 180ml', 'hộp', 8000, true) RETURNING id INTO p;
  INSERT INTO products(tenant_id, sku, name, base_unit, sale_price)
    VALUES (t, 'NUOC01', 'Nước suối', 'chai', 5000) RETURNING id INTO p2;

  -- Lô nhập SAU nhưng HẾT HẠN TRƯỚC → FEFO phải chọn lô này trước
  INSERT INTO lots(tenant_id, product_id, expiry_date, unit_cost, received_at)
    VALUES (t, p, '2027-02-01', 6000, now() - interval '5 days') RETURNING id INTO lot_old;
  INSERT INTO lots(tenant_id, product_id, expiry_date, unit_cost, received_at)
    VALUES (t, p, '2026-12-25', 6200, now()) RETURNING id INTO lot_new;
  INSERT INTO lots(tenant_id, product_id, unit_cost) VALUES (t, p2, 3000) RETURNING id INTO lot_p2;

  INSERT INTO stock_movements(tenant_id, store_id, product_id, lot_id, type, quantity, unit_cost, occurred_at) VALUES
    (t, s, p, lot_old, 'purchase_receipt', 48, 6000, now()),
    (t, s, p, lot_new, 'purchase_receipt', 24, 6200, now()),
    (t, s, p, lot_new, 'sale', -3, 6200, now());

  -- [1] Trigger cập nhật tồn đúng
  SELECT quantity INTO q FROM stock_balances WHERE store_id = s AND lot_id = lot_new;
  ASSERT q = 21, format('[1] tồn lô mới phải là 21, thực tế %s', q);
  SELECT quantity INTO q FROM product_stock WHERE store_id = s AND product_id = p;
  ASSERT q = 69, format('[1] tổng tồn phải là 69, thực tế %s', q);
  RAISE NOTICE '[1] PASS trigger cập nhật stock_balances + view product_stock';

  -- [2] Truy vấn FEFO (kèm khóa dòng như khi bán) chọn lô hết hạn sớm nhất
  SELECT b.lot_id INTO first_lot
  FROM stock_balances b JOIN lots l ON l.id = b.lot_id
  WHERE b.store_id = s AND b.product_id = p AND b.quantity > 0
  ORDER BY l.expiry_date NULLS LAST, l.received_at
  LIMIT 1
  FOR UPDATE OF b;
  ASSERT first_lot = lot_new, '[2] FEFO phải chọn lô hết hạn 2026-12-25';
  RAISE NOTICE '[2] PASS FEFO chọn lô hết hạn trước';

  -- [3] Không được UPDATE sổ kho
  ok := false;
  BEGIN
    UPDATE stock_movements SET quantity = 999 WHERE lot_id = lot_old;
  EXCEPTION WHEN restrict_violation THEN ok := true;
  END;
  ASSERT ok, '[3] UPDATE phải bị chặn';
  -- [4] Không được DELETE sổ kho
  ok := false;
  BEGIN
    DELETE FROM stock_movements WHERE lot_id = lot_old;
  EXCEPTION WHEN restrict_violation THEN ok := true;
  END;
  ASSERT ok, '[4] DELETE phải bị chặn';
  RAISE NOTICE '[3][4] PASS sổ kho append-only (chặn UPDATE, DELETE)';

  -- [5] Sai dấu: phiếu bán với số lượng dương
  ok := false;
  BEGIN
    INSERT INTO stock_movements(tenant_id, store_id, product_id, lot_id, type, quantity, unit_cost, occurred_at)
      VALUES (t, s, p, lot_new, 'sale', 5, 6200, now());
  EXCEPTION WHEN check_violation THEN ok := true;
  END;
  ASSERT ok, '[5] bán với số lượng dương phải bị chặn';
  RAISE NOTICE '[5] PASS ràng buộc dấu số lượng theo loại phát sinh';

  -- [6] Lô không thuộc sản phẩm
  ok := false;
  BEGIN
    INSERT INTO stock_movements(tenant_id, store_id, product_id, lot_id, type, quantity, unit_cost, occurred_at)
      VALUES (t, s, p, lot_p2, 'purchase_receipt', 5, 3000, now());
  EXCEPTION WHEN foreign_key_violation THEN ok := true;
  END;
  ASSERT ok, '[6] lô của sản phẩm khác phải bị chặn';
  RAISE NOTICE '[6] PASS chặn ghi lô sai sản phẩm';

  -- [7] Tồn vẫn đúng sau các lần bị chặn
  SELECT quantity INTO q FROM product_stock WHERE store_id = s AND product_id = p;
  ASSERT q = 69, format('[7] tổng tồn phải giữ nguyên 69, thực tế %s', q);
  RAISE NOTICE '[7] PASS tồn không đổi sau các thao tác bị từ chối';
END $$;

ROLLBACK;
