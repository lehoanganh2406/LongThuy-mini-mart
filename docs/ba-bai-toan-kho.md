# Ba bài toán khó

Ba bài toán này quyết định POS có dùng được ở cửa hàng thật hay không. Mỗi phần: vấn đề → cách giải → bằng chứng (test).

---

## 1. Kho không được lệch

### Vấn đề
Phần mềm bán lẻ thường lưu một cột `so_luong_ton` rồi cộng/trừ trực tiếp. Hậu quả quen thuộc: cuối tháng kiểm kê lệch mà không ai biết lệch từ đâu; hai quầy cùng bán món cuối thì tồn về âm; hàng có hạn dùng bị bán lô mới trước, lô cũ nằm lại tới hết hạn.

### Cách giải
**Sổ kho chỉ ghi thêm.** `stock_movements` là nguồn sự thật — mỗi lần nhập, bán, hủy, điều chỉnh là một dòng mới. Database chặn `UPDATE`/`DELETE`/`TRUNCATE` bằng trigger, nên kể cả code có lỗi hay ai đó sửa tay bằng SQL cũng không xóa được lịch sử. Sai thì ghi bút toán bù.

**Tồn hiện tại là projection do trigger duy trì.** `stock_balances (cửa hàng, lô)` được trigger cập nhật *trong cùng transaction* với dòng sổ kho → không thể có trạng thái "đã ghi sổ mà chưa cập nhật tồn".

**Ràng buộc ở tầng DB.** CHECK theo loại phát sinh (bán phải âm, nhập phải dương), trigger kiểm tra lô thuộc đúng sản phẩm.

**FEFO + khóa dòng.** Khi bán:
```ts
SELECT ... FROM stock_balances JOIN lots ...
WHERE store_id = $1 AND product_id = $2
ORDER BY expiry_date ASC NULLS LAST, received_at
FOR UPDATE OF stock_balances
```
Quầy thứ hai phải chờ quầy thứ nhất commit, rồi PostgreSQL (READ COMMITTED) đọc lại số tồn mới → thấy hết hàng.

**Chống deadlock.** Đơn A có [sữa, bánh], đơn B có [bánh, sữa] → nếu khóa theo thứ tự trong giỏ, hai đơn chờ nhau mãi. Giải pháp: luôn khóa theo `product_id` tăng dần.

**Tồn âm có chủ đích.** Đơn bán offline đã xảy ra ngoài đời; từ chối khi đồng bộ là mất dữ liệu. Nên không có `CHECK tồn ≥ 0` — đơn offline được ghi, tồn âm hiện thành cảnh báo "lệch kho" trên trang quản lý. Đơn online thì chặn, thu ngân phải xác nhận "vẫn bán" (ghi audit log).

### Bằng chứng
- `test/inventory.test.ts`: *10 quầy cùng bán món cuối → đúng 1 quầy bán được*. **Đã kiểm chứng test có tác dụng:** bỏ `FOR UPDATE` → test thất bại với 10/10 quầy bán được.
- *Đơn [A,B] và [B,A] chạy song song 20 lần → không deadlock.*
- `test/db/stock-ledger.test.sql`: trigger chặn UPDATE/DELETE, CHECK dấu, lô sai sản phẩm.

---

## 2. POS chạy khi mất mạng

### Vấn đề
Mạng ở cửa hàng nhỏ chập chờn. POS phụ thuộc server thì mất mạng = ngừng bán. Nhưng bán offline rồi đồng bộ lại sinh ra ba rủi ro: gửi trùng (mạng đứt sau khi server đã nhận), mất đơn, và xung đột tồn kho.

### Cách giải
**ID sinh ở client.** POS tạo `orders.id = crypto.randomUUID()` trước khi gửi. Server `INSERT ... ON CONFLICT (id) DO NOTHING` → gửi lại bao nhiêu lần cũng chỉ có một đơn, trừ kho một lần. Response phân biệt `201` (mới) / `200 duplicate: true`.

**Lưu trước, gửi sau.** Bấm thanh toán → đơn vào IndexedDB outbox → in hóa đơn → xóa giỏ. Hàng đợi đồng bộ chạy nền với retry + backoff. Thu ngân không bao giờ chờ mạng.

**Danh mục offline.** POS tải toàn bộ danh mục + giá áp dụng tại cửa hàng (`/pos/catalog`) vào IndexedDB; quét mã vạch — kể cả mã cân EAN-13 — chạy hoàn toàn local.

**Phân loại lỗi khi đồng bộ.** 5xx / mất mạng → thử lại. 409 thiếu hàng → gửi lại với `offline: true` (đơn đã xảy ra). 4xx khác → đưa vào danh sách "đơn lỗi", không bao giờ xóa.

**`sold_at` ≠ `received_at`.** Lưu cả giờ bán trên máy và giờ server nhận → báo cáo đúng ngày bán, đo được độ trễ đồng bộ.

### Bằng chứng
- `test/sales.test.ts`: *gửi lại cùng đơn → không trừ kho lần hai*; *5 request cùng đơn đến cùng lúc → 1 đơn*; *đơn offline luôn được ghi nhận kể cả tồn âm, kể cả ca đã chốt*.

---

## 3. Hóa đơn điện tử không được phát hành trùng

### Vấn đề
Từ 1/7/2026 (NĐ 254/2026), siêu thị bán lẻ dùng hóa đơn điện tử khởi tạo từ máy tính tiền. Ta tích hợp qua nhà cung cấp (không tự làm chữ ký số). Câu hỏi khó nhất không phải "gọi API thế nào" mà là: **gọi API bị timeout — hóa đơn đã phát hành chưa?** Gửi lại mù quáng → hai hóa đơn cho một đơn hàng (sai luật). Không gửi lại → khách không có hóa đơn.

### Cách giải
**Tách module, tách bằng sự kiện.** Đơn hàng ghi sự kiện `OrderCompleted` vào bảng outbox *cùng transaction*. Relay đọc outbox (`FOR UPDATE SKIP LOCKED`, nhiều relay song song an toàn) → BullMQ → consumer `invoicing`. Consumer ghi `processed_events (consumer, event_id)` cùng transaction với việc xử lý → BullMQ giao trùng cũng chỉ tạo một hóa đơn. Mất mạng, nhà cung cấp sập — bán hàng vẫn chạy.

**Interface `InvoiceProvider` + adapter.** Quy định còn đổi, đổi nhà cung cấp chỉ cần viết adapter mới. Adapter giả lập mô phỏng đủ tình huống: thành công, từ chối, timeout, mất kết nối, và *đã phát hành nhưng mất phản hồi*.

**Trạng thái `unknown` + đối soát.** Mỗi hóa đơn có `reference_code` do ta sinh, gửi kèm mọi lần gọi.
```
pending → issuing → issued
                  → failed   (bị từ chối rõ ràng / chưa kết nối được → retry backoff)
                  → unknown  (timeout, đứt giữa chừng)
unknown → tra findByReference(reference_code)
            có   → issued (không gửi lại)
            không → pending (an toàn để gửi lại)
```
Không giữ khóa DB khi gọi mạng (transaction ngắn để "giữ" hóa đơn, gọi API ngoài transaction). Hóa đơn kẹt ở `issuing` quá 2 phút (tiến trình chết giữa chừng) tự chuyển `unknown`. Mọi lần chuyển trạng thái ghi `invoice_events`.

### Bằng chứng
`test/invoicing.test.ts`:
- *Đã phát hành nhưng mất phản hồi → unknown → đối soát thấy đã có → issued, chỉ gửi đúng 1 lần.*
- *Timeout và chưa phát hành → unknown → đối soát → gửi lại → issued.*
- *BullMQ giao trùng job → chỉ 1 hóa đơn.*
- *3 worker chạy song song → không phát hành trùng.*
- *Hủy đơn trước phát hành → hóa đơn hủy; sau phát hành → giữ nguyên, cảnh báo cần lập hóa đơn điều chỉnh.*

---

## Thêm: gợi ý nhập & xả hàng có tính hạn dùng
Đối thủ có quản lý lô/hạn dùng nhưng dừng ở cảnh báo. Ở đây hạn dùng đi vào quyết định:
- **Nhập hàng:** `cần = bán TB/ngày × (ngày chờ hàng + ngày dự trữ) + tồn tối thiểu − tồn còn dùng được`, trong đó *tồn sẽ hết hạn trước khi hàng mới về không được tính*.
- **Xả hàng:** duyệt lô theo FEFO, so tồn cộng dồn với lượng dự kiến bán được tới ngày hết hạn của từng lô → phần dư là hàng có nguy cơ hủy → đề xuất giảm 15/30/50% theo số ngày còn lại.

Dùng rule giải thích được thay vì ML — chưa có dữ liệu thật, và chủ cửa hàng cần hiểu vì sao hệ thống gợi ý. Test: `test/suggestions.test.ts`.
