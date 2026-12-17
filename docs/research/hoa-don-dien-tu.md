# Nghiên cứu: Hóa đơn điện tử (HĐĐT) cho POS siêu thị mini

> Ngày nghiên cứu: 2026-12-17. Phạm vi: module `invoicing` với interface `InvoiceProvider` và adapter cho từng nhà cung cấp. Hệ thống không tự ký số và không kết nối thẳng với cơ quan thuế (CQT).
>
> **Cảnh báo về nguồn:** Tôi **không mở được nguyên văn** Nghị định 254/2026/NĐ-CP và Thông tư 91/2026/TT-BTC: thuvienphapluat.vn trả về 403, và không tìm thấy bản PDF trên Công báo. Phần quy định dưới đây dựa trên bản tin của EY và KPMG, tài liệu hướng dẫn của MISA, và các bài phân tích có trích số điều. Mỗi mục có ghi mức độ tin cậy:
> - **[XÁC NHẬN - thứ cấp]**: từ hai nguồn độc lập trở lên, có trích số điều cụ thể.
> - **[MỘT NGUỒN]**: chỉ một nguồn thứ cấp nêu.
> - **[ĐỀ XUẤT/TIN BÁO]**: dự thảo hoặc kiến nghị, chưa thấy trong văn bản chính thức.
>
> Trước khi đưa vào sản xuất, cần đối chiếu nguyên văn Điều 6, 8, 9, 10, 14, 15 của NĐ 254 và Điều 10 của TT 91.

---

## 1. Quy định

### 1.1. Khung pháp lý

- NĐ 254/2026/NĐ-CP ban hành ngày 30/6/2026 và có hiệu lực từ 1/7/2026. Nghị định này **thay thế NĐ 123/2020/NĐ-CP**, bao gồm cả các sửa đổi của NĐ 70/2025/NĐ-CP. TT 91/2026/TT-BTC ban hành cùng ngày và thay TT 32/2025/TT-BTC. **[XÁC NHẬN - thứ cấp]** ([EY Tin nhanh 07/2026 (PDF)](https://www.ey.com/content/dam/ey-unified-site/ey-com/vi-vn/technical/tax/documents/ey-vn-decree-254-on-electronic-invoices-and-electronic-documents.pdf), [KPMG](https://kpmg.com/vn/vi/insights/2026/07/decree-254-and-circular-91-on-electronic-invoices.html))
- NĐ 254 **không còn quy định chi tiết** về đăng ký, định dạng, thay thế và điều chỉnh hóa đơn. Các nội dung này được giao cho Bộ Tài chính hướng dẫn tại TT 91. **[XÁC NHẬN - thứ cấp]** ([EY](https://www.ey.com/content/dam/ey-unified-site/ey-com/vi-vn/technical/tax/documents/ey-vn-decree-254-on-electronic-invoices-and-electronic-documents.pdf), mục 6)
- Cục Thuế có Công văn 4831/CT-CS ngày 15/7/2026 giới thiệu điểm mới của hai văn bản. Tôi chưa đọc được nội dung công văn này ([thuvienphapluat](https://thuvienphapluat.vn/hoi-dap-phap-luat/cong-van-4831ctcs-cuc-thue-gioi-thieu-diem-moi-cua-nghi-dinh-2542026-va-thong-tu-912026-hoa-don-die-138097913.html), bị 403).

### 1.2. Ai bắt buộc dùng HĐĐT khởi tạo từ máy tính tiền (HĐ MTT)

- **Điểm c khoản 1 Điều 6 NĐ 254:** tổ chức kinh tế, hộ kinh doanh (HKD) và cá nhân kinh doanh **bán hàng hóa hoặc dịch vụ trực tiếp cho người tiêu dùng** thì dùng HĐ MTT. Các lĩnh vực được nêu gồm trung tâm thương mại, **siêu thị, bán lẻ** (trừ ô tô, xe máy), ăn uống, nhà hàng, khách sạn, vận tải hành khách, vui chơi giải trí, chiếu phim và dịch vụ cá nhân. **[XÁC NHẬN - thứ cấp]** ([MISA helpact](https://helpact.misa.vn/kb/mot-so-cau-hoi-ve-hoa-don-may-tinh-tien-nghi-dinh-254-2026-nd-cp/), [MISA meInvoice](https://www.meinvoice.vn/tin-tuc/48311/nghi-dinh-254-2026-nd-cp-thay-the-nghi-dinh-123/), [Kế toán Bách Khoa](https://ketoanbachkhoa.vn/diem-moi-nghi-dinh-254-2026-nd-cp/))
- **Ngoại lệ:** đơn vị đã đăng ký dùng HĐĐT có mã hoặc không mã thì **được tiếp tục dùng hình thức đã đăng ký** và không bắt buộc chuyển sang HĐ MTT (Điều 7 theo Sapo). **[XÁC NHẬN - thứ cấp]** ([EY](https://www.ey.com/content/dam/ey-unified-site/ey-com/vi-vn/technical/tax/documents/ey-vn-decree-254-on-electronic-invoices-and-electronic-documents.pdf) mục 1, [Sapo](https://www.sapo.vn/blog/nghi-dinh-254-2026-nd-cp))
  - Hệ quả thiết kế: siêu thị mini **có thể** dùng HĐ MTT hoặc HĐ có mã. POS phải hỗ trợ cả hai loại, chọn theo cấu hình của cửa hàng.
- **Ngưỡng doanh thu của HKD (điểm d khoản 1 Điều 6):** HKD và cá nhân kinh doanh có doanh thu năm **trên 1 tỷ đồng** phải dùng HĐĐT có mã của CQT hoặc HĐ MTT có kết nối dữ liệu với CQT. Từ 1 tỷ trở xuống thì tự nguyện. **[XÁC NHẬN - thứ cấp]** ([KPMG](https://kpmg.com/vn/vi/insights/2026/07/decree-254-and-circular-91-on-electronic-invoices.html), [Sapo](https://www.sapo.vn/blog/nghi-dinh-254-2026-nd-cp), [MISA meInvoice](https://www.meinvoice.vn/tin-tuc/48311/nghi-dinh-254-2026-nd-cp-thay-the-nghi-dinh-123/))
  - Lưu ý: một vài bài viết ghi "từ 1 tỷ". KPMG và Sapo đều trích là "**trên** 01 tỷ".
  - Tôi không thấy quy định nào về ngưỡng doanh thu riêng cho **doanh nghiệp**. Doanh nghiệp theo nguyên tắc chung dùng HĐĐT có mã, trừ các lĩnh vực được dùng HĐ không mã (có "siêu thị", "thương mại") với điều kiện đáp ứng yêu cầu truyền dữ liệu. Doanh nghiệp bán lẻ trực tiếp cho người tiêu dùng thì thuộc điểm c nêu trên. ([EY](https://www.ey.com/content/dam/ey-unified-site/ey-com/vi-vn/technical/tax/documents/ey-vn-decree-254-on-electronic-invoices-and-electronic-documents.pdf) mục 1)
- **Miễn phí dịch vụ HĐĐT 12 tháng (Điều 11 NĐ 254):** áp dụng cho một số HKD và doanh nghiệp nhỏ, ví dụ ở địa bàn khó khăn hoặc HKD dưới 10 lao động. Các nguồn mô tả điều kiện không thống nhất. **[MỘT NGUỒN / chưa rõ]** ([thuvienphapluat](https://thuvienphapluat.vn/phap-luat-doanh-nghiep/bai-viet/doi-tuong-duoc-mien-phi-su-dung-hoa-don-dien-tu-tu-1-7-2026-22218.html), [Lao Động](https://news.laodong.vn/kinh-doanh/ho-kinh-doanh-nao-duoc-mien-phi-hoa-don-dien-tu-12-thang-1736668.ldo))

### 1.3. Thời điểm lập hóa đơn và thời điểm gửi dữ liệu

- **Bán hàng:** nguyên tắc vẫn là lập hóa đơn tại thời điểm chuyển giao quyền sở hữu hoặc quyền sử dụng hàng hóa, không phân biệt đã thu tiền hay chưa. Với POS, điều này nghĩa là **lập ngay khi thanh toán xong đơn**. NĐ 254 kế thừa nguyên tắc này. Các bản tin chỉ nêu điểm sửa đổi, không thấy thay đổi gì cho bán lẻ. **[MỘT NGUỒN - suy ra]** ([EY](https://www.ey.com/content/dam/ey-unified-site/ey-com/vi-vn/technical/tax/documents/ey-vn-decree-254-on-electronic-invoices-and-electronic-documents.pdf) mục 4)
- **Mới (khoản 5 Điều 9):** người bán **không có phần mềm lập hóa đơn tự động**, có giao dịch trong giờ làm việc ban đêm theo Bộ luật Lao động, được lập hóa đơn chậm nhất vào ngày làm việc tiếp theo. POS có tích hợp HĐĐT thì không nên dựa vào ngoại lệ này. **[XÁC NHẬN - thứ cấp]** ([EY](https://www.ey.com/content/dam/ey-unified-site/ey-com/vi-vn/technical/tax/documents/ey-vn-decree-254-on-electronic-invoices-and-electronic-documents.pdf), [Sapo](https://www.sapo.vn/blog/nghi-dinh-254-2026-nd-cp))
- **Gửi dữ liệu HĐ MTT đến CQT (khoản 3 Điều 15):** người bán có trách nhiệm **gửi dữ liệu vào cuối ngày**. Không bắt buộc gửi ngay từng hóa đơn, nhưng phải gửi trong ngày. **[XÁC NHẬN - thứ cấp]** ([MISA helpact](https://helpact.misa.vn/kb/huong-dan-thoi-diem-gui-hoa-don-may-tinh-tien-den-co-quan-thue/), [einvoice.vn 06/11/2026](https://einvoice.vn/tin-tuc/hddt-khoi-tao-tu-may-tinh-tien-co-can-chu-ky-so))
  - Chế tài: MISA dẫn Điều 30 NĐ 125/2020, phạt 10–20 triệu đồng nếu chuyển dữ liệu chậm từ 11 ngày làm việc trở lên. Tôi chưa kiểm tra được nghị định xử phạt này có bị sửa đổi sau 2025 hay không. ([MISA helpact](https://helpact.misa.vn/kb/huong-dan-thoi-diem-gui-hoa-don-may-tinh-tien-den-co-quan-thue/))

### 1.4. Có cho xuất gộp cuối ngày với giao dịch nhỏ không? (đề xuất dưới 50.000đ)

- **Diễn biến:** dự thảo sửa NĐ 123 của **Bộ Tài chính** (tháng 3/2026), tại điểm r khoản 4 Điều 10 dự thảo, đề xuất cho HKD có doanh thu không quá 3 tỷ đồng/năm được lập **một hóa đơn tổng hợp cuối ngày** cho các giao dịch **dưới 50.000đ/lần** khi người mua là cá nhân không lấy hóa đơn. **VCCI không phải bên đề xuất mức 50.000đ.** Trong bài góp ý, VCCI cho rằng mức này quá thấp và đề nghị nâng lên **200.000đ**. **[ĐỀ XUẤT/TIN BÁO]** ([LSVN 25/03/2026](https://lsvn.vn/de-xuat-ho-kinh-doanh-co-don-hang-duoi-50-000-dong-lan-duoc-xuat-gop-hoa-don-cuoi-ngay-a170712.html), [VCCI](https://www.vcci.com.vn/tin-tuc/de-xuat-giao-dich-duoi-200-nghin-dong-duoc-lap-hoa-don-tong-theo-ngay), [VnEconomy](https://vneconomy.vn/gop-hoa-don-tong-nguong-50000-dong-da-sat-thuc-te-tieu-dung.htm))
- **Bản chính thức:** theo các bài tóm tắt NĐ 254, **điểm r khoản 4 Điều 9** chỉ cho phép lập hóa đơn tổng cuối ngày hoặc định kỳ trong tháng với **một số dịch vụ** cung cấp cho cá nhân, như ngân hàng, taxi công nghệ, trông giữ xe, chiếu phim. Điều kiện là có hệ thống quản lý giao dịch điện tử chi tiết và cung cấp dữ liệu khi CQT yêu cầu. Ngoài ra còn có cơ sở y tế (điểm m). **Không nguồn nào nhắc ngưỡng 50.000đ cho HKD bán lẻ hàng hóa.** **[MỘT NGUỒN + không thấy phản chứng]** ([Kế toán Bách Khoa](https://ketoanbachkhoa.vn/diem-moi-nghi-dinh-254-2026-nd-cp/), [MISA meInvoice](https://www.meinvoice.vn/tin-tuc/48311/nghi-dinh-254-2026-nd-cp-thay-the-nghi-dinh-123/), [Sapo](https://www.sapo.vn/blog/nghi-dinh-254-2026-nd-cp))
- **Kết luận cho thiết kế:** coi như **chưa được thông qua** với siêu thị mini. MVP phải lập **một hóa đơn cho mỗi đơn hàng**. Có thể thêm cờ cấu hình `allowDailyConsolidation` (mặc định tắt) để bật sau nếu xác nhận được điều khoản.

### 1.5. Mất mạng / gửi dữ liệu chậm

- **Sự cố bất khả kháng (khoản 5 Điều 14 NĐ 254, dẫn khoản 21 Điều 4 Luật Quản lý thuế 108/2025):** sau khi khắc phục sự cố, người bán lập và gửi HĐĐT đến CQT **trong 3 ngày làm việc** và lưu tài liệu chứng minh. **[MỘT NGUỒN]** ([Kế toán Bách Khoa](https://ketoanbachkhoa.vn/diem-moi-nghi-dinh-254-2026-nd-cp/))
- **Không tìm thấy** quy định riêng cho trường hợp POS mất mạng tạm thời, ngoài phạm vi bất khả kháng. Trên thực tế, vì HĐ MTT chỉ phải gửi CQT **cuối ngày**, mất mạng vài giờ không vi phạm nếu dữ liệu được gửi bù trong ngày. Ràng buộc thật nằm ở nhà cung cấp: hóa đơn phải được nhà cung cấp lập và cấp số, hoặc POS sinh mã theo quy tắc của nhà cung cấp, thì mới in hoặc gửi được cho khách.
- **Khuyến nghị kỹ thuật:** dùng hàng đợi outbox. Đơn hàng ở trạng thái `pending` và được thử lại theo cơ chế backoff. Cảnh báo khi đến 20h mà vẫn còn hóa đơn chưa gửi CQT (MISA có tính năng nhắc tương tự ([MISA helpact](https://helpact.misa.vn/kb/huong-dan-thoi-diem-gui-hoa-don-may-tinh-tien-den-co-quan-thue/))). Nếu sự cố kéo dài sang ngày hôm sau, ghi lại log sự cố làm tài liệu chứng minh.

### 1.6. Trường bắt buộc trên HĐ MTT (khoản 4 Điều 10 NĐ 254)

**[XÁC NHẬN - thứ cấp]** ([einvoice.vn](https://einvoice.vn/tin-tuc/hddt-khoi-tao-tu-may-tinh-tien-co-can-chu-ky-so), [KPMG](https://kpmg.com/vn/vi/insights/2026/07/decree-254-and-circular-91-on-electronic-invoices.html), [EY](https://www.ey.com/content/dam/ey-unified-site/ey-com/vi-vn/technical/tax/documents/ey-vn-decree-254-on-electronic-invoices-and-electronic-documents.pdf))

| Nhóm | Nội dung |
|---|---|
| Người bán | Tên, địa chỉ, MST. **Mới:** mã và địa chỉ địa điểm kinh doanh, áp dụng cho HKD có nhiều cửa hàng |
| Người mua | Chỉ khi người mua yêu cầu: tên, địa chỉ, MST, **số định danh cá nhân hoặc số điện thoại**. Nếu không có thì ghi "**Bán cho người tiêu dùng**", không để trống. Theo EY, siêu thị được phép không thể hiện thông tin người mua |
| Hàng hóa/dịch vụ | Tên, đơn giá, số lượng, giá thanh toán |
| Thuế GTGT | Dành cho người nộp thuế theo phương pháp khấu trừ: giá chưa thuế, thuế suất, tiền thuế, tổng tiền thanh toán |
| Thời điểm | Thời điểm lập hóa đơn |
| Tra cứu | Mã của CQT nếu là hóa đơn có mã, hoặc dữ liệu điện tử hay đường dẫn/QR để người mua tra cứu |
| Hình thức thanh toán | Trường **bắt buộc mới** trong *dự thảo* quyết định thành phần dữ liệu XML ([MISA helpact](https://helpact.misa.vn/kb/mot-so-cau-hoi-ve-hoa-don-may-tinh-tien-nghi-dinh-254-2026-nd-cp/)) **[ĐỀ XUẤT]** |
| Ký hiệu | HĐ MTT có ký hiệu 6 ký tự ([Sapo/TT91](https://www.sapo.vn/blog/thong-tu-91-2026-tt-btc)) **[MỘT NGUỒN]** |

- **Chữ ký số:** HĐ MTT có kết nối dữ liệu với CQT **không bắt buộc ký số trên từng hóa đơn** (Điều 8). Điều này phù hợp với yêu cầu không tự làm chữ ký số. **[XÁC NHẬN - thứ cấp]** ([einvoice.vn](https://einvoice.vn/tin-tuc/hddt-khoi-tao-tu-may-tinh-tien-co-can-chu-ky-so), [Kế toán Bách Khoa](https://ketoanbachkhoa.vn/diem-moi-nghi-dinh-254-2026-nd-cp/))
- **Gửi cho người mua:** qua SMS hoặc email, hoặc cung cấp đường dẫn hay mã QR để tra cứu và tải về. Thông tin này cần in trên phiếu tính tiền.

### 1.7. Xử lý sai sót (cơ sở để mô hình hóa trạng thái)

Theo Điều 10 TT 91 **[XÁC NHẬN - thứ cấp]** ([MISA helpact](https://helpact.misa.vn/kb/xu-ly-hoa-don-may-tinh-tien-sai-sot-theo-nghi-dinh-254-2026-nd-cp-2/), [LSVN](https://lsvn.vn/hoa-don-dien-tu-tu-may-tinh-tien-lap-sai-thi-xu-ly-the-nao-a176099.html), [Sapo](https://www.sapo.vn/blog/thong-tu-91-2026-tt-btc), [VOV](https://vov.vn/kinh-te/lap-hoa-don-thay-the-giai-phap-giup-giam-ganh-nang-cho-ke-toan-va-doanh-nghiep-post1320671.vov)):

1. **Sai thông tin không trọng yếu** (tên, địa chỉ, số tiền bằng chữ, nhưng không sai MST, số tiền, thuế suất hay hàng hóa): thông báo cho người mua và gửi **Mẫu 04/SS-HĐĐT** cho CQT. **Không cần lập lại hóa đơn.**
2. **Sai nội dung trọng yếu, áp dụng với HĐ MTT** (điểm c khoản 1 Điều 10): **bắt buộc lập hóa đơn thay thế**, không được chọn điều chỉnh.
3. **Trả hàng:** MISA hướng dẫn hai cách là lập hóa đơn thay thế, hoặc lập hóa đơn điều chỉnh (điểm c khoản 5 Điều 10). **Hai nguồn có xung đột ở điểm này.** Nguồn trên thuvienphapluat nói HĐ MTT "không được chọn hóa đơn điều chỉnh", còn MISA có bài "Hướng dẫn lập hóa đơn điều chỉnh cho hóa đơn máy tính tiền" ([MISA](https://helpact.misa.vn/kb/huong-dan-lap-hoa-don-dieu-chinh-cho-hoa-don-may-tinh-tien-dung-theo-nghi-dinh-254-2026-nd-cp-va-thong-tu-91-2026-tt-btc/)). **Cần xác minh.**
4. **Xử lý tiếp các hóa đơn đã xử lý mà vẫn sai** (điểm a khoản 6): lần sau phải theo **cùng hình thức** đã dùng ở lần đầu. Hóa đơn thay thế bị sai thì lập hóa đơn thay thế mới. Hóa đơn điều chỉnh bị sai thì lập hóa đơn điều chỉnh mới. Như vậy, chuỗi thay thế có thể dài nhiều mắt xích.
5. **Hủy hóa đơn:** **không tìm thấy** quy định nào trong TT 91 cho phép "hủy" một hóa đơn đã lập hợp lệ. Mọi sửa đổi sau khi phát hành đi qua 04/SS, thay thế hoặc điều chỉnh. API của SePay cũng **không có endpoint hủy** hóa đơn đã phát hành, chỉ có xóa bản nháp. Riêng S-Invoice (theo tài liệu tích hợp của Viindoo) vẫn có thao tác "Cancel S-Invoice" kèm thông báo sai sót gửi CQT. Đây là tính năng của nhà cung cấp và cần xác minh nó còn hợp lệ theo TT 91 hay không. ([SePay](https://developer.sepay.vn/en/einvoice-api/tong-quan), [Viindoo](https://viindoo.com/documentation/15.0/applications/finance/accounting-and-invoicing/fiscal-localizations/issue-e-invoice-by-integrating-viindoo-with-viettel-s-s-invoice-service.html))

---

## 2. So sánh nhà cung cấp

Ghi chú: các tài liệu API của nhà cung cấp Việt Nam phần lớn **không công khai hoàn toàn**. Thường phải có tài khoản hoặc ký hợp đồng thì mới được cấp tài liệu và môi trường test. Giá dưới đây là giá niêm yết công khai và **có thể đã cũ**.

| Tiêu chí | **MISA meInvoice** | **Viettel S-Invoice** | **VNPT Invoice** | **EasyInvoice (SoftDreams)** | **BKAV eHoadon** | **M-Invoice / FPT eInvoice** |
|---|---|---|---|---|---|---|
| Tài liệu API công khai | **Có**: [doc.meinvoice.vn](https://doc.meinvoice.vn/about). REST + JSON, có SDK. Có tài liệu enum trạng thái ([InvoiceStatus](https://doc.meinvoice.vn/api/Document/InvoiceStatus.html): trạng thái phát hành + trạng thái gửi CQT + cờ đã gửi email). Lưu ý: từ môi trường của tôi trang trả 451/chặn bot nên không đọc được chi tiết | **Bán công khai**: tài liệu "Mô tả webservice HĐĐT" bản 11/2024 (v2.40) lưu hành dạng [Google Doc](https://docs.google.com/document/d/1pnLbebmPQBmIuEo0iOhbXgrISllt_i2K/export?format=pdf), có API cho HĐ MTT/POS, nhưng không xác nhận được đây là kênh chính thức. Kiểu REST/JSON; [Viindoo](https://viindoo.com/documentation/15.0/applications/finance/accounting-and-invoicing/fiscal-localizations/issue-e-invoice-by-integrating-viindoo-with-viettel-s-s-invoice-service.html) dùng v2 `api-vinvoice.viettel.vn/services/einvoiceapplication/api/` | **Không tìm thấy tài liệu công khai**. Theo kinh nghiệm cộng đồng là SOAP webservice ([SAP Community](https://answers.sap.com/questions/581710/vnpt-e-invoice-integration-with-sap-vietnam-specif.html)); WSDL do VNPT cấp | **Không tìm thấy** | **Không tìm thấy** (chỉ có tin tích hợp với đối tác, ví dụ [Dtech](https://www.bkav.com/top-new/-/view-content/382112/successfully-integrating-bkav-ehoadon-into-dtech-software)) | **Không tìm thấy** |
| Sandbox / test | Có môi trường test (theo tài liệu và [module Odoo](https://viindoo.com/vi/apps/app/17.0/l10n_vn_viin_accounting_meinvoice)). Tài khoản test **phải xin MISA**. Có "Dùng thử" trên web | Demo server `demo-sinvoice.viettel.vn:8443`, MST test `0106026495-999` ([Viindoo](https://viindoo.com/documentation/15.0/applications/finance/accounting-and-invoicing/fiscal-localizations/issue-e-invoice-by-integrating-viindoo-with-viettel-s-s-invoice-service.html)). Tài khoản demo **phải xin Viettel** | Phải liên hệ VNPT | Phải liên hệ | Phải liên hệ (hotline 1900 54 54 14) | – |
| Hỗ trợ HĐ MTT | **Có**, có gói riêng, có nhắc gửi CQT cuối ngày ([meInvoice MTT](https://www.meinvoice.vn/hoa-don-dien-tu-khoi-tao-tu-may-tinh-tien/)) | **Có**, có gói MTT riêng | **Có** ("VNPT Invoice POS") ([VCCI](https://www.vcci.com.vn/tin-tuc/giai-phap-xuat-hoa-don-dien-tu-toi-uu-giup-cac-cua-hang-ban-le-xang-dau)) | Có (theo đại lý) | Không rõ | Không rõ |
| Giá (niêm yết) | Gói MTT: 300 HĐ = 250.000đ; 1.000 = 550.000đ; 10.000 = 3.050.000đ. **Phí khởi tạo 500.000đ** (miễn cho khách đang dùng meInvoice). Gói thường: 300 HĐ = 450.000đ, khởi tạo 1.000.000đ ([báo giá](https://www.meinvoice.vn/bao-gia/?lang=vn); trang ghi hiệu lực 2020, file báo giá 2023) | Gói MTT: 500 HĐ = 302.000đ; 1.000 = 496.000đ; 10.000 = 2.160.000đ (gồm VAT 8%). Phí khởi tạo 500.000đ. Nguồn là **trang đại lý** [viettel-vinvoice.vn](https://viettel-vinvoice.vn/bang-gia-hoa-don-dien-tu/), không phải trang chính thức | Không có bảng giá 2026. Năm 2025 cam kết dưới 50đ/HĐ cho HKD ([VCCI](https://www.vcci.com.vn/tin-tuc/nha-cung-cap-dich-vu-cam-ket-giam-gia-hoa-don-dien-tu-cho-ho-kinh-doanh)); có chương trình VNPT HKD | Đại lý: Gold 300 ≈ 460.000đ, khởi tạo 500.000đ (không rõ ngày) ([Anpha](https://ketoananpha.vn/dich-vu-phan-mem-xuat-hoa-don-tu-may-tinh-tien.html)) | Không tìm thấy | Không tìm thấy |
| Chương trình đối tác cho nhà phát triển | Không thấy chương trình dành riêng cho nhà phát triển. Có chính sách "miễn 100% phí tích hợp" cho **khách hàng** nối meInvoice với hơn 50 phần mềm ([2020](https://www.meinvoice.vn/tin-tuc/9621/misa-mien-phi-tich-hop-hoa-don-dien-tu/)) | Không thấy công khai. Viettel quảng bá khả năng tích hợp API với POS/ERP ([QUASA](https://quasa.io/vi/media/misa-meinvoice-hay-viettel-s-invoice-api-moi-la-chi-phi-kho-thay)) | Không thấy | Không thấy | Không thấy | Không thấy |

**Phương án tham khảo thêm: SePay eInvoice API** (đơn vị trung gian, không nằm trong danh sách đề bài):
- Tài liệu **công khai đầy đủ** tại [developer.sepay.vn](https://developer.sepay.vn/en/einvoice-api/tong-quan). REST, Bearer token. **Sandbox công khai** `einvoice-api-sandbox.sepay.vn`, tách biệt khỏi production.
- Có các endpoint `create`/`issue`/`adjust`/`replace`, theo mô hình bất đồng bộ (trả `tracking_code` rồi poll trạng thái `Pending → Success|Failed`). Có cảnh báo trạng thái "chưa xác nhận được với nhà cung cấp, không gửi lại".
- Các mục **chưa rõ**: nhà cung cấp HĐĐT thật phía sau, có hỗ trợ HĐ MTT không, giá, cách đăng ký sandbox. Tài liệu vẫn dẫn **NĐ 123/TT 78**, chưa cập nhật sang NĐ 254.
- Phù hợp để làm adapter đầu tiên phục vụ demo hoặc đồ án, nhưng có rủi ro phụ thuộc vào một bên trung gian.

---

## 3. Đề xuất

### 3.1. Nhà cung cấp cho MVP

1. **MISA meInvoice (ưu tiên 1).** Đây là nhà duy nhất trong danh sách có **cổng tài liệu API REST công khai** kèm enum trạng thái rõ ràng (phát hành và gửi CQT tách riêng). Có gói HĐ MTT rẻ nhất trong các bảng giá tìm được (300 HĐ = 250.000đ). Tài liệu hướng dẫn nghiệp vụ theo NĐ 254/TT 91 cập nhật nhanh, hữu ích cho cả việc hiểu quy định. Việc cần làm: đăng ký "Dùng thử" và xin tài khoản môi trường test qua MISA.
2. **Viettel S-Invoice (ưu tiên 2).** Đây là API REST được nhiều bên dùng (các module Odoo, Viindoo, wrapper npm không chính thức), nên có nhiều mã nguồn mẫu để tham khảo. Có demo server và MST test. Có gói MTT. Mục đích chính của adapter thứ hai là **kiểm chứng interface `InvoiceProvider`**, để tránh thiết kế bị dính chặt vào riêng MISA.
- Nếu không xin được tài khoản test của MISA hoặc Viettel kịp thời hạn đồ án, dùng **SePay sandbox** làm adapter tạm để demo luồng end-to-end.
- **VNPT, BKAV, EasyInvoice, FPT, M-Invoice:** để sau MVP vì không có tài liệu công khai. Với VNPT, nếu tích hợp thì nhiều khả năng phải làm SOAP.

### 3.2. Trạng thái hóa đơn nên mô hình hóa

Nên tách thành hai trục: **vòng đời nghiệp vụ** (`status`) và **trạng thái truyền CQT** (`tax_submission_status`). Lý do: với HĐ MTT, việc nhà cung cấp phát hành và việc gửi dữ liệu cuối ngày đến CQT là hai bước khác nhau. MISA cũng tách hai trạng thái này.

`status` (vòng đời):

| Trạng thái | Ý nghĩa | Chuyển tiếp |
|---|---|---|
| `draft` | Đã tạo từ đơn POS, chưa gửi nhà cung cấp | → `pending`, `voided` |
| `pending` | Đang chờ trong outbox (mất mạng, chờ thử lại) | → `issuing` |
| `issuing` | Đã gọi nhà cung cấp, đang chờ kết quả (API bất đồng bộ hoặc poll) | → `issued`, `failed`, `unknown` |
| `unknown` | Timeout hoặc không xác nhận được kết quả. **Không tự gửi lại**; phải đối soát qua API tra cứu theo `reference_code` | → `issued`, `failed` |
| `issued` | Đã có số hóa đơn hoặc mã tra cứu | → `replaced`, `adjusted`, `error_notified` |
| `failed` | Nhà cung cấp từ chối (lỗi dữ liệu, hết quota...) | → `pending` (sau khi sửa), `voided` |
| `voided` | Hủy nội bộ **trước khi phát hành**. Chưa có giá trị pháp lý, chỉ xóa bản nháp | (kết thúc) |
| `error_notified` | Đã gửi 04/SS-HĐĐT cho sai sót không trọng yếu. Hóa đơn vẫn có hiệu lực | → `replaced`, `adjusted` |
| `replaced` | Đã bị một hóa đơn thay thế thay cho (bản gốc không còn giá trị) | (kết thúc) |
| `adjusted` | Có một hoặc nhiều hóa đơn điều chỉnh tham chiếu đến (bản gốc vẫn có hiệu lực) | → `adjusted` |
| `cancelled` | Chỉ dùng nếu nhà cung cấp hoặc CQT xác nhận hủy (ví dụ thao tác Cancel của S-Invoice). Giữ lại để tương thích, **không mở cho thu ngân dùng** cho đến khi xác minh được với TT 91 | (kết thúc) |

`tax_submission_status`: `not_required` | `waiting` (chờ gửi cuối ngày) | `sent` | `accepted` | `rejected`.

Loại hóa đơn (`kind`): `original` | `replacement` | `adjustment`. Với `adjustment` thêm `adjustment_type`: `increase` | `decrease` | `info`.

### 3.3. Trường dữ liệu cho bảng `invoices`

```
invoices
  id                      uuid PK
  order_id                uuid FK -> orders (NULL nếu là hóa đơn điều chỉnh không gắn với đơn mới)
  store_id                uuid FK   -- địa điểm kinh doanh (mã + địa chỉ cửa hàng là trường mới theo NĐ 254)
  provider                text      -- 'misa' | 'viettel' | 'sepay' ...
  provider_account_id     text
  invoice_type            text      -- 'cash_register' (MTT) | 'with_code' | 'without_code'
  template_code           text      -- mẫu số (1 = GTGT, 2 = bán hàng)
  series                  text      -- ký hiệu (HĐ MTT: 6 ký tự)
  invoice_number          text NULL -- số HĐ do nhà cung cấp cấp
  tax_authority_code      text NULL -- mã CQT (nếu có)
  lookup_code             text NULL -- mã tra cứu
  lookup_url              text NULL -- link/QR in trên phiếu tính tiền
  reference_code          text UNIQUE  -- idempotency key gửi cho nhà cung cấp
  provider_transaction_id text NULL    -- transactionId / tracking_code
  kind                    text      -- original | replacement | adjustment
  adjustment_type         text NULL
  original_invoice_id     uuid NULL FK -> invoices  -- hóa đơn bị thay thế hoặc điều chỉnh
  status                  text
  tax_submission_status   text
  error_notice_sent_at    timestamptz NULL  -- 04/SS-HĐĐT
  issued_at               timestamptz NULL  -- thời điểm lập
  tax_sent_at             timestamptz NULL
  buyer_type              text      -- 'consumer' (ghi "Bán cho người tiêu dùng") | 'individual' | 'business'
  buyer_name, buyer_legal_name, buyer_tax_code, buyer_address,
  buyer_national_id, buyer_phone, buyer_email   text NULL
  payment_method          text      -- TM | CK | TM/CK | KHAC (dự kiến bắt buộc)
  currency                char(3) default 'VND'
  subtotal_amount         bigint    -- tiền chưa thuế (đồng, số nguyên)
  discount_amount         bigint
  vat_amount              bigint
  total_amount            bigint
  vat_breakdown           jsonb     -- [{rate: 0|5|8|10|-1|-2, taxable, vat}]
  reason                  text NULL -- lý do thay thế/điều chỉnh/sai sót
  attempt_count           int default 0
  last_error_code         text NULL
  last_error_message      text NULL
  next_retry_at           timestamptz NULL
  request_payload         jsonb     -- snapshot gửi đi (phục vụ đối soát, lưu trữ 10 năm)
  response_payload        jsonb
  pdf_url / xml_url       text NULL
  created_by, created_at, updated_at

invoice_lines
  id, invoice_id FK, line_number, line_type (goods|promotion|discount|note),
  product_id, item_code, item_name, unit, quantity numeric(18,2),
  unit_price bigint, discount_amount bigint, vat_rate smallint,
  amount_before_tax bigint, vat_amount bigint, amount bigint

invoice_events  (audit log của các lần chuyển trạng thái và callback/poll)
  id, invoice_id, from_status, to_status, payload jsonb, created_at
```

Chỉ mục gợi ý: `(status, next_retry_at)` cho worker outbox; `(tax_submission_status, issued_at)` cho job cuối ngày; unique `(provider, series, invoice_number)`.

---

## 4. Những điểm chưa chắc chắn / chưa tìm được

1. **Chưa đọc nguyên văn NĐ 254 và TT 91** (thuvienphapluat trả 403). Mọi số điều đều lấy qua nguồn thứ cấp.
2. Ngưỡng HKD là "trên" hay "từ" 1 tỷ đồng. Đa số nguồn ghi "trên".
3. Việc gộp hóa đơn cuối ngày cho giao dịch nhỏ (50.000đ) **không thấy trong bản chính thức** theo các bài tóm tắt, nhưng chưa có nguồn nào khẳng định rõ là đã bị loại bỏ.
4. Với HĐ MTT khi trả hàng, được dùng hóa đơn điều chỉnh hay bắt buộc thay thế: hai nguồn mâu thuẫn.
5. Chưa rõ thao tác "hủy" hóa đơn đã phát hành còn hợp lệ theo TT 91 hay không.
6. Quy định khi mất mạng: chỉ tìm thấy điều khoản về bất khả kháng (3 ngày làm việc), chưa thấy quy định cho sự cố thông thường.
7. Trường "hình thức thanh toán" bắt buộc mới chỉ có trong **dự thảo** quyết định về XML.
8. Giá: bảng của MISA ghi hiệu lực từ 2020/2023; bảng của Viettel lấy từ trang đại lý. Chưa có giá 2026 chính thức. Chưa rõ điều kiện miễn phí 12 tháng theo Điều 11.
9. Tài liệu API của VNPT, BKAV, EasyInvoice, FPT, M-Invoice: không tìm thấy bản công khai. Không thấy chương trình đối tác dành riêng cho nhà phát triển ở nhà cung cấp nào.
10. Nội dung trang doc.meinvoice.vn không đọc được trực tiếp (bị chặn), chỉ biết cấu trúc qua kết quả tìm kiếm.
