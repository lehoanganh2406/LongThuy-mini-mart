# LongThuy Mini Mart

POS cho siêu thị mini: xuất hóa đơn đúng luật, không lệch kho, tự nhắc nhập gì và xả hàng gì.

## Kiến trúc

Modular monolith (NestJS + PostgreSQL), sự kiện qua outbox + BullMQ.

```
apps/
  api/     NestJS — modules: iam, catalog, inventory, sales, purchasing, invoicing, reporting
  admin/   Next.js — trang quản lý
  pos/     Vite + React — POS (PWA offline ở tuần 7–8)
docs/
  decisions.md       nhật ký quyết định kỹ thuật
  schema.md          thiết kế CSDL + lý do
  api.md             danh sách API
  khao-sat-pilot.md  bảng câu hỏi khảo sát cửa hàng
  research/          nghiên cứu HĐĐT, thị trường, đối thủ
```

## Chạy local

Yêu cầu: Node 22+, pnpm, Docker Desktop.

```bash
cp .env.example .env
pnpm install
pnpm db:up          # Postgres + Redis
pnpm db:migrate     # tạo bảng
pnpm db:seed        # dữ liệu demo (tenant: demo, admin / admin123)
pnpm test           # test tích hợp (cần Postgres đang chạy)
pnpm test:db        # test ràng buộc sổ kho bằng SQL
pnpm dev            # api :3001, admin :3000, pos :5173
```

Kiểm tra: http://localhost:3001/api/health → `{"status":"ok","db":"up","redis":"up"}`

## Lộ trình

| Tuần | Giai đoạn |
|---|---|
| 1–2 | Khảo sát pilot, schema, auth, chọn nhà cung cấp HĐĐT |
| 3–4 | Catalog và kho: barcode, lô, hạn dùng, nhập hàng |
| 5–6 | POS web: giỏ hàng, QR, in bill, đối soát ca |
| 7–8 | Offline sync, outbox, hóa đơn điện tử |
| 9 | Báo cáo, deploy, giám sát, backup |
| 10 | Pilot ở cửa hàng thật |
| 11–12 | Gợi ý nhập hàng (rule), case study |
