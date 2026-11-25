# Tài khoản demo cho môi trường phát triển

Mật khẩu demo không còn nằm trong mã nguồn hay bundle. Muốn đăng nhập tài khoản demo
khi chạy `npm run dev`, sao chép file mẫu rồi sửa giá trị:

```bash
mkdir -p .secrets
cp docs/demo-accounts.example.json .secrets/demo-accounts.json
```

Sau đó đặt email/mật khẩu thật cho máy của bạn trong `.secrets/demo-accounts.json`.
File này đã nằm trong `.gitignore`; máy chủ dev đọc nó và trả qua endpoint nội bộ
`GET /__dev/demo-accounts`. Endpoint không tồn tại trên bản build production, và
`npm run build` không chứa mật khẩu demo (kiểm tra bằng `npm run check:secrets`).

Lưu ý:

- Không đặt mật khẩu thật của người dùng vào file này; chỉ dùng cho tài khoản demo cục bộ.
- Không deploy tài khoản demo lên môi trường công khai.
- Tài khoản mới đăng ký trong ứng dụng lưu mật khẩu đã băm trong localStorage của trình duyệt.
