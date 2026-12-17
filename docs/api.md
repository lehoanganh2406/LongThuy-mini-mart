# API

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
| GET | `/categories` | đã đăng nhập — `[{ id, name, productCount }]` |
| POST | `/categories` | owner, manager — `{ name }` |
| GET | `/products?q=&categoryId=&limit=&offset=` | đã đăng nhập |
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

## Bán hàng (POS)
| Method | Đường dẫn | Quyền |
|---|---|---|
| GET | `/stores/:storeId/pos/catalog` | mọi vai trò — toàn bộ danh mục + giá áp dụng + `category` (tên nhóm), để POS cache offline |
| POST | `/stores/:storeId/shifts` | owner, manager, cashier — `{ id (uuid POS sinh), deviceId, openingCash }`; idempotent; 409 `SHIFT_ALREADY_OPEN` kèm `shift` |
| GET | `/stores/:storeId/shifts/current?deviceId=` | `{ shift: Shift \| null }` |
| GET | `/shifts/:id/summary` | `{ shift, orders:{completed,voided}, revenue, byMethod:{cash,...}, expectedCash }` |
| POST | `/shifts/:id/close` | `{ countedCash, note? }` → summary + `difference` |
| POST | `/stores/:storeId/orders` | owner, manager, cashier — xem bên dưới. **201** đơn mới, **200** đơn đã có (`duplicate: true`) |
| GET | `/stores/:storeId/orders?from=&to=&shiftId=` | ISO datetime |
| GET | `/orders/:id` | kèm `lines[]` (có `productName`), `payments[]` |
| POST | `/orders/:id/void` | owner, manager — `{ reason }`; hoàn kho, hủy/cảnh báo hóa đơn |

### Đơn hàng
```jsonc
POST /stores/:storeId/orders
{
  "id": "uuid do POS sinh",          // khóa idempotent — gửi lại bao nhiêu lần cũng được
  "shiftId": "uuid", "deviceId": "Q1",
  "orderNo": "Q1-20261217-0001",     // POS tự đánh số theo quầy
  "soldAt": "2026-12-17T09:30:00+07:00",
  "lines": [{ "productId": "uuid", "barcodeId": "uuid|null", "unitName": "thùng 48", "unitFactor": 48,
              "quantity": 1, "unitPrice": 360000, "discount": 0 }],
  "discountTotal": 0,
  "payments": [{ "method": "cash|bank_transfer|card|ewallet", "amount": 360000, "tendered": 500000, "reference": null }],
  "buyer": null,                     // { name, taxCode, address, email, phone } nếu khách lấy hóa đơn công ty
  "offline": false,                  // true khi đơn tạo lúc mất mạng → luôn được ghi nhận
  "allowNegativeStock": false        // true khi thu ngân xác nhận "vẫn bán" sau lỗi INSUFFICIENT_STOCK
}
→ { "order": {...}, "duplicate": false, "stockWarnings": [{ "productId", "quantity": "-1.000" }] }
```
- Tổng tiền server tự tính: `lineTotal = round(quantity × unitPrice) − discount`; `Σ payments.amount` phải bằng tổng (lỗi 400 `PAYMENT_MISMATCH`).
- Thiếu hàng (online, `allowNegativeStock=false`): **409** `{ code: "INSUFFICIENT_STOCK", productId, available, requested }`.
- Lỗi 4xx khác ngoài 409 khi đồng bộ: dữ liệu sai, không retry; 5xx / mất mạng: retry.

## Hóa đơn điện tử
| Method | Đường dẫn | Quyền |
|---|---|---|
| GET | `/stores/:storeId/invoices?status=` | owner, manager — kèm `orderNo`, `orderStatus` |
| GET | `/stores/:storeId/invoices/counts` | `{ pending, issuing, unknown, failed }` |
| GET | `/invoices/:id` | owner, manager — kèm `events[]` (lịch sử trạng thái) |
| GET | `/orders/:orderId/invoices` | POS in mã tra cứu |
| POST | `/invoices/:id/retry` | owner, manager — chỉ `failed` / `unknown` |
| PUT | `/invoices/:id/buyer` | bổ sung người mua khi chưa phát hành |

Trạng thái: `pending` (chờ phát hành) → `issuing` → `issued` | `failed` | `unknown` (không rõ kết quả, đang đối soát); sau phát hành: `error_notified`, `replaced`, `adjusted`, `cancelled`.

## Báo cáo
| Method | Đường dẫn | Quyền |
|---|---|---|
| GET | `/stores/:storeId/reports/dashboard` | owner, manager — `today{revenue,orders,voided,avgBasket,cost,grossProfit}`, `alerts{lowStock,negativeStock,nearExpiry,invoicesPending,invoicesProblem}` |
| GET | `/stores/:storeId/reports/sales?from=YYYY-MM-DD&to=YYYY-MM-DD` | owner, manager — `days[]`, `total`, `byPaymentMethod` (to không tính) |
| GET | `/stores/:storeId/reports/top-products?from=&to=` | owner, manager |
| GET | `/stores/:storeId/reports/reorder?coverDays=7` | owner, manager, stock_keeper — `[{ name, avgDaily, stock, expiringBeforeArrival, suggestQty, reasons[] }]` |
| GET | `/stores/:storeId/reports/clearance` | owner, manager, stock_keeper — `[{ name, lotCode, expiryDate, daysLeft, quantity, atRiskQty, discountPercent, suggestedPrice, valueAtRisk, reason }]` |
| POST | `/stores/:storeId/reports/refresh` | làm mới số liệu tổng hợp (tự chạy mỗi 5 phút) |

## Website bán hàng (công khai, không cần đăng nhập)
| Method | Đường dẫn | Ghi chú |
|---|---|---|
| GET | `/shop/:tenant` | tên cửa hàng, danh sách cửa hàng, `minDeliveryTotal` |
| GET | `/shop/:tenant/stores/:storeId/catalog` | sản phẩm + giá tại cửa hàng + `inStock`/`lowStock` + `popularity` (bán 14 ngày) + quy cách; **không** lộ giá vốn / số tồn chính xác |
| POST | `/shop/:tenant/stores/:storeId/orders` | `{ customer:{name,phone,address?}, fulfillment:'delivery'\|'pickup', paymentMethod:'cod'\|'bank_transfer', note?, items:[{productId, barcodeId?, quantity}] }` → `{ code, total }`. Giá **server tính**; 409 `OUT_OF_STOCK`; 429 quá 5 đơn/SĐT/giờ |
| GET | `/shop/:tenant/orders/:code?phone=` | tra cứu đơn — phải đúng số điện thoại |

## Đơn online (cửa hàng xử lý)
| Method | Đường dẫn | Quyền |
|---|---|---|
| GET | `/stores/:storeId/online-orders?status=` | owner, manager, cashier |
| GET | `/stores/:storeId/online-orders/counts` | `{ new, confirmed, delivering, ... }` (30 ngày) |
| GET | `/online-orders/:id` | kèm `lines[]` |
| POST | `/online-orders/:id/confirm` | `{ allowNegativeStock? }` — tạo đơn bán thật (cùng id, số đơn `WEB-<mã>`, quầy ảo `WEB`) → trừ kho FEFO, hóa đơn điện tử. Idempotent. 409 `INSUFFICIENT_STOCK` nếu hàng vừa bán ở quầy |
| POST | `/online-orders/:id/deliver` | chỉ đơn giao hàng |
| POST | `/online-orders/:id/complete` | |
| POST | `/online-orders/:id/cancel` | `{ reason }` — đơn đã xác nhận: cần owner/manager, hủy đơn bán (hoàn kho) |

## Lỗi
Mọi lỗi dạng `{ statusCode, message, ...}`; lỗi kiểm tra dữ liệu: `{ message: "Dữ liệu không hợp lệ", errors: [{ path, message }] }`.

## Thử nhanh
```bash
pnpm db:seed
TOKEN=$(curl -s -X POST localhost:3001/api/auth/login -H 'content-type: application/json' \
  -d '{"tenant":"demo","username":"admin","password":"admin123"}' | python3 -c 'import sys,json;print(json.load(sys.stdin)["accessToken"])')
curl -s -H "Authorization: Bearer $TOKEN" localhost:3001/api/products
```
