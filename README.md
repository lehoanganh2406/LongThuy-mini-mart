# LongThuy Mini Mart

**POS cho siêu thị mini: xuất hóa đơn đúng luật, không lệch kho, tự nhắc nhập gì và xả hàng gì.**

Dành cho chủ siêu thị mini 1–5 cửa hàng, nhiều hàng có hạn dùng, đang bị buộc xuất hóa đơn điện tử từ máy tính tiền (NĐ 254/2026).

| | |
|---|---|
| **POS offline** | Mất mạng vẫn bán, quét mã (kể cả mã cân), đồng bộ lại không trùng đơn |
| **Kho theo lô, FEFO** | Sổ kho chỉ ghi thêm, khóa dòng chống bán quá tồn, cận date theo từng sản phẩm |
| **Hóa đơn điện tử** | Tách module qua outbox; trạng thái `unknown` + đối soát chống phát hành trùng |
| **Gợi ý nhập & xả** | Rule có tính hạn dùng: không tính hàng sắp hết hạn vào tồn, dự báo lô không bán kịp |

## Kiến trúc

Modular monolith (NestJS + PostgreSQL). Module giao tiếp qua sự kiện: transactional outbox → BullMQ. Đủ đơn giản cho 1 VPS, ranh giới đủ rõ để tách service sau này.

```
 POS (PWA, IndexedDB)  ──┐                     ┌── PostgreSQL  (dữ liệu, outbox, sổ kho append-only)
 Trang quản lý (Next) ───┼─► NestJS monolith ──┼── Redis + BullMQ (job nền)
                         │   iam · catalog     └── Nhà cung cấp HĐĐT (adapter)
                         │   inventory · sales
                         │   purchasing · invoicing · reporting
                         │   outbox relay
```

```
apps/
  api/     NestJS — 7 module nghiệp vụ, outbox, worker; test tích hợp trên Postgres thật
  admin/   Next.js — trang quản lý
  pos/     Vite + React PWA — bán hàng offline
docs/
  ba-bai-toan-kho.md   bài viết kỹ thuật: kho, offline, hóa đơn điện tử
  schema.md            thiết kế CSDL + lý do
  api.md               danh sách API
  decisions.md         nhật ký quyết định kỹ thuật
  deploy.md            triển khai, sao lưu, giám sát
  research/            nghiên cứu HĐĐT, thị trường, đối thủ
  khao-sat-pilot.md    bảng câu hỏi khảo sát cửa hàng
```

## Chạy local

Yêu cầu: Node 22+, pnpm, Docker Desktop.

```bash
cp .env.example .env
pnpm install
pnpm db:up          # Postgres + Redis
pnpm db:migrate     # tạo bảng
pnpm db:seed        # dữ liệu demo
pnpm dev            # api :3001 · admin :3000 · pos :5173
```

Đăng nhập demo: cửa hàng `demo`, `admin` / `admin123` (chủ) hoặc `thungan` / `thungan123` (thu ngân).

## Test

```bash
pnpm test       # test tích hợp trên DB test riêng (minimart_test)
pnpm test:db    # test ràng buộc sổ kho bằng SQL
```

Các test đáng chú ý:
- 10 quầy cùng bán món cuối → đúng 1 quầy bán được *(đã kiểm chứng: bỏ `FOR UPDATE` thì test thất bại)*
- Đơn [A,B] và [B,A] song song → không deadlock
- POS gửi lại cùng đơn 5 lần cùng lúc → 1 đơn, trừ kho 1 lần
- Hóa đơn đã phát hành nhưng mất phản hồi → đối soát, không phát hành trùng

## Triển khai

`docker-compose.prod.yml`: Postgres, Redis, API, admin, POS, Caddy (HTTPS tự động), sao lưu hằng ngày. Xem [docs/deploy.md](docs/deploy.md).

## Lộ trình

| Tuần | Giai đoạn | Trạng thái |
|---|---|---|
| 1–2 | Khảo sát, schema, đăng nhập, chọn nhà cung cấp HĐĐT | ✅ code · ⏳ khảo sát thực địa, sandbox nhà cung cấp |
| 3–4 | Danh mục, kho theo lô, nhập hàng | ✅ |
| 5–6 | POS: giỏ hàng, thanh toán, in bill, ca | ✅ |
| 7–8 | Offline sync, outbox, hóa đơn điện tử | ✅ (adapter giả lập; adapter MISA chờ sandbox) |
| 9 | Báo cáo, deploy, giám sát, backup | ✅ |
| 10 | Pilot ở cửa hàng thật | ⏳ |
| 11–12 | Gợi ý nhập/xả hàng, case study | ✅ rule · ⏳ case study cần số liệu pilot |
