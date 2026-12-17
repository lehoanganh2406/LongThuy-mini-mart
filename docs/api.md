# API (tuần 1–4)

Gốc: `http://localhost:3001/api`. Mọi route cần `Authorization: Bearer <token>` trừ `POST /auth/login` và `GET /health`.
Số lượng trả về dạng chuỗi 3 chữ số thập phân (`"48.000"`) để không mất chính xác; tiền là số nguyên VND.

## Đăng nhập
| Method | Đường dẫn | Ghi chú |
|---|---|---|
| POST | `/auth/login` | `{ tenant, username, password }` → `accessToken`, danh sách cửa hàng + vai trò |
| GET | `/auth/me` | |

Vai trò theo cửa hàng: `owner`, `manager`, `cashier`, `stock_keeper`.

## Danh mục
| Method | Đường dẫn | Quyền |
|---|---|---|
| GET | `/products?q=&limit=&offset=` | đã đăng nhập |
| GET | `/products/:id` | đã đăng nhập |
| POST | `/products` | owner, manager — kèm `barcodes[]` (quy cách: `unitName`, `unitFactor`, `salePrice`) |
| PATCH | `/products/:id` | owner, manager |
| POST | `/products/:id/barcodes` | owner, manager |
| PUT | `/stores/:storeId/products/:productId/price` | owner, manager — giá riêng cửa hàng |
| GET | `/stores/:storeId/scan/:code` | mọi vai trò — POS quét mã (mã thường hoặc mã cân `2x PPPPP WWWWW C`) |

## Nhập hàng
| Method | Đường dẫn | Quyền |
|---|---|---|
| GET/POST | `/suppliers` | POST: owner, manager, stock_keeper |
| GET/POST | `/stores/:storeId/purchase-receipts` | owner, manager, stock_keeper — tạo phiếu **nháp** |
| GET | `/purchase-receipts/:id` | như trên |
| POST | `/purchase-receipts/:id/post` | ghi sổ: sinh lô + nhập kho (chỉ 1 lần) |
| POST | `/purchase-receipts/:id/cancel` | chỉ phiếu nháp |

## Kho
| Method | Đường dẫn | Quyền |
|---|---|---|
| GET | `/stores/:storeId/stock?q=&belowMin=true` | mọi vai trò — `belowMin`: hàng cần nhập |
| GET | `/stores/:storeId/stock/near-expiry?days=7` | mọi vai trò — ngưỡng riêng theo `products.near_expiry_days` |
| GET | `/stores/:storeId/products/:productId/lots` | mọi vai trò — tồn theo lô, thứ tự FEFO |
| GET | `/stores/:storeId/stock/movements?productId=` | owner, manager, stock_keeper — thẻ kho |
| POST | `/stores/:storeId/stock/write-offs` | owner, manager, stock_keeper — hủy hàng theo lô, ghi audit |
| POST | `/stores/:storeId/stock/adjustments` | owner, manager — tồn đầu kỳ / sửa sai, ghi audit |

## Thử nhanh
```bash
pnpm db:seed
TOKEN=$(curl -s -X POST localhost:3001/api/auth/login -H 'content-type: application/json' \
  -d '{"tenant":"demo","username":"admin","password":"admin123"}' | python3 -c 'import sys,json;print(json.load(sys.stdin)["accessToken"])')
curl -s -H "Authorization: Bearer $TOKEN" localhost:3001/api/products
```
