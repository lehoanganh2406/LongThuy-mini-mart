# Nghiên cứu bàn giấy: thị trường & quy trình vận hành siêu thị mini Việt Nam

- Ngày lập: 2026-12-17. Toàn bộ link truy cập trong ngày 2026-12-17 (trừ khi ghi khác).
- Phạm vi: siêu thị mini / tạp hóa lớn, 1–5 cửa hàng, nhiều hàng có hạn dùng.
- Phương pháp: WebSearch + WebFetch. **Chưa có khảo sát thực địa.** Phần lớn nguồn tiếng Việt về chủ đề này là blog của chính các hãng phần mềm (Sapo, MISA, KiotViet), nên có thiên lệch bán hàng. Mỗi số liệu dưới đây được gắn mức tin cậy:
  - **[XN]** đã xác nhận trên trang chính thức / văn bản pháp lý / báo chí.
  - **[TK]** tham khảo từ bên thứ ba hoặc blog đối thủ, chưa đối chiếu được.
  - **[SL]** suy luận của người viết, cần kiểm chứng thực địa.

---

## 1. Quy trình vận hành điển hình

### 1.1 Quy mô

| Chỉ số | Giá trị | Mức | Nguồn |
|---|---|---|---|
| Số mặt hàng (SKU) | 2.000–3.000 mặt hàng/siêu thị mini | TK | [Sapo blog, 25/03/2026](https://www.sapo.vn/blog/cach-quan-ly-sieu-thi-mini) |
| Diện tích | 80–120 m² (dạng tiện ích), 120–160 m², tối đa ~200 m² (dạng đầy đủ) | TK | [FPT Shop](https://fptshop.com.vn/tin-tuc/danh-gia/sieu-thi-mini-176427) |
| Vốn mở | 350–700 triệu đ (siêu thị gia đình) | TK | [Sapo blog](https://www.sapo.vn/blog/mo-sieu-thi-mini-can-bao-nhieu-von) |
| Doanh thu/ngày (chuỗi lớn, để so sánh) | Bách Hóa Xanh ~55,4 tr đ/cửa hàng/ngày (Q2/2026); WinCommerce ~25,5 tr; WinMart+ ~17,7 tr (Q1/2026) | XN (báo chí, số Q&Me) | [CafeF](https://cafef.vn/bach-hoa-xanh-va-wincommerce-so-ke-hieu-qua-van-hanh-va-bai-toan-loi-nhuan-cua-2-ong-lon-nganh-ban-le-188260805174445439.chn) |
| Số cửa hàng siêu thị mini toàn quốc | ~10.000, dự báo >30.000 vào 2030 | TK | [vnbusiness](https://vnbusiness.vn//sieu-thi-mini-phu-khu-dan-cu-tiem-tap-hoa-chiu-suc-ep-canh-tranh.html) |
| Số đơn/ngày | **Không tìm được số liệu.** Ước tính: cửa hàng độc lập doanh thu 5–15 tr đ/ngày, giá trị đơn 50–120 nghìn đ → **~60–250 đơn/ngày**, dồn vào giờ cao điểm 17h–20h | SL | — |
| Nhân sự | **Không có số liệu.** Nguồn chỉ nói chủ có thể kiêm thu ngân để tiết kiệm. Ước tính 2–6 người/cửa hàng, 2 ca, 1 thu ngân/ca, chủ hoặc người nhà kiêm nhập hàng | SL | [Sapo blog](https://www.sapo.vn/blog/mo-sieu-thi-mini-kinh-doanh-co-lai-khong) |

Ghi chú: mốc doanh thu 1 tỷ/năm tương đương ~2,74 tr đ/ngày, nên phần lớn siêu thị mini (không phải tạp hóa nhỏ) gần như chắc chắn vượt ngưỡng bắt buộc HĐĐT (xem mục 1.6). [SL]

### 1.2 Nhập hàng
- Nguồn hàng: nhà phân phối/đại lý cấp 1 của hãng (sales ghé cửa hàng hoặc nhận đơn qua Zalo/điện thoại), chợ đầu mối khi cần bổ sung gấp, đặt trực tiếp với nhà cung cấp để bỏ trung gian. [TK] [Sapo – nguồn hàng tạp hóa](https://www.sapo.vn/blog/nguon-hang-tap-hoa), [MISA AMIS – nhà phân phối tạp hóa](https://amis.misa.vn/201723/nha-phan-phoi-hang-tap-hoa/)
- Việc đặt hàng qua Zalo với sales là hiểu biết phổ biến, nhưng **không tìm được nguồn công khai mô tả chi tiết** (tần suất, công nợ gối đầu, hạn thanh toán). Cần hỏi thực địa. [SL]
- Gợi ý nhập hàng mà các phần mềm đang làm khá thô. Ví dụ Nhanh.vn tính: `SL cần nhập = SL bán TB/ngày × 30 − tồn có thể bán − hàng sắp chuyển tới + tồn tối thiểu`, tức chỉ dựa trên lượng bán gần nhất, không tính mùa vụ hay hạn dùng. [XN] [Nhanh – Dự báo nhập hàng](https://pos.manual.nhanh.vn/pos/kho-hang/du-bao-nhap-hang)

### 1.3 Hàng bán theo cân / không mã vạch
- Rau củ, thịt cá, đồ khô bán theo ký: nhân viên quầy cân đóng gói, cân in tem mã vạch EAN-13 rồi dán lên; thu ngân quét tem đó. [TK] [emin.vn – cân siêu thị](https://emin.vn/jeonjajeoul-syupeomakes-jeoul-657/pc.html)
- Cấu trúc mã cân phổ biến (ví dụ Nhanh.vn): **2 số tiền tố (do cửa hàng chọn, ví dụ 26) + 5 số mã sản phẩm + 5 số trọng lượng tính bằng gram + 1 số kiểm**. Tiền tố cân phải khác đầu số mã vạch thường. Một số cân mã hóa **giá** thay vì trọng lượng. [XN] [Nhanh – Sản phẩm cân đo](https://pos.manual.nhanh.vn/pos/san-pham/khainiem-sp/loai-san-pham/san-pham-can-do). GS1 dành tiền tố 20–29 cho mã nội bộ cửa hàng [SL, theo kiến thức nền; chưa đối chiếu tài liệu GS1].
- Hàng không mã vạch khác (bánh mì, hàng tự đóng gói, hàng lẻ) thường dùng mã nội bộ in tem, hoặc phím tắt/tìm theo tên tại quầy. [SL]

### 1.4 Quy đổi đơn vị
- Nhập theo thùng/lốc, bán theo lon/chai/gói. Mỗi đơn vị có **mã vạch riêng** (thùng có mã ITF/EAN khác lon) và giá bán riêng (giá lốc thường rẻ hơn 6 × giá lon). Tất cả phần mềm lớn đều hỗ trợ "đơn vị tính quy đổi". [SL – hiểu biết nghiệp vụ; chưa có nguồn công khai đo tỷ lệ cửa hàng bán theo lốc]

### 1.5 Thanh toán
- **Không có khảo sát công khai nào đo tỷ lệ tiền mặt / QR tại tạp hóa hay siêu thị mini.** Các dữ kiện rời rạc:
  - NHNN: số giao dịch không dùng tiền mặt đầu năm 2026 tăng hơn 40% so với cùng kỳ. [XN] [VCCI/TTXVN, 21/04/2026](https://vcci.com.vn/tin-tuc/nghich-ly-dong-tien-truoc-nguong-cua-minh-bach-bai-1-khi-ho-kinh-doanh-de-dat-voi-chuyen-khoan)
  - Kênh truyền thống vẫn chiếm 70–75% thị phần bán lẻ TP.HCM. [XN] [Sài Gòn Times, 07/2026](https://thesaigontimes.vn/saigontimes/tphcm-muon-keo-70-thi-phan-ban-le-truyen-thong-vao-thanh-toan-so/)
  - **Nghịch lý thuế:** từ khi bỏ thuế khoán (NĐ 68/2026, hiệu lực 5/3/2026), có chủ tạp hóa *ưu tiên tiền mặt* vì "chuyển khoản thì mọi thứ đều hiện trên sao kê". [XN – trích dẫn báo chí] [VCCI/TTXVN](https://vcci.com.vn/tin-tuc/nghich-ly-dong-tien-truoc-nguong-cua-minh-bach-bai-1-khi-ho-kinh-doanh-de-dat-voi-chuyen-khoan)
  - Phần lớn QR ở tiểu thương vẫn là kiểu "quét rồi tự nhập tiền" (chuyển khoản thủ công), không phải QR động gắn với đơn hàng; NAPAS đang đẩy QR thanh toán chuẩn hóa (VietQRPay). [TK] [VnEconomy](https://vneconomy.vn/tu-chuyen-khoan-ca-nhan-den-thanh-toan-thuong-mai-chuan-quoc-gia.htm)
- Hệ quả: POS cần ghi nhận **thanh toán hỗn hợp** (một phần tiền mặt, một phần chuyển khoản) và đối soát chuyển khoản thủ công. Tỷ lệ thực tế phải hỏi thực địa. [SL]

### 1.6 Hóa đơn điện tử (bối cảnh pháp lý 12/2026)
- **NĐ 141/2026/NĐ-CP** (hiệu lực hồi tố từ 1/1/2026) nâng ngưỡng doanh thu áp dụng chính sách và quản lý thuế của hộ kinh doanh từ 500 triệu lên **1 tỷ đ/năm**. Hộ trên 1 tỷ phải dùng HĐĐT có mã hoặc **HĐĐT khởi tạo từ máy tính tiền** kết nối cơ quan thuế. Hộ dưới 1 tỷ thì không bắt buộc. Hộ mới hoặc hộ có doanh thu lũy kế vượt 1 tỷ trong năm phải đăng ký trong 30 ngày. **Hộ có nhiều địa điểm dùng chung MST và phải ghi mã địa điểm trên hóa đơn.** [XN] [VnEconomy, 29/04/2026](https://vneconomy.vn/ho-kinh-doanh-co-doanh-thu-duoi-1-ty-dong-chua-bat-buoc-dung-hoa-don-dien-tu.htm)
- **NĐ 254/2026/NĐ-CP** sửa quy định hóa đơn, áp dụng từ 1/7/2026. Doanh thu tính gộp mọi kênh bán. [XN] [Báo Pháp Luật, 19/11/2026](https://doanhnhan.baophapluat.vn/ap-dung-hoa-don-dien-tu-voi-ho-kinh-doanh-tu-ngay-1-7-2026-phan-dinh-ro-truong-hop-bat-buoc-va-mien-tru.html). Nguồn trước đó là NĐ 70/2025 (bổ sung HĐĐT từ máy tính tiền vào NĐ 123/2020). [XN] [MISA meInvoice](https://www.meinvoice.vn/?p=31627)
- **Chưa đọc văn bản gốc NĐ 254/2026**, nên định dạng dữ liệu bắt buộc (các trường, mã cơ quan thuế, thời hạn gửi dữ liệu) cần xác minh tiếp. Thực tế các POS đều làm HĐĐT qua một nhà cung cấp hóa đơn (T-VAN), không tự gửi thẳng lên thuế. [SL]

### 1.7 Đối soát ca, kiểm kê
- Đối soát ca: không tìm được nguồn công khai mô tả chi tiết. Nghiệp vụ thường gặp: mở ca với tiền đầu ca, chốt ca đếm két so với doanh thu tiền mặt trên phần mềm, ghi chênh lệch. Các phần mềm theo dõi số hóa đơn và doanh số theo nhân viên. [SL; TK – [Sapo](https://www.sapo.vn/blog/cach-quan-ly-sieu-thi-mini)]
- Kiểm kê: các blog đều khuyên kiểm kho định kỳ và kiểm theo nhóm hàng (kiểm cuốn chiếu). Không có nguồn nào cho tần suất thực tế. [TK] [MISA eShop – quản lý tạp hóa giảm thất thoát](https://www.misaeshop.vn/?p=5833)

### 1.8 Hàng cận date
- **Giảm giá, dán tem sale** cho hàng cận date; hàng hết date thì **hủy** (các chuỗi đều hủy). Có nơi tặng hoặc cho nhân viên. [TK – ý kiến diễn đàn] [VOZ "Hỏi về hàng hết date", 05/2026](https://voz.vn/t/hoi-ve-hang-het-date.1234901/)
- **Trả hoặc đổi nhà cung cấp:** ở kênh MT, hợp đồng thường quy định được trả khi **hạn dùng còn lại dưới một số ngày (ví dụ 30 ngày)**, hoặc nhà cung cấp hỗ trợ chi phí xử lý hàng cận date. [TK] [Brands Vietnam – thu đổi trả hàng kênh MT](https://www.brandsvietnam.com/congdong/topic/mt-customer-supply-chain-6-quy-trinh-thu-doi-va-tra-hang-kenh-mt). Siêu thị mini độc lập có được điều khoản này không thì **chưa rõ**, cần hỏi thực địa.
- Rủi ro pháp lý và uy tín: siêu thị từng bị phát hiện bán sữa quá hạn. [XN] [VnExpress](https://vnexpress.net/sieu-thi-ban-sua-qua-date-2673343.html)
- Sapo có tính năng lô/HSD: cảnh báo trước N ngày theo từng mã hàng, danh sách lô theo chi nhánh, trả hàng nhập theo lô với gợi ý FEFO (FEFO chỉ được nêu ở nghiệp vụ trả hàng nhập, không nêu ở lúc bán). [XN] [Sapo, cập nhật 29/04/2025](https://www.sapo.vn/cap-nhat-tinh-nang/quan-ly-lo-han-su-dung-hieu-qua-voi-3-tinh-nang-moi)

---

## 2. Nỗi đau thường gặp

Lưu ý: **không truy cập được nhóm Facebook** (cần đăng nhập) và tinhte.vn (trả về 403). Nguồn diễn đàn còn lại thưa; phần lớn bằng chứng đến từ blog của hãng phần mềm.

| Nỗi đau | Bằng chứng | Nguồn |
|---|---|---|
| **Gian lận thu ngân** | Bớt tiền mặc cả; **gộp đơn nhiều khách để đủ điều kiện khuyến mãi** "mua 2 tặng 1"/giảm theo ngưỡng; biện pháp khuyên dùng là bắt buộc in hóa đơn mỗi lần bán và phân quyền | [MISA eShop](https://www.misaeshop.vn/?p=118), [MISA eShop – thất thoát](https://www.misaeshop.vn/tin-tuc/1087/that-thoat-hang-hoa/) [TK] |
| **Thất thoát / lệch kho** | Ghi sổ tay, Excel rời rạc dẫn đến sai lệch, kiểm kê mất thời gian. MISA nêu tỷ trọng 28% do nhân viên, 38% do trộm bên ngoài, nhưng **không ghi nguồn số liệu**, không nên trích như sự thật | [MISA eShop](https://www.misaeshop.vn/?p=5833) [TK] |
| **Excel không mở rộng được** | "Tuyệt nhiên khuyên thớt đừng xài excel, một lúc nào đó nó sẽ rối nùi cả lên"; ý kiến ngược lại: "Mô hình nhỏ 1 cửa hàng thì excel mà vã" | [VOZ "Kiot Việt", 2021](https://voz.vn/t/kiot-viet.428682/) [TK] |
| **Hàng hết hạn** | Phải kiểm date thủ công; hàng hết date bị hủy; nguy cơ bán quá hạn | [Sapo – lô date](https://www.sapo.vn/blog/sapo-ra-mat-tinh-nang-quan-ly-san-pham-theo-lo-date), [VOZ](https://voz.vn/t/hoi-ve-hang-het-date.1234901/), [VnExpress](https://vnexpress.net/sieu-thi-ban-sua-qua-date-2673343.html) |
| **Mất mạng** | POS đám mây cần chế độ offline; người dùng được khuyên "xác nhận trực tiếp" khả năng bán khi mất Internet, và kiểm tra **đơn offline có bị trùng số khi đồng bộ không**. Sapo có "Auto Offline", tự đồng bộ khi có mạng lại | [Sapo Auto Offline](https://www.sapo.vn/cap-nhat-tinh-nang/tinh-nang-auto-offline), [MISA eShop – offline](https://www.misaeshop.vn/?p=2824) |
| **Phần cứng – máy in** | Máy in 80mm dùng nhầm giấy 58mm thì kẹt; kết nối qua USB/LAN/Bluetooth; cần hướng dẫn xử lý lỗi từ A đến Z | [MISA eShop – Xprinter XP-Q805KL](https://www.misaeshop.vn/?p=41363) [TK] |
| **Phần cứng – đầu tư** | Máy POS all-in-one 6–17 tr đ (Sapo S6 ~5,99 tr, Sunmi T2S ~12–17 tr) | [Sapo blog](https://www.sapo.vn/blog/may-tinh-tien-sieu-thi) [TK] |
| **Thuế / tâm lý né minh bạch** | Có chủ tạp hóa ngại chuyển khoản vì lo hiện trên sao kê, kê khai phức tạp | [VCCI/TTXVN](https://vcci.com.vn/tin-tuc/nghich-ly-dong-tien-truoc-nguong-cua-minh-bach-bai-1-khi-ho-kinh-doanh-de-dat-voi-chuyen-khoan) [XN] |
| **Hỗ trợ / dễ dùng** | Người dùng chọn KiotViet vì "Support tốt nhất", "dễ dùng, dễ sửa hơn" Sapo | [VOZ](https://voz.vn/t/kiot-viet.428682/) [TK] |

---

## 3. Đối thủ

### 3.1 Bảng giá và tính năng (truy cập 2026-12-17)

| Phần mềm | Giá gói bán lẻ (đ/tháng) | Lô/HSD | HĐĐT (từ MTT) | Offline | Gợi ý nhập |
|---|---|---|---|---|---|
| **KiotViet** [XN – trang chính thức](https://www.kiotviet.vn/phi-dich-vu/) | Hỗ trợ **270.000** (1 chi nhánh, 3 tài khoản); Chuyên nghiệp **330.000** (+270.000/chi nhánh); Cao cấp **490.000** (+375.000/chi nhánh); thêm kho 150.000/kho | **Không xác nhận được** (trang giá không nhắc đến, không tìm thấy tài liệu hỗ trợ) | Có, **miễn phí** trong gói: 5.000 HĐ/năm (Hỗ trợ), 20.000 HĐ/chi nhánh/năm (Chuyên nghiệp), 50.000 (Cao cấp); kèm chữ ký số. Nguồn không nói rõ là "từ máy tính tiền" | Có (theo bài review; không có tài liệu chính thức) [TK] | Không xác nhận được |
| **Sapo POS** [XN – trang chính thức](https://www.sapo.vn/bang-gia-sapo-pos.html) | Start Up **170.000**; Pro **249.000** (1 cửa hàng, +200.000/cửa hàng); Omni **449.000** (2 cửa hàng); Advanced **600.000**; Growth **999.000** (5 cửa hàng). Phí khởi tạo 1–3 tr đ, miễn nếu ký từ 2 năm | **Có**: cảnh báo cận date, danh sách lô, trả NCC theo FEFO [XN](https://www.sapo.vn/cap-nhat-tinh-nang/quan-ly-lo-han-su-dung-hieu-qua-voi-3-tinh-nang-moi); chưa rõ áp dụng cho gói nào | Có, phát hành HĐĐT trên app bán hàng, phát hành hàng loạt | **Có**: "bán hàng khi mất mạng, tự động đồng bộ" | Không thấy trên trang giá |
| **MISA eShop** | Không thống nhất. Trang bảng giá (23/09/2026): Miễn phí / Cơ bản **99.000** / Chuyên nghiệp **299.000** / Cao cấp **699.000** [TK](https://www.misaeshop.vn/?p=24283). Báo giá PDF 04/2025: bán tại cửa hàng 2.388.000–4.788.000 đ/năm (~199–399k/tháng). **Miễn phí trọn đời bản mobile cho hộ ≤1 tỷ** [TK](https://www.misaeshop.vn/?p=2824) | Không xác nhận được cho eShop (MISA SME/AMIS kế toán thì có) | Có: menu có mục "Hóa đơn điện tử từ máy tính tiền"; tặng HĐĐT | **Có**: tự chuyển offline, vẫn in hóa đơn, đồng bộ lại khi có mạng | Không xác nhận được |
| **POS365** | **Không xác nhận được giá chính thức** (trang bảng giá trả về 404). Bên thứ ba: 1.650.000 đ/năm; gói vĩnh viễn 6,6–7,8 tr đ; ~162.000 đ/tháng | Không xác nhận được ("quản lý kho còn hạn chế" theo MISA) | Không xác nhận được | Có (theo FPT Shop) [TK](https://fptshop.com.vn/tin-tuc/danh-gia/phan-mem-quan-ly-ban-hang-sieu-thi-185730) | Không xác nhận được |
| **Nhanh.vn** | **Không xác nhận được trên trang chính thức.** Bên thứ ba: POS Basic ~250.000/cửa hàng (5 người dùng), POS Pro ~350.000 (không giới hạn); Ecom +100.000 [TK](https://quasa.io/vi/media/kiotviet-hay-nhanhvn-hop-hon-cho-shop-vua-ban-quay-vua-ban-san) | **Có** (sản phẩm theo lô, lọc theo HSD) [XN](https://pos.manual.nhanh.vn/pos/san-pham/khainiem-sp/loai-san-pham/san-pham-theo-lo) | Không xác nhận được | Không xác nhận được | **Có** (dự báo nhập theo bán TB) [XN](https://pos.manual.nhanh.vn/pos/kho-hang/du-bao-nhap-hang) |
| **iPOS** | **Không công khai giá bán lẻ**; mạnh F&B, "chi phí bản quyền khá cao" [TK](https://fptshop.com.vn/tin-tuc/danh-gia/phan-mem-quan-ly-ban-hang-sieu-thi-185730) | Không xác nhận được | Không xác nhận được | Không xác nhận được | Không xác nhận được |
| **Sapo 6870** (miễn phí cho hộ) | Miễn phí 2 năm, 2.000 HĐĐT, chữ ký số 3 tháng; app điện thoại, sổ S1a/S2a-HKD [TK – blog Sapo 25/11/2026](https://www.sapo.vn/blog/phan-mem-mien-phi-cho-ho-kinh-doanh) | — | Có (trên điện thoại, không cần máy tính tiền) | — | — |
| **Loyverse** | Lõi miễn phí, tính năng nâng cao từ 5 USD/tháng [TK](https://www.misaeshop.vn/?p=2824) | Không | Không (không có HĐĐT VN) | Có | Không |
| **VQFree / DantriSoft / An Việt** | Bản cài Windows offline, có bản miễn phí; bản trả phí 2,99–9,99 tr đ một lần (DantriSoft) [TK](https://www.misaeshop.vn/?p=2824) | — | Không xác nhận | Có (lưu cục bộ) | — |

Bổ sung: KiotViet **miễn phí phân hệ Thuế & Kế toán cho hộ kinh doanh**: tự ghi 7 loại sổ theo TT88/2021 và tờ khai theo TT40/2021 (09/2025). [XN] [VCCI](https://www.vcci.com.vn/news/kiotviet-mien-phi-phan-mem-ke-toan-cho-ho-kinh-doanh)

### 3.2 Nhận xét
- Mặt bằng giá gói lõi 1 cửa hàng: **170.000–330.000 đ/tháng**; mỗi cửa hàng thêm **+200.000–375.000 đ/tháng**. HĐĐT và chữ ký số đã thành tính năng **tặng kèm hoặc miễn phí**, không còn là điểm khác biệt.
- Phân khúc hộ ≤1 tỷ bị kéo về **miễn phí** (MISA eShop mobile, Sapo 6870). Cạnh tranh giá ở phân khúc này là vô ích.
- **Khoảng trống có thể khai thác:** lô/HSD có ở Sapo và Nhanh, nhưng chỉ dừng ở *cảnh báo + danh sách*. Chưa thấy ai **gắn hạn dùng vào gợi ý nhập** (đừng nhập nhiều thứ bán chậm, hạn ngắn), **gợi ý xả hàng** (giảm bao nhiêu, khi nào) hay **theo dõi điều kiện trả NCC theo số ngày HSD còn lại**. Gợi ý nhập của Nhanh chỉ là bán TB × 30. [SL dựa trên các nguồn trên]

---

## 4. Kết luận cho sản phẩm

### 4(a) Giả định dữ liệu/nghiệp vụ cho schema

| # | Giả định | MVP? | Căn cứ |
|---|---|---|---|
| 1 | **Một sản phẩm, nhiều mã vạch** (mã hãng, mã nội bộ, mã cũ khi đổi bao bì) | **Chắc chắn cần** | Thực tế đổi bao bì, hàng nhập khẩu dán tem phụ [SL] |
| 2 | **Đơn vị quy đổi**: đơn vị cơ sở + các đơn vị (lốc=6, thùng=24), **mỗi đơn vị có mã vạch và giá bán riêng**; tồn kho luôn lưu theo đơn vị cơ sở | **Chắc chắn cần** | 1.4 |
| 3 | **Bán theo cân**: số lượng thập phân (`numeric`, không dùng `int`); parser mã EAN-13 cân (tiền tố cấu hình được, mã sản phẩm 5 số, trọng lượng gram hoặc giá) | **Chắc chắn cần** (ngách có rau, thịt, đồ tươi) | [Nhanh](https://pos.manual.nhanh.vn/pos/san-pham/khainiem-sp/loai-san-pham/san-pham-can-do) |
| 4 | **Lô + hạn dùng**: `lot(product_id, store_id, lot_code?, expiry_date, qty, cost)`; nhập hàng tạo lô; bán trừ lô theo **FEFO tự động** (thu ngân không phải chọn lô); cho phép sản phẩm **không** quản lý lô | **Chắc chắn cần** (là định vị sản phẩm) | 1.8, [Sapo](https://www.sapo.vn/cap-nhat-tinh-nang/quan-ly-lo-han-su-dung-hieu-qua-voi-3-tinh-nang-moi) |
| 5 | **Sổ cái tồn kho bất biến** (`stock_movement`: nhập, bán, trả, hủy, điều chỉnh kiểm kê, chuyển kho; có `reason`, `user_id`, `ref_doc`); tồn hiện tại là số suy ra hoặc cache | **Chắc chắn cần** ("không lệch kho") | Mục 2 |
| 6 | **Hủy hàng / xuất hủy** có lý do (hết hạn, hỏng, mất) và giá vốn, để báo cáo thất thoát | **Chắc chắn cần** | 1.8 |
| 7 | **Trả hàng nhà cung cấp theo lô** + thuộc tính NCC "được trả khi HSD còn ≤ N ngày" | Cần (phiếu trả NCC); quy tắc N ngày **để sau** | [Brands Vietnam](https://www.brandsvietnam.com/congdong/topic/mt-customer-supply-chain-6-quy-trinh-thu-doi-va-tra-hang-kenh-mt) |
| 8 | **Ngưỡng cảnh báo cận date theo sản phẩm hoặc nhóm** (sữa 7 ngày, mì 30 ngày...) | **Chắc chắn cần** | [Sapo](https://www.sapo.vn/cap-nhat-tinh-nang/quan-ly-lo-han-su-dung-hieu-qua-voi-3-tinh-nang-moi) |
| 9 | **Đa cửa hàng**: `store` có **mã địa điểm kinh doanh** (in trên hóa đơn), cùng MST của hộ; tồn, lô, ca theo cửa hàng | **Chắc chắn cần** (schema), giao diện đa cửa hàng có thể làm sau | [VnEconomy – NĐ 141](https://vneconomy.vn/ho-kinh-doanh-co-doanh-thu-duoi-1-ty-dong-chua-bat-buoc-dung-hoa-don-dien-tu.htm) |
| 10 | **Giá bán theo cửa hàng** (bảng giá mặc định + ghi đè theo store) | Schema: **cần**; giao diện: để sau | Đối thủ tính phí theo chi nhánh [SL] |
| 11 | **Hóa đơn điện tử**: lưu trạng thái phát hành (nháp → đã gửi → có mã/lỗi), số HĐ, mã CQT, ký hiệu, payload; tích hợp qua nhà cung cấp HĐĐT; **hàng đợi khi offline** | **Chắc chắn cần** (định vị "đúng luật") | 1.6 |
| 12 | **Thông tin người mua tùy chọn** (MST/tên/địa chỉ công ty khi khách lấy hóa đơn) | **Chắc chắn cần** | 1.6 [SL] |
| 13 | **Thanh toán nhiều phương thức trên 1 đơn** (tiền mặt + chuyển khoản), có tiền khách đưa và tiền thối; mã tham chiếu chuyển khoản | **Chắc chắn cần** | 1.5 |
| 14 | **Ca làm việc**: mở ca (tiền đầu ca), chốt ca (tiền đếm thực tế, chênh lệch), mọi hóa đơn gắn `shift_id`, `cashier_id` | **Chắc chắn cần** | Mục 2 (gian lận) |
| 15 | **Nhật ký thao tác nhạy cảm**: hủy món, xóa đơn, sửa giá, giảm giá tay, mở két; phân quyền theo vai trò | **Chắc chắn cần** | [MISA](https://www.misaeshop.vn/?p=118) |
| 16 | **ID đơn sinh ở client (UUID) + số hóa đơn theo thiết bị/ca** để bán offline không trùng số khi đồng bộ | **Chắc chắn cần** | [MISA – offline](https://www.misaeshop.vn/?p=2824) |
| 17 | **Khuyến mãi đơn giản**: giảm % hoặc số tiền theo sản phẩm, có thời hạn; **giá xả cận date gắn vào lô** | **Chắc chắn cần** (giá xả theo lô); mua X tặng Y, ngưỡng hóa đơn: **để sau** | Mục 2: gộp đơn để gian lận khuyến mãi theo ngưỡng |
| 18 | **Nhà cung cấp + phiếu nhập** (giá nhập, lô, HSD, chiết khấu) + **công nợ phải trả NCC** | Phiếu nhập: **cần**; công nợ NCC: **cần ở mức tối thiểu** (số dư, thanh toán) | 1.2 [SL] |
| 19 | **Bán nợ khách quen** (công nợ phải thu, hạn mức) | **Để sau** (cần hỏi thực địa; phổ biến ở tạp hóa, ít hơn ở siêu thị mini) | [Sapo – bán nợ](https://www.sapo.vn/blog/ban-no-la-gi) |
| 20 | **Tồn tối thiểu/tối đa, thời gian giao hàng (lead time) của NCC, chu kỳ đặt hàng** cho gợi ý nhập | Trường dữ liệu: **cần**; thuật toán nâng cao (mùa vụ): **để sau** | [Nhanh](https://pos.manual.nhanh.vn/pos/kho-hang/du-bao-nhap-hang) |
| 21 | **Kiểm kê theo phiên** (theo nhóm/kệ, chốt số hệ thống tại thời điểm bắt đầu, sinh điều chỉnh) | **Chắc chắn cần** | 1.7 |
| 22 | **Chuyển kho giữa cửa hàng** | Để sau (khi có ≥2 cửa hàng) | — |
| 23 | Combo/bộ quà, biến thể (size, vị) | Để sau | — |
| 24 | Khách hàng thành viên, tích điểm | Để sau | — |
| 25 | Đồng bộ sàn TMĐT, bán online | Để sau / ngoài phạm vi | — |
| 26 | Thuế suất/nhóm thuế theo mặt hàng (cho HĐĐT) | **Cần** trường dữ liệu; cách tính thuế của hộ kinh doanh cần xác minh theo NĐ 68/141/254 | 1.6 |

### 4(b) Gợi ý giá khởi điểm
- Mốc so sánh: KiotViet 270–330k, Sapo Pro 249k (+200k/cửa hàng), MISA eShop 99–299k; hộ dưới 1 tỷ đã có lựa chọn miễn phí.
- Đề xuất:
  - **199.000 đ/tháng cho cửa hàng đầu tiên** (trả năm khoảng 1,99 tr đ, tương đương ~166k/tháng), **+149.000 đ/tháng cho mỗi cửa hàng thêm**; HĐĐT tính theo giá vốn của nhà cung cấp hóa đơn hoặc kèm một hạn mức.
  - **Không thu phí khởi tạo** (Sapo thu 1–3 tr, nên đây là điểm khác biệt dễ truyền thông); dùng thử 30 ngày, nhập dữ liệu ban đầu miễn phí.
  - Lý do: rẻ hơn KiotViet/Sapo ở cấu hình 2–5 cửa hàng, đồng thời không giành khách ở phân khúc miễn phí (hộ <1 tỷ không phải khách mục tiêu). Giá trị bán hàng dựa trên **số tiền hàng hủy tiết kiệm được mỗi tháng**: nếu cửa hàng hủy 2–3 tr đ hàng/tháng [SL, cần kiểm chứng], giảm được 30% đã bù phí. Cần kiểm chứng mức sẵn lòng chi trả ở thực địa.

### 4(c) 5 câu hỏi khảo sát thực địa quan trọng nhất
1. **Tháng trước anh/chị hủy hoặc giảm giá hàng cận date khoảng bao nhiêu tiền, những nhóm hàng nào?** Hiện đang phát hiện hàng cận date bằng cách nào, ai làm, bao lâu một lần? (Dùng để định lượng giá trị sản phẩm và kiểm chứng giả thuyết cốt lõi.)
2. **Nhà phân phối nào cho đổi/trả hàng cận date, điều kiện ra sao** (còn bao nhiêu ngày, đổi hàng hay trừ tiền, cần chứng từ gì)? Đặt hàng với sales thế nào (Zalo, sales ghé, bao lâu một lần, công nợ gối đầu mấy kỳ)?
3. **Tỷ lệ tiền mặt so với chuyển khoản thực tế, và cuối ca đối chiếu chuyển khoản thế nào?** Đã từng gặp lệch két hoặc nhân viên gian lận kiểu gì? (Không có số liệu online; còn liên quan tâm lý né thuế.)
4. **Doanh thu năm đã vượt 1 tỷ chưa, đang xuất HĐĐT bằng gì, tốn bao nhiêu, vướng ở đâu?** Có bao nhiêu khách hỏi lấy hóa đơn công ty? (Xác định độ phủ thật của định vị "đúng luật".)
5. **Đang dùng phần mềm/công cụ gì, trả bao nhiêu, điều gì khiến muốn đổi, và trả tối đa bao nhiêu/tháng cho một phần mềm nhắc nhập hàng và xả hàng cận date?** Hàng cân, hàng không mã vạch, bán theo lốc/thùng chiếm bao nhiêu? (Kiểm chứng giá 4(b) và độ ưu tiên của các mục 2, 3 trong 4(a).)

---

## Phụ lục: những gì chưa xác minh được
- Giá chính thức của POS365, Nhanh.vn, iPOS; giá MISA eShop đang có nhiều con số mâu thuẫn.
- KiotViet có quản lý lô/HSD và gợi ý nhập hàng hay không (không tìm thấy tài liệu chính thức).
- Văn bản gốc NĐ 254/2026 và NĐ 68/2026 (sửa bởi 141/2026): các trường bắt buộc của HĐĐT từ máy tính tiền, nghĩa vụ thuế cụ thể của hộ kinh doanh.
- Số đơn/ngày, số nhân sự, tỷ lệ tiền mặt/QR, tần suất kiểm kê ở siêu thị mini độc lập: hoàn toàn chưa có số liệu công khai.
- Nhóm Facebook (chủ tạp hóa, siêu thị mini) không truy cập được nếu không đăng nhập; nên đọc thủ công trước buổi khảo sát.
