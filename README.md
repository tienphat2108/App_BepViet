# Bếp Việt

**Chọn món từ nguyên liệu sẵn có, lên thực đơn và nấu cả mâm theo từng bước.** Bếp Việt là ứng dụng web dành cho bữa cơm gia đình, hỗ trợ tiếng Việt và tiếng Anh, giao diện sáng và tối, dùng được trên máy tính và điện thoại.

<p align="center">
  <img src="docs/bep-viet-desktop.jpg" width="76%" alt="Trang Khám phá của Bếp Việt trên máy tính ở chế độ sáng">
  <img src="docs/bep-viet-mobile.jpg" width="21.5%" alt="Tìm món và xem thực đơn trên điện thoại ở chế độ tối">
</p>

[Chạy thử](#chạy-thử) · [Cấu hình](#cấu-hình) · [Kiểm thử](#kiểm-thử) · [Cấu trúc dự án](#cấu-trúc-dự-án)

## Từ tủ lạnh đến mâm cơm

| Việc cần làm | Bếp Việt hỗ trợ |
| --- | --- |
| Tìm món | Tìm theo tên hoặc nguyên liệu, lọc theo bữa ăn, khám phá món quốc tế qua Hộ chiếu ẩm thực. |
| Lên thực đơn | Chọn món cho hôm nay, cả tuần hoặc cơm hộp nhiều ngày. Xem dự toán và lịch nấu gộp. |
| Đi chợ | So nguyên liệu với tủ lạnh, gom phần thiếu theo quầy hoặc theo món, chuyển thực phẩm đã mua vào tủ. |
| Vào bếp | Điều chỉnh khẩu phần, đánh dấu từng bước, đặt hẹn giờ và theo dõi nhiều món cùng lúc. |
| Ghi lại món ngon | Lưu món yêu thích, sắp xếp theo thư mục và viết công thức riêng. Công thức mới từ Sổ tay cá nhân mặc định ở chế độ riêng tư. |
| Theo dõi dinh dưỡng | Ghi bữa ăn, tra cứu thực phẩm và xem ước tính năng lượng theo mục tiêu cá nhân. |

Bộ lọc dị ứng phụ thuộc vào thông tin của từng công thức. Hãy kiểm tra nguyên liệu, nhãn sản phẩm và nguy cơ tiếp xúc chéo trước khi nấu. Các con số dinh dưỡng chỉ mang tính tham khảo.

## Chạy thử

Dùng **Node.js 22.12 trở lên** và npm. Mở terminal tại thư mục chứa `package.json` rồi chạy

```sh
npm ci
npm run dev
```

Mở [localhost:3002](http://localhost:3002) ở chế độ khách. Các chức năng cơ bản chạy được khi chưa có khóa API. Lệnh dev mặc định lắng nghe trên các giao diện mạng để thử bằng điện thoại cùng mạng. Để giới hạn trên máy cá nhân, chạy `npm run dev -- --host 127.0.0.1`.

**Thử một bữa ăn** bằng cách tìm “cà tím”, mở một công thức và đổi số người. Xem lượng nguyên liệu thay đổi rồi mở **Đi chợ** để kiểm tra những thứ còn thiếu. Trên máy tính, dùng `Ctrl + K` để tìm nhanh món hoặc chuyển trang.

### Dữ liệu và tài khoản

- **Khách** có thể thử các tính năng chính. Hồ sơ bếp dùng `sessionStorage` trong tab hiện tại và còn sau khi tải lại nếu trình duyệt cho phép. Kiểm tra lại bộ lọc dị ứng khi mở phiên mới hoặc đăng nhập.
- **Tài khoản cục bộ** phục vụ trải nghiệm trên thiết bị. Xóa dữ liệu trình duyệt có thể làm mất nội dung chưa sao lưu. Xem [hướng dẫn tài khoản demo](docs/demo-accounts.md) để tạo dữ liệu thử riêng.
- **Đồng bộ Supabase** cần cấu hình máy chủ, phiên đăng nhập và sự đồng ý còn hiệu lực. Phân tích ảnh là lựa chọn riêng, cần xác nhận trước khi gửi ảnh. Ảnh gửi để duyệt thành phẩm thuộc luồng cộng đồng riêng.

### Thử bản PWA

```sh
npm run build
npm run preview
```

Mở [localhost:4173](http://localhost:4173) để thử bản phát hành. Service worker chỉ hoạt động ở bản build. Sau khi tải thành công, giao diện và dữ liệu đã lưu có thể dùng ngoại tuyến. Danh mục mở rộng và ảnh được tải riêng. Đồng bộ, phân tích ảnh và tải nội dung mới cần mạng.

## Cấu hình

Khi cần tích hợp, sao chép [`.env.example`](.env.example) thành `.env.local`, điền các nhóm biến cần dùng rồi khởi động lại Vite.

| Nhóm | Biến và phạm vi |
| --- | --- |
| Tài khoản và danh mục | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` dùng ở trình duyệt. Xem [schema tài khoản](supabase/schema.sql) và [danh mục công thức](supabase/daily_recipes.sql). |
| Nhận diện món, nguyên liệu và hóa đơn | `GEMINI_API_KEY` và tùy chọn `GEMINI_VISION_MODEL` trên máy chủ. Trình duyệt mặc định gọi `/api/analyze-food`, có thể đổi bằng `VITE_FOOD_VISION_URL`. |
| Xác thực API ảnh | `SUPABASE_URL`, `SUPABASE_ANON_KEY` ở máy chủ, cùng dự án với trình duyệt. Bản Netlify production yêu cầu cả hai. Khi chạy cục bộ thiếu cặp này, hạn mức áp dụng theo IP. |
| Nhập công thức định kỳ | Đặt `THEMEALDB_API_KEY` và `DAILY_RECIPES_SECRET` trong Supabase Edge Function Secrets. Xem [lịch đồng bộ](supabase/schedule_daily_recipes.sql). |
| Thông tin hiển thị | `VITE_LEGAL_OWNER`, `VITE_PRIVACY_CONTACT`, `VITE_LEGAL_ADDRESS`, `VITE_PRIVACY_PHONE`, `VITE_SUPABASE_REGION` cần phản ánh đúng đơn vị vận hành và hạ tầng. |

**Mọi biến có tiền tố `VITE_` đều có thể được đọc ở trình duyệt.** Giữ khóa Gemini, khóa dịch vụ Supabase và bí mật tác vụ định kỳ ở máy chủ. Không đưa tệp môi trường cục bộ hoặc thư mục `.secrets/` lên GitHub.

API ảnh giới hạn 5 lượt/phút và 20 lượt/ngày theo người dùng hoặc IP. Bộ đếm nằm trong bộ nhớ từng tiến trình, có thể đặt lại khi khởi động lại và không dùng chung giữa các máy chủ.

## Kiểm thử

| Lệnh | Phạm vi |
| --- | --- |
| `npm run lint` | Kiểm tra kiểu TypeScript bằng `tsc --noEmit`. |
| `npm run test:unit` | Kiểm thử logic ứng dụng, API ảnh, nhập công thức và SQL bằng PostgreSQL cục bộ qua PGlite. |
| `npm run test:recipes` | Chạy riêng nhóm danh mục, backend công thức và SQL. |
| `npm run check:text` | Kiểm tra quy ước ký tự trong mã và tài liệu. |
| `npm run check:legal` | Kiểm tra một số quy tắc về thông báo, sự đồng ý, khóa lưu trữ và HTTP headers. |
| `npm run build` rồi `npm run check:secrets` | Tạo bản phát hành và quét các mẫu bí mật đã biết trong `public/` và `dist/`. |

Playwright kiểm tra máy tính trên Chromium và giả lập Pixel 7 (Chromium), iPhone 13 (WebKit). Để chạy cả ba cấu hình, dùng

```sh
npx playwright install chromium webkit
npm run test:e2e:fresh
```

**Trước khi phát hành**, đặt thông tin chủ quản thật trong môi trường chạy lệnh và chạy `npm run check:legal:strict`. Script đọc trực tiếp biến môi trường của tiến trình. Xem thêm [danh sách rà soát trước phát hành](docs/vn-law-checklist.md).

## Cấu trúc dự án

| Thư mục | Vai trò |
| --- | --- |
| [src/components](src/components) và [src/hooks](src/hooks) | Giao diện React 19, TypeScript, Tailwind CSS 4 và trạng thái các màn hình. |
| [src/services](src/services), [src/utils](src/utils) và [src/data](src/data) | Lưu trữ, đồng bộ, tính khẩu phần, lập lịch, dữ liệu món ăn và dinh dưỡng. |
| [netlify/functions](netlify/functions) | API phân tích ảnh. Vite và Netlify dùng chung trình xử lý. |
| [supabase](supabase) | Schema, chính sách truy cập, Edge Functions và kiểm thử SQL. Hàm nhắc lịch hiện chỉ thống kê thông báo đến hạn. |
| [scripts](scripts) và [e2e](e2e) | Kiểm thử Node.js, công cụ dữ liệu và các luồng Playwright. |

Vite 8 tạo bản phát hành trong `dist/`. Trên Netlify, [quy tắc định tuyến](public/_redirects) chuyển yêu cầu API đến Function. [CI](.github/workflows/ci.yml) kiểm tra mã và bản build. [Tác vụ cập nhật công thức](.github/workflows/daily-recipe-sync.yml) chạy mỗi 6 giờ khi được bật và có thể tự ghi thay đổi vào kho mã. Hãy rà quyền ghi trước khi bật tác vụ trên một bản fork.

## Nguồn dữ liệu và tài nguyên

- Công thức quốc tế tham khảo [TheMealDB](https://www.themealdb.com/). Dữ liệu thực phẩm từ [Open Food Facts](https://world.openfoodfacts.org/) theo ODbL.
- Phông Fraunces sử dụng [SIL Open Font License](public/fonts/OFL.txt).
- Ảnh [phi lê cá bơn hấp gừng hành](https://commons.wikimedia.org/wiki/File:Steamed_Halibut_Filet_with_Green_Onion_and_Fresh_Ginger_1.jpg) của Célestine M.C. Leroy, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), đã đổi kích thước và chuyển sang WebP.
- Dự án có dùng ảnh và video minh họa từ Unsplash và Mixkit. Kiểm tra điều khoản của từng nguồn trước khi phân phối lại.
