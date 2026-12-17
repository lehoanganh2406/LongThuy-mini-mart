# Nhật ký quyết định kỹ thuật

Ghi mỗi quyết định: bối cảnh → lựa chọn → lý do → hệ quả. Đây là tư liệu cho bài viết portfolio.

## 001 — Modular monolith thay vì microservices (2026-12-17)
- **Bối cảnh:** 1–5 cửa hàng, 1 người phát triển.
- **Quyết định:** Một app NestJS chia module theo DDD; giao tiếp giữa module qua sự kiện (outbox + BullMQ).
- **Lý do:** Vận hành đơn giản (1 VPS, Docker Compose) nhưng ranh giới module rõ, sau này tách service được.

## 002 — Monorepo pnpm, POS tách riêng bằng Vite (2026-12-17)
- **Quyết định:** `apps/api`, `apps/admin` (Next.js), `apps/pos` (Vite + React).
- **Lý do:** POS cần chạy offline như PWA thuần client; Vite đơn giản hơn Next.js cho trường hợp này. Admin dùng Next.js như kế hoạch.

## 003 — Drizzle ORM + migration SQL viết tay cho phần lõi (2026-12-17)
- **Lựa chọn đã cân nhắc:** Prisma, Drizzle, Kysely.
- **Quyết định:** Drizzle — schema TypeScript đặt cạnh từng module, truy vấn sát SQL, hỗ trợ `FOR UPDATE` / `SKIP LOCKED`, `casing: snake_case`.
- **Lý do:** Bài toán kho cần kiểm soát transaction và khóa dòng; Prisma phải xuống raw SQL cho các chỗ này. Trigger/CHECK/view viết bằng migration SQL tay (`drizzle-kit generate --custom`).

## 004 — Nhà cung cấp HĐĐT: MISA meInvoice trước, Viettel S-Invoice sau (2026-12-17)
- **Căn cứ:** `docs/research/hoa-don-dien-tu.md`.
- **Quyết định:** Adapter đầu tiên là MISA meInvoice (tài liệu API REST công khai, gói HĐ máy tính tiền rẻ nhất tìm được). Thứ hai là Viettel S-Invoice (có server demo). Trong lúc chờ tài khoản test, dùng adapter `fake` để phát triển (có thể giả lập timeout cho trạng thái `unknown`).
- **Việc cần làm:** liên hệ MISA và Viettel xin tài khoản sandbox; kiểm tra lại bảng giá (nguồn cũ hoặc từ đại lý).
- **Hệ quả lên thiết kế:** mỗi đơn một hóa đơn (chưa được gộp); có trạng thái `unknown` + `reference_code` để chống phát hành trùng.

## 005 — Bảo vệ tính đúng của kho ở tầng database (2026-12-17)
- **Quyết định:** Sổ kho append-only bằng trigger; `stock_balances` chỉ do trigger cập nhật; CHECK dấu số lượng theo loại phát sinh.
- **Lý do:** Bất biến quan trọng nhất của sản phẩm ("không lệch kho") không được phụ thuộc vào việc mọi đoạn code đều đúng. Có test SQL (`pnpm test:db`).
- **Hệ quả:** Không có CHECK tồn ≥ 0 — tồn âm từ đơn offline là tín hiệu lệch kho; đơn online do service chặn. Chi tiết: `docs/schema.md`.

