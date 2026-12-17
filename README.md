# LongThuy Mini Mart

**POS cho siêu thị mini: xuất hóa đơn đúng luật, không lệch kho, tự nhắc nhập gì và xả hàng gì.**

Dành cho chủ siêu thị mini 1–5 cửa hàng, nhiều hàng có hạn dùng, đang bị buộc xuất hóa đơn điện tử từ máy tính tiền (NĐ 254/2026).

| | |
|---|---|
| **POS offline** | Mất mạng vẫn bán, quét mã (kể cả mã cân), đồng bộ lại không trùng đơn |
| **Kho theo lô, FEFO** | Sổ kho chỉ ghi thêm, khóa dòng chống bán quá tồn, cận date theo từng sản phẩm |
| **Hóa đơn điện tử** | Tách module qua outbox; trạng thái `unknown` + đối soát chống phát hành trùng |
| **Gợi ý nhập & xả** | Rule có tính hạn dùng: không tính hàng sắp hết hạn vào tồn, dự báo lô không bán kịp |
| **Website bán hàng** | Khách đặt online (giao tận nơi / đến lấy); cửa hàng xác nhận → thành đơn bán thật: trừ kho, hóa đơn, báo cáo |

## Kiến trúc

Modular monolith (NestJS + PostgreSQL). Module giao tiếp qua sự kiện: transactional outbox → BullMQ. Đủ đơn giản cho 1 VPS, ranh giới đủ rõ để tách service sau này.

```
 Website khách (Next) ──┐ 
 POS (PWA, IndexedDB)  ──┤                     ┌── PostgreSQL  (dữ liệu, outbox, sổ kho append-only)
 Trang quản lý (Next) ───┼─► NestJS monolith ──┼── Redis + BullMQ (job nền)
                         │   iam · catalog     └── Nhà cung cấp HĐĐT (adapter)
                         │   inventory · sales
                         │   purchasing · invoicing · reporting · online
                         │   outbox relay
```

```
apps/
  api/     NestJS — 7 module nghiệp vụ, outbox, worker; test tích hợp trên Postgres thật
  admin/   Next.js — trang quản lý
  pos/     Vite + React PWA — bán hàng offline
  shop/    Next.js — website bán hàng cho khách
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
pnpm db:reset       # tạo bảng + dữ liệu mẫu (~25 giây)
pnpm dev            # api :3001 · admin :3000 · pos :5173 · website :3002
```

**Dữ liệu mẫu** như một siêu thị mini đang chạy thật: 220 mặt hàng / 16 nhóm (sữa, nước ngọt, bia, mì gói, gia vị, bánh kẹo, rau thịt tươi bán theo cân, hóa phẩm…), quy cách lốc/thùng, và **30 ngày hoạt động mô phỏng**: nhập hàng theo mức tồn mục tiêu, ~100 đơn/ngày trên 2 quầy, chốt ca, hủy hàng hết hạn mỗi sáng (hao hụt ~2% doanh thu), hóa đơn điện tử đã phát hành. Giá là giá tham khảo, mã vạch là mã giả (đầu 893, số kiểm tra hợp lệ). Tùy chọn: `pnpm db:reset -- --days 60 --orders 150`.

Đăng nhập (cửa hàng `demo`): `admin`/`admin123` (chủ) · `quanly`/`quanly123` · `thungan`/`thungan123` · `thukho`/`thukho123`.
Quét thử ở POS: `8930000000019` (sữa hộp), `8930000000033` (thùng 48), `2010001012344` (mã cân 1,234 kg thịt ba rọi).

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
