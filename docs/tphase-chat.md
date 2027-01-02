# Trợ lý nấu ăn TPhase

## Bật trên máy chủ

1. Trong **Supabase của Bếp Việt**, áp dụng [tphase_chat.sql](../supabase/tphase_chat.sql). Hàm chỉ cho tài khoản đã xác thực dùng 3 lượt mỗi phút và 20 lượt mỗi ngày UTC. Mỗi lượt được tính trước khi gọi Render, kể cả khi Render không phản hồi. Bảng chỉ giữ bộ đếm gần nhất cho từng UID.
2. Trong **Render của AI_TPhase**, cấu hình `TPHASE_BEPVIET_TOKEN` mới, khác token chủ máy. Dùng chuỗi ngẫu nhiên 32–128 ký tự thuộc A–Z, a–z, 0–9, gạch dưới hoặc gạch ngang. Triển khai bản có `POST /bepviet/chat`. Giữ nguyên `/chat` và cơ sở dữ liệu cá nhân.
3. Trong **Netlify Functions**, đặt cùng `TPHASE_BEPVIET_TOKEN`, đặt `TPHASE_CHAT_URL` thành URL HTTPS đầy đủ kết thúc bằng `/bepviet/chat`. Đặt `SUPABASE_URL` và `SUPABASE_ANON_KEY` cho cùng dự án với `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY` của frontend. Chỉ cấp token cho Functions. Bỏ cấu hình cũ `VITE_TPHASE_CHAT_URL`.
4. Triển khai Bếp Việt gồm bản build Vite, `public/_redirects` và `netlify/functions`. Không cần mở CORS hoặc thêm Render vào CSP. Kiểm tra bằng hai tài khoản thử trên staging, mỗi tài khoản tự tích đồng ý và hỏi “Làm sao chọn cá tươi?”. Kiểm tra phản hồi 200 từ `/api/tphase-chat` và nhãn “Gợi ý bởi AI”. Không ghi header, câu hỏi hoặc câu trả lời vào log.

Giao diện chỉ gửi câu hỏi khi phiên Supabase khớp tài khoản đang mở và tài khoản đã đồng ý. Netlify gửi JWT tới RPC Supabase để kiểm tra quyền và hạn mức, sau đó gửi riêng câu hỏi tới Render bằng token dành cho Bếp Việt. Render chỉ dùng kho nấu ăn tích hợp. Khi thiếu cấu hình, hết lượt hoặc quá thời gian chờ, chatbot trả lời cục bộ. Để dừng chuyển tiếp, gỡ token Bếp Việt khỏi Functions và triển khai lại.

Quyền đồng ý cũ theo thiết bị không cấp quyền cho tài khoản. Kiến thức tự dạy cũ thiếu chủ sở hữu được giữ nguyên trên máy, không tự nhập vào tài khoản hay bản sao lưu mới. Hãy sao lưu dữ liệu riêng trước khi đăng xuất vì đồng bộ cloud không lưu lịch sử và kiến thức tự dạy.

## Kiểm thử cục bộ

Chạy từ thư mục Bếp Việt với Node, Chromium của Playwright và Python của AI_TPhase trong PATH.

```sh
npm run lint
npm run test:unit
node --import tsx scripts/tphase-chat-e2e.ts "<đường dẫn thư mục AI_TPhase>"
```

Kiểm thử trình duyệt dùng phiên Supabase giả, Vite, handler Netlify và WSGI Python thật. Kiểm thử đơn vị thực thi SQL trong PGlite. Cả hai dùng dữ liệu thử.
