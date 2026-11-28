const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};

// Đổi tên chủ quản và hộp thư đầu mối bằng biến môi trường khi build,
// hoặc sửa trực tiếp các giá trị dự phòng dưới đây trước khi công bố chính thức.
export const LEGAL_OWNER = (env.VITE_LEGAL_OWNER as string | undefined)?.trim() || 'Bếp Việt';
export const PRIVACY_CONTACT = (env.VITE_PRIVACY_CONTACT as string | undefined)?.trim() || 'hotro@bepviet.vn';
export const HOSTING_REGION =
  (env.VITE_SUPABASE_REGION as string | undefined)?.trim() || 'Singapore (ap-southeast-1)';
