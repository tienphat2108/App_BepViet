import publicContact from './legalContact.json' with { type: 'json' };

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};

export const DEFAULT_LEGAL_OWNER = 'Bếp Việt';
export const DEFAULT_PRIVACY_CONTACT = 'hotro@bepviet.vn';

// Đổi tên chủ quản, địa chỉ và hộp thư đầu mối bằng biến môi trường khi build,
// hoặc sửa trực tiếp trước khi công bố chính thức.
const configuredOwner = (env.VITE_LEGAL_OWNER ?? publicContact.owner).trim();
const configuredContact = (env.VITE_PRIVACY_CONTACT ?? publicContact.contact).trim();

export const LEGAL_OWNER = configuredOwner || DEFAULT_LEGAL_OWNER;
export const PRIVACY_CONTACT = configuredContact || DEFAULT_PRIVACY_CONTACT;
export const LEGAL_ADDRESS = (env.VITE_LEGAL_ADDRESS as string | undefined)?.trim() || '';
export const PRIVACY_PHONE = (env.VITE_PRIVACY_PHONE as string | undefined)?.trim() || '';
export const HOSTING_REGION =
  (env.VITE_SUPABASE_REGION as string | undefined)?.trim() || 'Singapore (ap-southeast-1)';

/**
 * True khi đã cấu hình chủ quản và email đầu mối thật (khác giá trị mẫu mặc định).
 */
export const IS_LEGAL_OWNER_CONFIGURED = Boolean(
  configuredOwner &&
    configuredContact &&
    configuredOwner !== DEFAULT_LEGAL_OWNER &&
    configuredContact !== DEFAULT_PRIVACY_CONTACT,
);
