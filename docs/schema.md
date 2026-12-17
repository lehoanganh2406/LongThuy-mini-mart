# Thiết kế cơ sở dữ liệu

PostgreSQL 17, Drizzle ORM. Schema nằm cạnh từng module: `apps/api/src/modules/<module>/<module>.schema.ts`.
Migration: `apps/api/drizzle/` — `0000_init.sql` (sinh từ schema) và `0001_stock_ledger_guards.sql` (SQL viết tay: trigger, CHECK, view).

```bash
pnpm db:migrate   # áp dụng migration
pnpm test:db      # test ràng buộc sổ kho ở tầng DB
pnpm --filter api db:studio   # xem dữ liệu trên trình duyệt
```

## Sơ đồ

```mermaid
erDiagram
  tenants ||--o{ stores : has
  tenants ||--o{ users : has
  users ||--o{ user_store_roles : ""
  stores ||--o{ user_store_roles : ""

  products ||--o{ product_barcodes : "nhiều mã / quy cách"
  products ||--o{ store_product_prices : "giá theo cửa hàng"
  products ||--o{ lots : ""

  suppliers ||--o{ purchase_receipts : ""
  purchase_receipts ||--o{ purchase_receipt_lines : ""
  purchase_receipt_lines }o--|| lots : "posted → sinh lô"

  lots ||--o{ stock_movements : "sổ kho (append-only)"
  stock_movements }o--|| stock_balances : "trigger cập nhật"

  shifts ||--o{ orders : ""
  orders ||--o{ order_lines : ""
  orders ||--o{ payments : ""
  orders ||--o{ invoice_orders : ""
  invoices ||--o{ invoice_orders : ""
  invoices ||--o{ invoice_events : "lịch sử trạng thái"
  invoices |o--o{ invoices : "thay thế / điều chỉnh"
  users ||--o{ audit_logs : "thao tác nhạy cảm"

  outbox_events ||--o{ processed_events : "consumer idempotent"
```

## Các quyết định chính

### 1. Kho: sổ chỉ ghi thêm + projection do trigger duy trì
- `stock_movements` là **nguồn sự thật**. Trigger `stock_movements_append_only` chặn UPDATE/DELETE/TRUNCATE. Muốn sửa thì ghi một bút toán bù (`adjustment`), nhờ vậy luôn truy vết được ai làm lệch kho, lúc nào.
- `stock_balances (store_id, lot_id)` là **tồn hiện tại**, chỉ do trigger `stock_movements_apply_balance` cập nhật trong **cùng transaction**, nên không thể lệch so với sổ kho.
- CHECK `stock_movements_quantity_sign_chk`: bán phải âm, nhập phải dương… Bắt lỗi code ngay tại DB.
- Trigger kiểm tra lô thuộc đúng sản phẩm.

### 2. Lô và FEFO
- Mỗi dòng phiếu nhập sinh một `lots` (kể cả hàng không theo dõi hạn: `expiry_date = null`), nên giá vốn tính theo lô.
- Bán: khóa các dòng `stock_balances` của sản phẩm bằng `SELECT ... FOR UPDATE`, chọn lô theo `expiry_date NULLS LAST, received_at`, rồi ghi movement cho từng lô bị trừ. Hai quầy cùng bán món cuối: quầy sau phải chờ khóa và thấy tồn mới.

### 3. Tồn âm được phép (có chủ đích)
Không có `CHECK quantity >= 0` trên `stock_balances`. Đơn bán **offline** đã xảy ra ngoài đời, đồng bộ lên thì phải ghi nhận chứ không được từ chối. Tồn âm là **tín hiệu lệch kho** cần báo cho chủ cửa hàng. Đơn **online** thì service chặn bán quá tồn.

### 4. POS offline: ID sinh ở client
`orders.id` và `shifts.id` không có default, POS tự sinh UUID. Đồng bộ lại nhiều lần thì `INSERT ... ON CONFLICT (id) DO NOTHING` nên không bị trùng. `sold_at` (giờ trên máy POS) tách khỏi `received_at` (giờ server nhận) để đo độ trễ đồng bộ.

### 5. Tiền và số lượng
- Tiền: `bigint` VND, không dùng float.
- Số lượng: `numeric(14,3)` theo **đơn vị cơ sở** (hộp, chai, kg), hỗ trợ hàng cân.
- Quy cách bán (thùng 24 lon): `product_barcodes.unit_factor`. Dòng đơn lưu cả `quantity` (2 thùng) và `base_quantity` (48 lon).

### 6. Hóa đơn tách khỏi đơn hàng
Căn cứ: `docs/research/hoa-don-dien-tu.md` (NĐ 254/2026, TT 91/2026 — qua bản tin EY/KPMG/MISA, chưa đọc văn bản gốc).
- Máy trạng thái riêng: `pending → issuing → issued | failed | unknown`, sau phát hành: `error_notified | replaced | adjusted | cancelled`.
- **`unknown` là trạng thái quan trọng nhất:** gọi nhà cung cấp bị timeout thì không biết hóa đơn đã phát hành chưa. Worker **không tự gửi lại** mà đối soát bằng `reference_code` (khóa chống trùng do ta sinh, unique theo `provider`). Không có trạng thái này thì sớm muộn sẽ phát hành trùng.
- Trục riêng `tax_status`: HĐ máy tính tiền gửi dữ liệu cho cơ quan thuế **cuối ngày**, khác thời điểm phát hành.
- `kind` (gốc / thay thế / điều chỉnh) + `original_invoice_id`, có CHECK ràng buộc nhất quán. Sai nội dung quan trọng thì bắt buộc lập HĐ thay thế; lỗi nhỏ thì gửi Mẫu 04/SS-HĐĐT (`error_notified`).
- `invoice_events` ghi mọi lần chuyển trạng thái để truy vết.
- Quan hệ nhiều-nhiều `invoice_orders`: hiện **mỗi đơn 1 hóa đơn**, vì quy định chưa cho bán lẻ gộp hóa đơn dưới 50.000đ (mới là dự thảo). HĐ thay thế cũng gắn với đơn gốc.
- Người mua là tùy chọn: chỉ ghi khi khách yêu cầu.
- Cửa hàng có `tax_location_code` (mã địa điểm kinh doanh in trên hóa đơn với hộ nhiều địa điểm).

### 7. Outbox
`outbox_events` ghi cùng transaction với đơn. Relay lấy các dòng `published_at IS NULL` (partial index) bằng `FOR UPDATE SKIP LOCKED` rồi đẩy sang BullMQ. Consumer ghi `processed_events (consumer, event_id)` nên nhận trùng sẽ bỏ qua.

### 8. Đa khách hàng (multi-tenant)
Mọi bảng nghiệp vụ gắn `tenant_id`; phân quyền theo cửa hàng ở `user_store_roles`. Sau này có thể bật Row-Level Security của PostgreSQL.

## Giả định cần kiểm chứng khi khảo sát thật

| Giả định | Ảnh hưởng nếu sai |
|---|---|
| Giá vốn theo lô (mỗi lần nhập một giá) là đủ, không cần bình quân gia quyền | Đổi cách tính lãi ở reporting |
| Một quầy = một ca mở tại một thời điểm | Bỏ unique index `shifts_one_open_per_device` |
| Hàng cân dùng mã vạch cân in sẵn (EAN-13 đầu 2x) | Cần thêm luồng nhập trọng lượng tay |
| Chưa cần bán nợ khách, tích điểm, khuyến mãi phức tạp | Thêm bảng customers / promotions |
| Giá xả cận date đặt theo lô (`lots.clearance_price`), chung cho mọi cửa hàng | Chuyển sang giá xả theo (cửa hàng, lô) |
| Khách trả hàng → lập HĐ điều chỉnh (nguồn còn mâu thuẫn: có thể phải thay thế) | Đổi luồng trả hàng ở invoicing |
| Chủ cửa hàng chấp nhận tồn âm được cảnh báo thay vì bị chặn khi offline | Đổi chính sách đồng bộ |

## Bổ sung sau nghiên cứu thị trường
- `products.plu_code`: mã 5 số trong mã vạch cân EAN-13 (`2x PPPPP WWWWW C`).
- `products.near_expiry_days`, `products.lead_time_days`: đầu vào cho cảnh báo cận date và gợi ý nhập hàng. Đây là điểm khác biệt: đối thủ có lô/hạn dùng nhưng chưa thấy ai đưa hạn dùng vào gợi ý nhập/xả.
- `lots.clearance_price`: giá xả theo lô.
- `audit_logs`: hủy đơn, giảm giá tay, mở két, sửa giá… để chống gian lận nội bộ.

## Chưa làm (cố ý)
- Kiểm kê (`stock_counts`): sẽ thêm ở tuần 3–4, sinh movement `stock_count`.
- Chuyển kho giữa cửa hàng: có sẵn loại movement `transfer_in/out`, chưa có bảng phiếu chuyển.
- Thanh toán công nợ nhà cung cấp: hiện chỉ có `paid_amount`.
- Phân quyền DB: chặn app ghi thẳng `stock_balances` bằng role riêng.
