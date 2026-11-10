export const PRIVACY_VERSION = '2026-11-10';
export const PRIVACY_UPDATED = '10/11/2026';

const env = import.meta.env;

// Đổi tên chủ quản và hộp thư đầu mối bằng biến môi trường khi build,
// hoặc sửa trực tiếp các giá trị dự phòng dưới đây trước khi công bố chính thức.
export const LEGAL_OWNER = (env.VITE_LEGAL_OWNER as string | undefined)?.trim() || 'Bếp Việt';
export const PRIVACY_CONTACT = (env.VITE_PRIVACY_CONTACT as string | undefined)?.trim() || 'hotro@bepviet.vn';
export const HOSTING_REGION =
  (env.VITE_SUPABASE_REGION as string | undefined)?.trim() || 'Singapore (ap-southeast-1)';

export const CONSENT_STORAGE_KEY = 'bepviet_consent_v1';

export interface ConsentRecord {
  version: string;
  at: string;
}

export function readConsent(): ConsentRecord | null {
  try {
    const raw = localStorage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ConsentRecord>;
    if (typeof parsed.version !== 'string' || typeof parsed.at !== 'string') return null;
    return { version: parsed.version, at: parsed.at };
  } catch {
    return null;
  }
}

export function hasCurrentConsent(): boolean {
  return readConsent()?.version === PRIVACY_VERSION;
}

export function saveConsent(): ConsentRecord {
  const record: ConsentRecord = { version: PRIVACY_VERSION, at: new Date().toISOString() };
  try {
    localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Bản ghi đồng ý phía máy chủ (user_metadata) vẫn là bằng chứng chính.
  }
  return record;
}

export interface PolicySection {
  id: string;
  titleVi: string;
  titleEn: string;
  bodyVi: string[];
  bodyEn: string[];
}

const LOCAL_KEYS =
  'bepviet_user_v1, bepviet_system_users_v1 (chỉ bản demo cục bộ), bepviet_custom_recipes_v1, ' +
  'bepviet_world_recipes_v1, bepviet_dish_sync_v1, bepviet_downloaded_recipes, bepviet_meal_plan_v1, ' +
  'bepviet_shopping_list_v1, bepviet_reminders_v1, bepviet_food_log_v1, bepviet_food_catalog_v1, ' +
  'bepviet_lang_v1, bepviet_theme_v1, bepviet_prefs_v1, bepviet_submissions_v1, bepviet_cloud_meta_v1, ' +
  'bepviet_consent_v1';

export const PRIVACY_SECTIONS: PolicySection[] = [
  {
    id: 'owner',
    titleVi: '1. Chủ quản và đầu mối dữ liệu',
    titleEn: '1. Controller and data contact',
    bodyVi: [
      `Chủ quản: ${LEGAL_OWNER}. Đầu mối tiếp nhận mọi yêu cầu về dữ liệu cá nhân: ${PRIVACY_CONTACT}.`,
      `Máy chủ xác thực và đồng bộ: Supabase, khu vực ${HOSTING_REGION}. Trang tĩnh được phát hành qua Netlify.`,
      'Bạn vẫn sử dụng đầy đủ nội dung, công thức và tính năng tính calo khi không tạo tài khoản; tài khoản chỉ cần cho việc đồng bộ giữa các thiết bị.',
    ],
    bodyEn: [
      `Controller: ${LEGAL_OWNER}. Contact for all personal-data requests: ${PRIVACY_CONTACT}.`,
      `Authentication and sync servers: Supabase, region ${HOSTING_REGION}. The static site is served by Netlify.`,
      'All recipes, nutrition content and the calorie calculator remain usable without an account; an account is only required for cross-device sync.',
    ],
  },
  {
    id: 'data',
    titleVi: '2. Dữ liệu thu thập',
    titleEn: '2. Data we collect',
    bodyVi: [
      'Tài khoản: địa chỉ email, tên hiển thị, ảnh đại diện (nếu bạn chọn), thời điểm và phiên bản nội dung đồng ý. Mật khẩu do Supabase Auth băm một chiều; ứng dụng không đọc được mật khẩu.',
      'Hồ sơ sức khỏe do bạn tự nhập: giới tính, tuổi, chiều cao, cân nặng, mức vận động, mục tiêu cân nặng và mục tiêu calo/macro. Đây là dữ liệu sức khỏe và chỉ được đồng bộ khi bạn tích ô đồng ý.',
      'Dữ liệu sử dụng: nhật ký ăn uống và calo, thực đơn hằng ngày, danh sách đi chợ, giờ nhắc bữa ăn, công thức tự tạo, danh sách món tải ngoại tuyến, chuỗi ngày nấu và điểm XP.',
      `Bộ nhớ cục bộ trên thiết bị: các khóa ${LOCAL_KEYS}, cùng phiên đăng nhập do Supabase lưu dưới khóa sb-<mã dự án>-auth-token.`,
      'Không thu thập vị trí, danh bạ, dữ liệu sinh trắc học, lịch sử duyệt web hay số điện thoại. Ảnh món ăn bạn chọn để chấm điểm được xử lý ngay trên thiết bị, không gửi lên máy chủ đồng bộ.',
    ],
    bodyEn: [
      'Account: email address, display name, avatar (if you choose one), consent timestamp and consent version. Passwords are one-way hashed by Supabase Auth; the app cannot read them.',
      'Health profile you enter: sex, age, height, weight, activity level, weight goal and calorie/macro targets. This is health data and is only synced when you tick the consent box.',
      'Usage data: food and calorie log, daily meal plan, shopping list, meal reminder times, custom recipes, offline recipe list, cooking streak and XP.',
      `Local storage on your device: keys ${LOCAL_KEYS}, plus the Supabase session stored under sb-<project-ref>-auth-token.`,
      'We do not collect location, contacts, biometrics, browsing history or phone numbers. Dish photos you pick for scoring are processed on-device and are not sent to the sync server.',
    ],
  },
  {
    id: 'purpose',
    titleVi: '3. Mục đích xử lý',
    titleEn: '3. Purpose of processing',
    bodyVi: [
      'Xác thực email/mật khẩu và bảo vệ tài khoản của bạn.',
      'Đồng bộ bốn nhóm dữ liệu giữa các thiết bị khi bạn đăng nhập: hồ sơ, thực đơn & đi chợ, nhật ký calo & sức khỏe, công thức tự tạo.',
      'Tính nhu cầu calo, macro và hiển thị nhật ký dinh dưỡng — các phép tính diễn ra trên thiết bị.',
      'Không bán, không cho thuê, không dùng email cho quảng cáo. Ứng dụng không chạy quảng cáo hay công cụ đo lường hành vi.',
    ],
    bodyEn: [
      'Email/password authentication and account protection.',
      'Syncing four data groups across devices after you sign in: profile, meal plan & shopping, calorie & health log, custom recipes.',
      'Calculating calorie/macro needs and showing your nutrition log — calculations run on-device.',
      'We do not sell, rent or use your email for advertising. The app runs no ads or behavioral analytics.',
    ],
  },
  {
    id: 'security',
    titleVi: '4. Cách bảo vệ dữ liệu',
    titleEn: '4. How data is protected',
    bodyVi: [
      'Truyền tải qua HTTPS/TLS giữa trình duyệt và máy chủ.',
      'Mỗi hàng đồng bộ gắn mã tài khoản; Row Level Security chỉ cho tài khoản đã đăng nhập đọc/ghi hàng của chính mình. Khóa công khai dùng để kết nối không vượt được chính sách này.',
      'Mật khẩu được băm phía máy chủ; vai trò quản trị do máy chủ ký và không nằm trong dữ liệu đồng bộ.',
      'Dữ liệu lưu cục bộ trong localStorage không được mã hóa. Ai mở được thiết bị đã đăng nhập có thể đọc dữ liệu; hãy khóa màn hình và đăng xuất khi dùng máy chung.',
    ],
    bodyEn: [
      'Transport between browser and server uses HTTPS/TLS.',
      'Each sync row is tied to an account id; Row Level Security only lets a signed-in account read or write its own rows. The public anon key cannot bypass these policies.',
      'Passwords are hashed server-side; admin roles are signed by the server and are not part of synced data.',
      'Local data in localStorage is not encrypted. Anyone who can unlock your signed-in device can read it; lock the screen and sign out on shared devices.',
    ],
  },
  {
    id: 'retention',
    titleVi: '5. Thời hạn lưu và cơ chế xóa',
    titleEn: '5. Retention and deletion',
    bodyVi: [
      'Dữ liệu được lưu cho đến khi bạn xóa tài khoản hoặc yêu cầu xóa.',
      'Nút "Xóa tài khoản & dữ liệu đám mây" trong Cài đặt → Dữ liệu & Đồng bộ xóa ngay tài khoản đăng nhập và toàn bộ hàng đồng bộ; thao tác không thể hoàn tác.',
      'Đăng xuất chỉ ngừng đồng bộ trên thiết bị, không xóa dữ liệu đã lưu trên mây.',
      'Bản sao lưu của nhà cung cấp hạ tầng (nếu gói dịch vụ có) được luân chuyển theo cấu hình của nhà cung cấp; chủ quản không tự duy trì bản sao riêng.',
      'Yêu cầu xóa gửi qua email được xử lý trong 20 ngày, tối đa 30 ngày nếu hồ sơ phức tạp, theo Nghị định 356/2025/NĐ-CP.',
    ],
    bodyEn: [
      'Data is kept until you delete your account or request erasure.',
      'The "Delete account & cloud data" button under Settings → Data & Sync immediately deletes the login account and all sync rows; this cannot be undone.',
      'Signing out only stops syncing on the device; it does not delete data already stored in the cloud.',
      'Infrastructure-provider backups (if included in the service plan) rotate under the provider configuration; the controller keeps no separate copy.',
      'Erasure requests sent by email are handled within 20 days, up to 30 days for complex cases, per Decree 356/2025/ND-CP.',
    ],
  },
  {
    id: 'third-party',
    titleVi: '6. Bên thứ ba và chuyển dữ liệu xuyên biên giới',
    titleEn: '6. Third parties and cross-border transfer',
    bodyVi: [
      `Supabase: lưu tài khoản và dữ liệu đồng bộ tại ${HOSTING_REGION}. Dữ liệu tài khoản được chuyển ra ngoài Việt Nam.`,
      'Google Fonts: tải phông chữ; máy chủ Google nhận địa chỉ IP của trình duyệt. Unsplash: tải ảnh món ăn; máy chủ Unsplash nhận địa chỉ IP. TheMealDB: tải công thức thế giới và nhận địa chỉ IP.',
      'Open Food Facts: nhận từ khóa tra cứu thực phẩm, không kèm email hay hồ sơ sức khỏe.',
      'Không có dịch vụ quảng cáo, không có công cụ phân tích hành vi.',
      'Việc chuyển dữ liệu ra ngoài lãnh thổ Việt Nam thuộc phạm vi Điều 20 Luật 91/2025/QH15; chủ quản chịu trách nhiệm lập hồ sơ đánh giá tác động chuyển dữ liệu xuyên biên giới theo quy định trước khi vận hành chính thức.',
    ],
    bodyEn: [
      `Supabase stores account and sync data in ${HOSTING_REGION}. Account data is transferred outside Vietnam.`,
      'Google Fonts serves fonts; Google receives the browser IP address. Unsplash serves dish images; Unsplash receives the IP address. TheMealDB serves world recipes and receives the IP address.',
      'Open Food Facts receives food search keywords only, with no email or health profile attached.',
      'No advertising services and no behavioral analytics are used.',
      'Transferring data outside Vietnam falls under Article 20 of Law 91/2025/QH15; the controller is responsible for preparing the cross-border transfer impact dossier as required before going live.',
    ],
  },
  {
    id: 'cookies',
    titleVi: '7. Cookie và bộ nhớ cục bộ',
    titleEn: '7. Cookies and local storage',
    bodyVi: [
      'Không dùng cookie quảng cáo hay cookie phân tích.',
      'Phiên đăng nhập Supabase được lưu trong localStorage dưới khóa sb-<mã dự án>-auth-token để giữ bạn đăng nhập giữa các lần mở.',
      `Các khóa dữ liệu ứng dụng: ${LOCAL_KEYS}.`,
      'Xóa dữ liệu cục bộ bằng Cài đặt → Dữ liệu & Đồng bộ → Xóa dữ liệu theo nhóm.',
    ],
    bodyEn: [
      'No advertising or analytics cookies are used.',
      'The Supabase session is stored in localStorage under sb-<project-ref>-auth-token so you stay signed in between visits.',
      `Application data keys: ${LOCAL_KEYS}.`,
      'Clear local data via Settings → Data & Sync → Delete data by group.',
    ],
  },
  {
    id: 'rights',
    titleVi: '8. Quyền của bạn',
    titleEn: '8. Your rights',
    bodyVi: [
      'Được biết, được truy cập và chỉnh sửa: xem hồ sơ trong ứng dụng, sửa trực tiếp hoặc liên hệ đầu mối.',
      'Được xóa: dùng nút xóa tài khoản trong ứng dụng hoặc gửi email.',
      'Rút đồng ý: đăng xuất để ngừng đồng bộ hoặc xóa tài khoản; việc rút đồng ý không làm mất khả năng dùng các tính năng cục bộ.',
      'Hạn chế xử lý hoặc phản đối: gửi email tới đầu mối dữ liệu.',
      'Khiếu nại: gửi email tới đầu mối; bạn cũng có quyền khiếu nại tới cơ quan quản lý về dữ liệu cá nhân.',
      'Thời hạn phản hồi: xác nhận trong 2 ngày làm việc; cung cấp/xem/chỉnh sửa trong 10 ngày (15 ngày nếu phải qua bên xử lý); rút đồng ý/hạn chế/phản đối trong 15 ngày (20 ngày); xóa trong 20 ngày (30 ngày). Có thể gia hạn một lần theo luật và sẽ thông báo lý do.',
    ],
    bodyEn: [
      'To know, access and rectify: view your profile in the app, edit it directly or contact the data contact.',
      'To erasure: use the in-app account deletion button or email us.',
      'To withdraw consent: sign out to stop syncing or delete the account; withdrawal does not remove access to local features.',
      'To restrict or object: email the data contact.',
      'To complain: email the data contact; you may also complain to the competent personal-data authority.',
      'Response times: acknowledgement within 2 business days; access/rectification within 10 days (15 if through a processor); consent withdrawal/restriction/objection within 15 days (20); erasure within 20 days (30). One extension is allowed by law with a stated reason.',
    ],
  },
  {
    id: 'contact',
    titleVi: '9. Liên hệ và cập nhật',
    titleEn: '9. Contact and updates',
    bodyVi: [
      `Mọi câu hỏi, yêu cầu hoặc khiếu nại: ${PRIVACY_CONTACT}.`,
      `Ngày cập nhật: ${PRIVACY_UPDATED} · Phiên bản ${PRIVACY_VERSION}.`,
      'Khi nội dung đồng ý thay đổi đáng kể, ứng dụng sẽ yêu cầu bạn đồng ý lại trước khi tiếp tục đồng bộ.',
      'Ghi chú: tài liệu này được soạn theo checklist kỹ thuật từ văn bản pháp luật công khai, không phải ý kiến tư vấn pháp lý. Chủ quản nên rà soát với luật sư trước khi công bố chính thức.',
    ],
    bodyEn: [
      `Questions, requests or complaints: ${PRIVACY_CONTACT}.`,
      `Last updated: ${PRIVACY_UPDATED} · Version ${PRIVACY_VERSION}.`,
      'If this consent content changes materially, the app will ask you to agree again before syncing continues.',
      'Note: this document was drafted from a technical checklist based on public legal texts; it is not legal advice. The controller should have it reviewed by a lawyer before official launch.',
    ],
  },
];
