# 📜 QUY CHUẨN LUẬT CHƠI CATAN — PHIÊN BẢN BASIC (`editions/basic`)

> **Hướng dẫn dành cho bạn (Zet):**
> Đây là tài liệu gốc quy định toàn bộ luật của phiên bản **Catan Basic** trong dự án.
> Bạn có thể **sửa trực tiếp nội dung bất kỳ mục nào dưới đây** theo ý muốn (ví dụ đổi số lượng bài bị cướp, chi phí xây dựng, giới hạn quân cờ, điều kiện thắng...), sau đó chỉ cần nhắn: *"Cập nhật code theo file CATAN_RULES.md"* — hệ thống sẽ đọc lại file này và thực thi chính xác 100% luật bạn viết!

---

## 1. Quy Mô Bản Đồ & Số Lượng Mảnh Ghép (`Basic`)
- **Số người chơi:** 3 hoặc 4 người (4 màu: Đỏ, Xanh dương, Cam, Trắng).
- **Hình dáng đảo:** Lục giác đều cạnh **3 ô** (`3 - 4 - 5 - 4 - 3` = tổng cộng **19 ô đất**, **54 Đỉnh** giao điểm, **72 Cạnh** đường).
- **Phân bổ 19 tấm địa hình (trộn ngẫu nhiên mỗi trận):**
  - `4` Rừng Già (**Gỗ**)
  - `4` Đồng Thảo Nguyên (**Cừu**)
  - `4` Cánh Đồng Vàng (**Lúa**)
  - `3` Đồi Đất Đỏ (**Gạch**)
  - `3` Đỉnh Núi Xám (**Đá**)
  - `1` Sa Mạc & Ốc Đảo (**Không có số**, nơi **Quân Cướp** đứng đầu trận)
- **18 Đồng xu số xác suất:** `2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12` (hai số đỏ `6` và `8` không được đặt nằm sát cạnh nhau khi tạo map).
- **9 Cảng biển ven đảo:**
  - `4` Cảng Tổng Hợp (**3:1 ?** — đổi 3 lá cùng loại bất kỳ lấy 1 lá tùy chọn).
  - `5` Cảng Chuyên Biệt (**2:1** cho từng loại: Gỗ, Gạch, Cừu, Lúa, Đá — đổi 2 lá đúng loại của cảng lấy 1 lá tùy chọn).
- **Kho quân cờ tối đa của mỗi người chơi:**
  - Tối đa **15 Con Đường**, **5 Khu Định Cư (Nhà)**, **4 Thành Phố**. *(Khi nâng cấp 1 Nhà lên Thành Phố thì trả ngôi Nhà đó về lại kho cá nhân để có thể xây tiếp chỗ khác).*

---

## 2. Giai Đoạn Đặt Nhà Khởi Đầu (Setup Snake Draft)
- **Thứ tự đi hình chữ U (Snake):** Người 1 → Người 2 → Người 3 → Người 4 → **Người 4 → Người 3 → Người 2 → Người 1**.
- Ở mỗi lượt đặt đầu game, người chơi đặt miễn phí **1 Khu Định Cư** trước (phải thỏa *Luật Khoảng Cách*), rồi đặt ngay **1 Con Đường** nối sát vào chính Khu Định Cư vừa đặt.
- **Nhận tài nguyên khởi đầu:** Ngay khi đặt **Khu Định Cư thứ 2** (vòng lùi), người chơi nhận **1 lá tài nguyên** từ mỗi ô đất (trừ Sa mạc) tiếp giáp với ngôi nhà thứ 2 đó.

---

## 3. Đổ Xúc Xắc & Thu Hoạch Tài Nguyên
- Đầu mỗi lượt, người chơi **bắt buộc đổ 2 viên xúc xắc** (trừ trường hợp muốn đánh thẻ *Hiệp Sĩ* trước khi đổ xúc xắc).
- Mọi người chơi trên bàn đều nhìn thấy màn tung 2 viên xúc xắc 3D của người đang đổ.
- **Nếu tổng xúc xắc khác 7:**
  - Tất cả các ô đất mang số trùng với tổng xúc xắc (và **không có Quân Cướp đang đứng chặn**) sẽ nổi khối 3D phát sáng.
  - Mỗi **Khu Định Cư** nằm ở đỉnh tiếp giáp ô đó nhận **+1 lá** tài nguyên tương ứng.
  - Mỗi **Thành Phố** nằm ở đỉnh tiếp giáp ô đó nhận **+2 lá** tài nguyên tương ứng.

---

## 4. Luật Xây Dựng Đường, Nhà & Thành Phố
Chỉ được xây trong lượt của mình sau khi đã đổ xúc xắc, có thể xây nhiều công trình trong 1 lượt miễn còn đủ tài nguyên và quân cờ trong kho:

1. **Con Đường (`1 Gỗ + 1 Gạch` — 0 VP):**
   - Cạnh muốn đặt phải chưa có đường của ai.
   - Bắt buộc nối tiếp vào **Nhà/Thành phố của mình** HOẶC nối tiếp vào **Đường đã có của mình** (lưu ý: nếu tại đỉnh giao nhau có **Nhà/Thành phố của đối thủ đứng chặn** thì không được bắc đường đi xuyên qua đỉnh đó!).
2. **Khu Định Cư / Nhà (`1 Gỗ + 1 Gạch + 1 Cừu + 1 Lúa` — +1 VP):**
   - Đỉnh muốn đặt phải trống.
   - **Luật Khoảng Cách (Chỉ áp dụng với nhà đối thủ):** Tất cả các đỉnh kề sát 1 cạnh đường xung quanh đỉnh đó **không được có Nhà/Thành phố của đối thủ** *(riêng với Nhà/Thành phố của chính bạn thì **KHÔNG** áp dụng luật khoảng cách — bạn được phép xây nhà mới cách nhà cũ của mình chỉ 1 đoạn đường!)*.
   - **Luật Nối Đường:** Đỉnh muốn xây Nhà trong trận bắt buộc phải có ít nhất **1 Con Đường của chính bạn** dẫn tới đó.
3. **Thành Phố (`2 Lúa + 3 Đá` — +2 VP):**
   - Nâng cấp trực tiếp từ 1 **Khu Định Cư hiện có của bạn** trên bản đồ (thay thế Nhà bằng Thành Phố, tổng cộng mang lại 2 VP thay vì 1 VP, và mỗi lần thu hoạch nhận 2 lá thay vì 1 lá).

---

## 5. Luật Số 7 & Quân Cướp (Theo Luật Đặc Trưng Của Bạn)
Khi người chơi đổ xúc xắc ra **tổng = 7** (hoặc đánh thẻ *Hiệp Sĩ*):
1. **Phạt quá tải bài (chỉ khi đổ ra Số 7):** Bất kỳ người chơi nào đang cầm **từ 7 lá tài nguyên trở lên** (`>= 7 lá`) phải tự chọn bỏ đi **một nửa số bài trên tay (làm tròn xuống)**.
2. **Di chuyển Quân Cướp:** Người đổ số 7 (hoặc đánh *Hiệp Sĩ*) bắt buộc chọn **1 ô đất mới** (khác ô Quân Cướp đang đứng) để Quân Cướp nhảy tới phong tỏa.
3. **Cướp toàn bộ đối thủ quanh ô đó (Ngoại trừ bản thân):**
   - Mọi người chơi khác (không tính bản thân người đi cướp) có **Nhà hoặc Thành phố nằm ở 6 đỉnh quanh ô đất mới** và đang có ít nhất 1 lá bài trên tay đều sẽ bị cướp **1 lá bài**!
   - Nếu có nhiều đối thủ cùng có nhà quanh ô đó, hệ thống sẽ **lần lượt mở xòe bộ bài úp của từng đối thủ một** để người đi cướp tự tay bấm rút ngẫu nhiên 1 lá từ mỗi người!

---

## 6. Luật Cảng Biển & Giao Dịch
Chỉ thực hiện trong lượt của mình (sau khi đổ xúc xắc):
1. **Đổi với Ngân hàng mặc định (`4:1`):** Luôn được đổi 4 lá cùng loại lấy 1 lá bất kỳ mà không cần có Cảng.
2. **Đổi qua Cảng Tổng Hợp (`3:1 ?`):** Chỉ mở khóa khi bạn có Nhà/Thành phố tại **1 trong 2 đỉnh chân cầu tàu** của cảng `3:1`. Khi đó mọi loại tài nguyên đều được đổi mức **3 lấy 1**.
3. **Đổi qua Cảng Chuyên Biệt (`2:1 Gỗ / Gạch / Cừu / Lúa / Đá`):** Chỉ mở khóa khi bạn có Nhà/Thành phố tại **1 trong 2 đỉnh chân cầu tàu** của cảng đó. Khi đó riêng loại tài nguyên của cảng được đổi mức **2 lấy 1**.
4. **Giao dịch giữa Người chơi với nhau:** Tự do thương lượng số lượng (không được cho không `0 đổi 1` và không được đổi trùng cùng 1 loại tài nguyên kiểu `1 Gỗ đổi 2 Gỗ`).

---

## 7. Thẻ Phát Triển (25 Lá Bản Basic)
- **Chi phí mua:** `1 Cừu + 1 Lúa + 1 Đá` (rút ngẫu nhiên 1 thẻ trên đỉnh chồng bài).
- **Giới hạn sử dụng:**
  - Không được dùng thẻ vừa mới mua ngay trong cùng lượt đó (phải đợi sang lượt kế tiếp của mình).
  - Mỗi lượt chỉ được đánh tối đa **1 thẻ Phát triển** (riêng thẻ **+1 Điểm Chiến Thắng** được tính điểm ẩn ngay lập tức mà không cần đánh ra).
- **Danh mục 25 thẻ:**
  - `14` thẻ **Hiệp Sĩ (Knight):** Di chuyển Quân Cướp & cướp bài đối thủ quanh ô mới (được phép đánh ngay cả trước khi đổ xúc xắc).
  - `2` thẻ **Xây 2 Đường:** Đặt miễn phí 2 Con Đường hợp lệ.
  - `2` thẻ **Năm Sung Túc:** Lấy ngay 2 lá tài nguyên bất kỳ từ Ngân hàng.
  - `2` thẻ **Độc Quyền:** Hô tên 1 loại tài nguyên — thu toàn bộ lá loại đó trên tay tất cả đối thủ về tay mình.
  - `5` thẻ **Điểm Chiến Thắng (+1 VP).**

---

## 8. Danh Hiệu Đặc Biệt & Điều Kiện Chiến Thắng
- **Con Đường Dài Nhất (+2 VP):** Trao cho người đầu tiên sở hữu chuỗi đường liên tục không phân nhánh có độ dài **từ 5 đoạn trở lên** (nếu đối thủ xây nhà chèn vào đỉnh giữa đường của bạn thì mạch đường tính qua đỉnh đó bị cắt đứt). Chỉ đổi chủ khi có người khác đạt độ dài **lớn hơn hẳn**.
- **Quân Đội Mạnh Nhất (+2 VP):** Trao cho người đầu tiên đã lật **từ 3 thẻ Hiệp Sĩ trở lên**. Chỉ đổi chủ khi có người khác lật nhiều Hiệp Sĩ hơn hẳn.
- **Chiến Thắng Chung Cuộc:** Người chơi chạm mốc **từ 10 Điểm Chiến Thắng (VP) trở lên** ngay trong lượt của mình sẽ lập tức giành chiến thắng!
