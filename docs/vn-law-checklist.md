# Checklist & Bộ Mẫu Chuẩn Bị Pháp Lý Trước Khi Công Khai (Việt Nam)

Tài liệu này tổng hợp cấu hình bắt buộc, biện pháp kỹ thuật đã triển khai trong mã nguồn và khung hồ sơ vận hành cần hoàn tất trước khi đưa **Bếp Việt** từ bản thử nghiệm sang vận hành công khai. Tài liệu mang tính hỗ trợ kỹ thuật (tham chiếu danh mục văn bản cập nhật 21/11/2026), **không thay thế tư vấn pháp lý chính thức**; đơn vị vận hành cần đối chiếu hiệu lực văn bản mới nhất tại `vbpl.vn` / `thuvienphapluat.vn` và tham vấn luật sư trước khi nộp hồ sơ chính thức.

---

## 1. Cấu hình bắt buộc trong môi trường deploy (Production Gate)

Đặt các biến sau trong Netlify `Site settings -> Environment variables` (hoặc CI/CD) rồi kiểm tra bằng lệnh `npm run check:legal:strict`:

| Biến môi trường | Bắt buộc | Nội dung cần điền | Căn cứ pháp lý |
| --- | --- | --- | --- |
| `VITE_LEGAL_OWNER` | Bắt buộc | Tên đầy đủ của doanh nghiệp / hộ kinh doanh / cá nhân chủ quản | Điều 9 Luật 91/2025/QH15; Điều 6 NĐ 356/2025/NĐ-CP |
| `VITE_PRIVACY_CONTACT` | Bắt buộc | Email tiếp nhận yêu cầu quyền chủ thể dữ liệu có người trực thực tế (phản hồi tiếp nhận trong 2 ngày làm việc) | Điều 5 NĐ 356/2025/NĐ-CP |
| `VITE_LEGAL_ADDRESS` | Khuyến nghị | Địa chỉ trụ sở hoặc địa chỉ liên hệ hợp pháp | Điều 9 Luật 91/2025/QH15 |
| `VITE_PRIVACY_PHONE` | Tùy chọn | Số điện thoại đầu mối hỗ trợ quyền dữ liệu | Điều 5 NĐ 356/2025/NĐ-CP |
| `VITE_SUPABASE_REGION` | Bắt buộc nếu bật Cloud | Khu vực máy chủ Supabase thực tế (ví dụ: `Singapore (ap-southeast-1)`) | Điều 20 Luật 91/2025/QH15 |

Lưu ý kiểm soát tự động:
- Lệnh `npm run check:legal:strict` sẽ **báo lỗi dừng deploy** nếu `VITE_LEGAL_OWNER` hoặc `VITE_PRIVACY_CONTACT` vẫn là giá trị mẫu mặc định (`Bếp Việt` / `hotro@bepviet.vn`).
- Giao diện `PrivacyPolicyModal` tự động hiển thị cảnh báo vận hành khi `IS_LEGAL_OWNER_CONFIGURED === false`.

---

## 2. Các kiểm soát kỹ thuật đã tích hợp sẵn trong mã nguồn

- **Đồng ý tách mục đích & không tích sẵn (Điều 9 Luật 91/2025/QH15; Khoản 3, 4, 5 Điều 6 NĐ 356/2025/NĐ-CP):**
  - Mọi ô đồng ý (`LoginView`, `FoodPhotoScanner`, `VerificationModal`) đều mặc định `useState(false)`.
  - Mục **Hồ sơ sức khỏe (dữ liệu cá nhân nhạy cảm)** có ô đồng ý tách riêng khỏi tài khoản cơ bản; người dùng có thể bỏ trống mà vẫn tạo tài khoản và sử dụng công thức bình thường.
  - Đăng nhập qua mạng xã hội cục bộ yêu cầu xác minh từ đủ 16 tuổi và tích ô đồng ý rõ ràng khi tạo tài khoản mới (không còn đồng ý ngầm).
- **Bảo vệ trẻ em dưới 16 tuổi & tối thiểu hóa dữ liệu (Điều 24 Luật 91/2025/QH15):**
  - Xác minh ngày sinh từ đủ 16 tuổi hoàn toàn trên thiết bị (`validateMinimumAge`) và không lưu ngày sinh vào hồ sơ đăng ký mặc định; chỉ lưu cờ xác nhận `ageConfirmed16Plus: true`.
  - Người dưới 16 tuổi vẫn sử dụng đầy đủ công thức ở chế độ Khách không thu thập dữ liệu cá nhân.
- **Bằng chứng đồng ý, rút đồng ý điện tử & quyền chủ thể dữ liệu (Điều 4, 10 Luật 91/2025/QH15; Điều 5, 6 NĐ 356/2025/NĐ-CP):**
  - Lưu bằng chứng đồng ý gồm phiên bản chính sách (`PRIVACY_VERSION`), dấu thời gian ISO, xác nhận 16+ và trạng thái từng mục đích xử lý (`accountAndUsage`, `sensitiveHealthData`, `aiPhotoAnalysis`).
  - Trong `Chính sách riêng tư & Quyền dữ liệu`, người dùng có thể: (a) tải biên nhận bằng chứng đồng ý JSON, (b) bật/tắt từng mục đích, (c) rút toàn bộ đồng ý bằng phương thức điện tử kèm biên nhận JSON mà không mất chế độ ngoại tuyến, (d) tạo email/mẫu yêu cầu theo đúng thời hạn luật định (xác nhận 2 ngày làm việc; truy cập/sửa 10-15 ngày; rút/hạn chế/phản đối 15-20 ngày; xóa 20-30 ngày).
- **Minh bạch AI (Điều 11 Luật Trí tuệ nhân tạo 134/2025/QH15; Điều 18 NĐ 142/2026/NĐ-CP):**
  - `FoodPhotoScanner` gắn nhãn rõ "Ước tính bởi AI · Google Gemini", yêu cầu đồng ý riêng trước mỗi lượt gửi ảnh, cắt bỏ siêu dữ liệu EXIF trước khi gửi, không lưu ảnh sau phân tích và buộc người dùng xem/chỉnh sửa trước khi ghi nhật ký.
  - `BepVietChatbot` gắn nhãn rõ "Trả lời tự động - gợi ý mang tính tham khảo" ngay tiêu đề và tin nhắn mở đầu.
- **Bảo mật tầng HTTP (`public/_headers`):**
  - Đã bật chế độ thực thi (enforce) cho `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy: camera=(self), microphone=(self), geolocation=()`.

---

## 3. Khung chuẩn bị hồ sơ giấy tờ trước khi vận hành chính thức

> Tham vấn luật sư trước khi nộp chính thức tới cơ quan chuyên trách bảo vệ dữ liệu cá nhân (Cục An ninh mạng và phòng, chống tội phạm sử dụng công nghệ cao - A05, Bộ Công an).

### 3.1. Hồ sơ Đánh giá tác động chuyển dữ liệu cá nhân xuyên biên giới (Điều 20 Luật 91/2025/QH15; Điều 18 NĐ 356/2025/NĐ-CP)

- **Khi nào bắt buộc:** Ngay khi bật đồng bộ tài khoản lên máy chủ Supabase đặt ngoài lãnh thổ Việt Nam HOẶC bật tính năng gửi ảnh món ăn qua Google Gemini API (`GEMINI_API_KEY`).
- **Thời hạn nộp:** Trong vòng **60 ngày** kể từ ngày đầu tiên thực hiện chuyển dữ liệu cá nhân xuyên biên giới.
- **Biểu mẫu tham khảo:** Văn bản thông báo theo **Mẫu 09** + Hồ sơ đánh giá tác động theo **Mẫu 01a/01b** (Phụ lục Nghị định 356/2025/NĐ-CP).
- **Bảng kê luồng dữ liệu kỹ thuật của Bếp Việt (điền sẵn để luật sư rà soát):**

| Luồng dữ liệu | Bên nhận nước ngoài | Dữ liệu truyền đi | Loại dữ liệu | Biện pháp giảm thiểu đã cài đặt |
| --- | --- | --- | --- | --- |
| Đồng bộ tài khoản (tùy chọn) | Supabase (`VITE_SUPABASE_REGION`, vd. Singapore) | Email, tên hiển thị, thực đơn, đi chợ, công thức; hồ sơ sức khỏe CHỈ khi người dùng tích riêng | Cơ bản + Nhạy cảm (tùy chọn) | HTTPS/TLS, Row Level Security (RLS), tách consent nhạy cảm, xóa ngay trong app |
| Ước tính dinh dưỡng từ ảnh (tùy chọn) | Google Gemini API (thông qua Netlify Function) | Chỉ ảnh món ăn đã thu nhỏ và xóa EXIF (không kèm email, tên, hồ sơ sức khỏe) | Dữ liệu người dùng tải lên | Consent riêng không tích sẵn, không lưu ảnh sau phân tích, giới hạn tần suất |
| Tra cứu thực phẩm đóng gói | Open Food Facts | Chỉ từ khóa món ăn hoặc chuỗi mã vạch | Không kèm dữ liệu định danh | Không gửi email, ID người dùng hay hồ sơ sức khỏe |

### 3.2. Hồ sơ Đánh giá tác động xử lý dữ liệu cá nhân (DPIA) & Nhân sự bảo vệ dữ liệu (Điều 21, 33, 38 Luật 91/2025/QH15; Điều 13, 41 NĐ 356/2025/NĐ-CP)

- **Lưu ý quan trọng về phạm vi miễn trừ (Khoản 2, 3 Điều 38 Luật 91/2025/QH15):**
  - Doanh nghiệp nhỏ/khởi nghiệp được gia hạn 5 năm và hộ kinh doanh/doanh nghiệp siêu nhỏ được miễn một số nghĩa vụ lập hồ sơ/chỉ định DPO, **NHƯNG KHÔNG áp dụng nếu trực tiếp xử lý dữ liệu cá nhân nhạy cảm** (như hồ sơ sức khỏe theo Điều 4 NĐ 356/2025/NĐ-CP) ở quy mô/ngành nghề thuộc diện quản lý.
- **Cần điền trước khi công khai:**
  1. Tên & thông tin liên hệ nhân sự/bộ phận phụ trách bảo vệ dữ liệu cá nhân: `[Điền tên / chức vụ / email / điện thoại]`.
  2. Mô tả mục đích, phân loại dữ liệu cơ bản vs nhạy cảm (đối chiếu mục 2 trong `src/data/privacy.ts`).
  3. Đánh giá rủi ro và biện pháp bảo vệ (TLS, băm mật khẩu, RLS, xóa tài khoản tức thì, không dùng cookie quảng cáo/tracking).
  4. Kế hoạch rà soát định kỳ mỗi 6 tháng hoặc ngay khi thay đổi tính năng thu thập dữ liệu.

### 3.3. Quy trình ứng phó sự cố rò rỉ dữ liệu cá nhân trong 72 giờ (Điều 23 Luật 91/2025/QH15; Điều 28 NĐ 356/2025/NĐ-CP)

Khi phát hiện truy cập trái phép, lộ lọt thông tin tài khoản hoặc rò rỉ cơ sở dữ liệu:

1. **Giờ 0 - 4 (Khoanh vùng & thu hồi):**
   - Xoay vòng (rotate) ngay toàn bộ khóa `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY` và thu hồi phiên đăng nhập bị ảnh hưởng.
   - Chụp log truy cập Netlify Functions / Supabase Audit Logs để bảo toàn chứng cứ.
2. **Giờ 4 - 24 (Đánh giá phạm vi):**
   - Xác định số lượng chủ thể dữ liệu bị ảnh hưởng, có liên quan dữ liệu nhạy cảm (hồ sơ sức khỏe) hay không và nguyên nhân gốc.
3. **Trước giờ 72 (Thông báo cơ quan chuyên trách):**
   - Lập và gửi Thông báo vi phạm quy định về bảo vệ dữ liệu cá nhân theo **Mẫu 08** (NĐ 356/2025/NĐ-CP) tới cơ quan chuyên trách bảo vệ dữ liệu cá nhân (A05 - Bộ Công an). Nếu quá 72 giờ phải nêu rõ lý do chậm trễ.
4. **Thông báo người dùng bị ảnh hưởng:**
   - Gửi cảnh báo qua email tới người dùng bị ảnh hưởng kèm hướng dẫn đổi mật khẩu và các biện pháp tự bảo vệ.

---

## 4. Kiểm tra bổ sung ngoài phạm vi dữ liệu cá nhân

- **Bản quyền hình ảnh & video:** Rà soát điều khoản giấy phép/ghi công của nguồn ảnh công khai (Unsplash, Wikimedia Commons) và video minh họa (Mixkit) trước khi khai thác thương mại.
- **TheMealDB API:** Đảm bảo sử dụng gói API/giấy phép thương mại phù hợp nếu giữ đồng bộ công thức thế giới ở môi trường production.
- **Gói xác minh đầu bếp/nhà hàng (`VerificationModal`):** Hiện đang ở chế độ trải nghiệm không thu phí, không thu CCCD hay thẻ thanh toán. Nếu sau này kích hoạt thu phí thật, cần bổ sung quy trình hóa đơn điện tử, điều khoản hoàn tiền/hủy gói theo Luật Bảo vệ quyền lợi người tiêu dùng 19/2023/QH15 và nghĩa vụ thông báo/đăng ký TMĐT theo Luật Thương mại điện tử 122/2025/QH15 (hiệu lực 01/07/2026).
