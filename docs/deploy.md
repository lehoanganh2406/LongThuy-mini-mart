# Triển khai & vận hành

Một VPS (2 vCPU, 4 GB RAM là dư cho 1–5 cửa hàng), Docker Compose, HTTPS tự động bằng Caddy.

```
Internet ──► Caddy :443 ─┬─ quanly.example.com/api/*  ──► api (NestJS + worker nền)
                         ├─ quanly.example.com/*      ──► admin (Next.js)
                         ├─ pos.example.com           ──► pos (PWA tĩnh, nginx)
                         └─ example.com               ──► shop (website bán hàng, Next.js)
            api ──► postgres (dữ liệu) · redis (BullMQ) · nhà cung cấp HĐĐT (HTTPS)
            backup ──► pg_dump hằng ngày 2h sáng → ./backups
```

## Lần đầu

```bash
# Trên VPS (Ubuntu), đã cài Docker
git clone <repo> minimart && cd minimart
cp deploy/.env.prod.example .env.prod
# sửa .env.prod: DOMAIN, POS_DOMAIN, POSTGRES_PASSWORD, JWT_SECRET (openssl rand -hex 32)
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
docker compose -f docker-compose.prod.yml --env-file .env.prod logs -f api
```
- Trỏ DNS A record của cả hai tên miền về IP VPS **trước** khi chạy (Caddy cần để lấy chứng chỉ).
- API tự chạy migration khi khởi động (có khóa advisory, chạy nhiều container cũng an toàn).
- Tạo khách hàng đầu tiên (tenant + cửa hàng + tài khoản chủ):
  ```bash
  docker compose -f docker-compose.prod.yml --env-file .env.prod exec api node dist/scripts/create-tenant.js \
    --code longthuy --name "Siêu thị Long Thủy" --store "Cửa hàng 1" --username 0901234567 --password '<mật khẩu mạnh>'
  ```

## Cập nhật phiên bản

```bash
git pull
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
```
Migration chạy tự động. Nên cập nhật ngoài giờ bán hàng; POS vẫn bán được trong lúc API khởi động lại (đơn nằm trong hàng đợi offline).

## Sao lưu & khôi phục

- Tự động: `backup` chạy 2h sáng mỗi ngày → `./backups/minimart-YYYYMMDD-HHMMSS.dump` (database) và `media-YYYYMMDD-HHMMSS.tar.gz` (ảnh sản phẩm), giữ 14 ngày.
- Khôi phục ảnh: `docker run --rm -v minimart_media:/media -v $PWD/backups:/b alpine tar -xzf /b/media-XXXX.tar.gz -C /media` (tên volume: `docker volume ls`).
- Sao lưu tay: `docker compose -f docker-compose.prod.yml --env-file .env.prod exec backup backup.sh`
- **Đưa bản sao lưu ra ngoài VPS** (VPS hỏng là mất cả bản sao lưu): rclone lên Google Drive / S3 bằng cron trên VPS, ví dụ `rclone copy ./backups remote:minimart-backups --max-age 48h`.
- Khôi phục:
  ```bash
  docker compose -f docker-compose.prod.yml --env-file .env.prod stop api
  docker compose -f docker-compose.prod.yml --env-file .env.prod exec -T postgres \
    pg_restore -U minimart -d minimart --clean --if-exists < backups/minimart-XXXX.dump
  docker compose -f docker-compose.prod.yml --env-file .env.prod start api
  ```
- **Diễn tập khôi phục mỗi tháng** vào một DB tạm — bản sao lưu chưa từng khôi phục thử thì coi như không có.

## Giám sát

| Gì | Cách |
|---|---|
| API sống/chết | Uptime monitor ngoài (UptimeRobot, Better Stack…) gọi `https://quanly.example.com/api/health` mỗi phút; trả `{"status":"ok","db":"up","redis":"up"}` |
| Hóa đơn kẹt | Trang quản lý → Tổng quan hiện số hóa đơn `failed`/`unknown`; nên xử lý trong ngày |
| Lệch kho | Tổng quan → "tồn âm" (đơn offline bán quá tồn) |
| Log | `docker compose ... logs --tail=200 api` (đã giới hạn 5 × 20 MB mỗi service) |
| Ổ đĩa | `df -h` — thư mục backups và volume postgres |

## Biến môi trường API

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `DATABASE_URL`, `REDIS_URL` | | kết nối |
| `JWT_SECRET`, `JWT_EXPIRES_IN` | `12h` | đăng nhập |
| `CORS_ORIGINS` | | các origin được gọi API, phân cách dấu phẩy |
| `WORKERS_ENABLED` | `true` | tắt nếu chạy thêm instance chỉ phục vụ HTTP |
| `INVOICE_PROVIDER` | `fake` | `fake` \| `misa` (chưa triển khai) |
| `FAKE_INVOICE_MODE` | `ok` | giả lập lỗi: `reject`, `timeout`, `timeout_after_issue`, `down` |
| `INVOICE_SWEEP_MS` | `5000` | chu kỳ quét hóa đơn chờ phát hành |
| `REPORT_REFRESH_MS` | `300000` | chu kỳ làm mới số liệu báo cáo |

## Rủi ro vận hành (từ kế hoạch)
- **Hỗ trợ ngoài giờ:** máy in lỗi lúc 9h tối. Chuẩn bị sẵn: hướng dẫn in lại hóa đơn, đổi khổ giấy 58/80 mm trong cài đặt POS, số điện thoại hỗ trợ.
- **Phần cứng & mạng:** POS chạy offline nên mất mạng vẫn bán được; nhưng hóa đơn điện tử chỉ phát hành khi có mạng lại — giải thích trước với chủ cửa hàng.
