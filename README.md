# Bếp Việt - Cẩm Nang Nấu Ăn & Dinh Dưỡng

Ứng dụng web hướng dẫn nấu ăn gia đình Việt: khám phá công thức ba miền, gợi ý thực đơn,
tính nhu cầu calo theo thể trạng, gom danh sách đi chợ, nhận diện ảnh món bằng AI và
kết nối cộng đồng ẩm thực. Giao diện tiếng Việt/tiếng Anh, sáng/tối, chạy được như PWA
trên điện thoại và vẫn mở được sau lần truy cập đầu khi mất mạng.

## Tính năng chính

- **Công thức**: danh mục món mặn, canh, xào, món nước; tìm kiếm, lọc theo bữa và độ khó;
  khẩu phần tự co giãn nguyên liệu; sổ tay công thức cá nhân và công thức cộng đồng.
- **Nấu ăn**: chế độ rảnh tay từng bước, hẹn giờ, quay "rương" chọn món ngẫu nhiên.
- **Dinh dưỡng**: BMI, BMR, TDEE, mục tiêu calo theo cân nặng và mức vận động; nhật ký ăn;
  tra cứu thực phẩm từ Open Food Facts kèm dữ liệu đóng gói dùng ngoại tuyến.
- **Chụp ảnh món**: gửi ảnh để máy chủ ước tính món và calo (Gemini), ảnh vào hàng chờ admin duyệt.
- **Đi chợ**: gộp nguyên liệu trùng tên giữa nhiều công thức, giữ đơn vị và nguồn món;
  dữ liệu tách riêng theo từng tài khoản, khách chưa đăng nhập luôn bắt đầu trống.
- **Cộng đồng và XP**: chia sẻ món, thích, bình luận, báo cáo; XP chỉ cộng một lần khi
  admin duyệt ảnh, không cộng khi gửi ảnh.
- **Tài khoản**: đăng ký/đăng nhập cục bộ (mật khẩu băm), phân quyền user/admin/super_admin;
  đồng bộ tùy chọn qua Supabase khi cấu hình.
- **PWA**: cài lên màn hình chính, chạy ngoại tuyến sau lần tải đầu, có thông báo khi có
  bản cập nhật mới và tôn trọng thiết lập giảm chuyển động.

## Công nghệ

React 19, TypeScript, Vite 8, Tailwind CSS 4, vite-plugin-pwa (Workbox),
Supabase (Postgres/Auth, tùy chọn), Netlify Functions, Gemini API.

## Yêu cầu

- Node.js 22.12 trở lên (đã kiểm thử với Node 24).
- npm đi kèm Node.

## Cài đặt

```bash
npm install --legacy-peer-deps
```

Cờ `--legacy-peer-deps` là cần thiết vì dự án đang có xung đột peer có sẵn giữa
`esbuild@0.25` và Vite 8; gỡ cờ này sau khi hai gói thống nhất phiên bản.

## Chạy môi trường phát triển

```bash
npm run dev
```

Mở `http://localhost:3002`. Máy chủ bind `0.0.0.0` nên điện thoại cùng mạng LAN có thể
truy cập qua địa chỉ IP của máy tính. Ở chế độ dev, service worker bị tắt có chủ đích;
muốn thử PWA hãy chạy bản build (xem bên dưới).

## Biến môi trường

Sao chép mẫu rồi điền giá trị cho máy của bạn:

```bash
cp .env.example .env
```

| Biến | Phạm vi | Ghi chú |
| --- | --- | --- |
| `GEMINI_API_KEY` | Máy chủ | Khóa cho endpoint phân tích ảnh. Không dùng tiền tố `VITE_`. |
| `GEMINI_VISION_MODEL` | Máy chủ | Tùy chọn, mặc định `gemini-2.5-flash`. |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Máy chủ | Xác thực Bearer cho `/api/analyze-food`. Để trống thì chỉ giới hạn theo IP. |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Trình duyệt | Bật đồng bộ tài khoản. Chỉ dùng anon key. |
| `VITE_LEGAL_OWNER`, `VITE_PRIVACY_CONTACT`, `VITE_SUPABASE_REGION` | Trình duyệt | Hiển thị trong Chính sách riêng tư. Điền chủ quản thật trước khi công khai. |
| `THEMEALDB_API_KEY`, `DAILY_RECIPES_SECRET` | Supabase secrets | Chỉ đặt trong Supabase Edge Functions, không đưa vào `.env` của frontend. |

Tuyệt đối không đặt khóa bí mật vào biến có tiền tố `VITE_`: mọi giá trị đó đều nằm
trong bundle gửi xuống trình duyệt. Không commit `.env` hay thư mục `.secrets/`.

## Tài khoản demo

Mật khẩu demo không nằm trong mã nguồn hay bundle. Khi cần đăng nhập tài khoản mẫu ở
máy local, làm theo `docs/demo-accounts.md`:

```bash
mkdir -p .secrets
cp docs/demo-accounts.example.json .secrets/demo-accounts.json
```

Sau đó tự đặt email/mật khẩu demo cho máy của bạn. File nằm trong `.gitignore`; máy chủ
dev trả qua endpoint nội bộ `GET /__dev/demo-accounts`, endpoint này không tồn tại trên
bản build production.

## Kiểm thử và kiểm tra

```bash
npm run lint           # TypeScript, không phát sinh tệp
npm run test:recipes   # danh mục công thức, backend thực đơn ngày
npm run test:health    # công thức dinh dưỡng
npm run test:submissions # duyệt ảnh và XP
npm run test:shopping  # gộp nguyên liệu đi chợ
npm run test:vision    # giới hạn tần suất endpoint phân tích ảnh
npm run check:text         # không có gạch ngang dài U+2014/U+2013
npm run check:secrets      # không có mật khẩu demo hay khóa bí mật trong tệp
npm run check:legal        # kiểm tra tuân thủ pháp lý VN trong mã nguồn
npm run check:legal:strict # cổng kiểm tra bắt buộc chủ quản thật trước deploy production
npm run build          # build production kèm service worker
npm run preview        # chạy thử bản build tại http://localhost:4173
```

`npm run foods:sync` tải thêm dữ liệu thực phẩm từ Open Food Facts và cộng dồn vào
snapshot đóng gói; chỉ chạy khi cần làm mới dữ liệu.

## PWA và chế độ ngoại tuyến

Service worker chỉ sinh ra ở bản build production. Quy trình thử:

```bash
npm run build
npm run preview
```

Mở trang một lần để cài service worker, sau đó tắt máy chủ và tải lại: app shell, công
thức, phông chữ và âm thanh vẫn mở được. Ảnh công thức đã lưu vào bộ nhớ ngoại tuyến
vẫn hiện khi mất mạng; ảnh chưa lưu cần kết nối mạng. Bản mới triển khai sẽ hiện thông báo
"Bếp Việt có bản cập nhật mới" với lựa chọn Cập nhật hoặc Để sau.

## Triển khai Netlify

- Build command: `npm run build`; Publish directory: `dist`.
- Function: `netlify/functions/analyze-food.mjs`, định tuyến qua `public/_redirects`.
- Đặt các biến máy chủ (`GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`) trong
  Site settings > Environment variables; không đặt chúng vào biến `VITE_`.
- `public/_headers` đã bật đầy đủ header bảo mật (HSTS, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Permissions-Policy`) và `Content-Security-Policy` ở chế độ thực thi (enforce).
- Trước khi triển khai công khai, đặt đầy đủ biến môi trường chủ quản (`VITE_LEGAL_OWNER`, `VITE_PRIVACY_CONTACT`, `VITE_LEGAL_ADDRESS`, `VITE_SUPABASE_REGION`) và chạy `npm run check:legal:strict` để xác nhận.
- Giới hạn tần suất phân tích ảnh hiện lưu trong bộ nhớ từng function instance
  (20 ảnh/ngày, 5 ảnh/phút); bộ đếm reset khi cold start. Khi cần chính xác trên diện rộng,
  chuyển sang bộ đếm trong Postgres hoặc Redis.

## Cấu trúc thư mục

- `src/components`: giao diện theo tab và modal.
- `src/services`: tài khoản, đồng bộ Supabase, đi chợ, dinh dưỡng, phân tích ảnh.
- `src/data`: công thức, thực phẩm, nội dung chính sách.
- `src/utils`: tính khẩu phần, dinh dưỡng, gộp nguyên liệu, XP.
- `netlify/functions`: endpoint máy chủ cho phân tích ảnh.
- `supabase`: schema đồng bộ và Edge Function thực đơn ngày.
- `scripts`: kiểm thử thuần Node và các script kiểm tra.
- `docs`: hướng dẫn tài khoản demo.

## Giới hạn đã biết

- Supabase chưa được kích hoạt trong môi trường hiện tại: đăng nhập, đồng bộ và lịch
  thực đơn chạy cục bộ; dữ liệu mất khi xoá dữ liệu trình duyệt.
- Mật khẩu cục bộ chỉ phù hợp demo, không thay thế xác thực máy chủ thật.
- Chính sách riêng tư vẫn cần chủ quản thật, hồ sơ chuyển dữ liệu xuyên biên giới và
  ý kiến luật sư trước khi vận hành công khai.
- Ảnh minh họa công thức tải từ dịch vụ ngoài; khi mất mạng chỉ nội dung chữ và dữ liệu
  đóng gói là đầy đủ.

## Tài nguyên và giấy phép

- Phông Fraunces theo SIL Open Font License, xem `public/fonts/OFL.txt`.
- Dữ liệu dinh dưỡng từ Open Food Facts theo ODbL.
- Công thức tham khảo TheMealDB theo điều khoản của họ; cần khóa phù hợp cho production.
- Ảnh và video minh họa từ Unsplash và Mixkit dùng cho mục đích trình diễn.
