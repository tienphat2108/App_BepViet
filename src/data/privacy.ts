import { HOSTING_REGION, LEGAL_OWNER, PRIVACY_CONTACT } from './legal';

export { HOSTING_REGION, LEGAL_OWNER, PRIVACY_CONTACT };

export const PRIVACY_VERSION = '2026-11-27.1';
export const PRIVACY_UPDATED = '27/11/2026';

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

export function clearConsent(): void {
  try {
    localStorage.removeItem(CONSENT_STORAGE_KEY);
  } catch {
    // Không chặn đăng xuất nếu trình duyệt khóa bộ nhớ.
  }
}

export interface PolicySection {
  id: string;
  titleVi: string;
  titleEn: string;
  bodyVi: string[];
  bodyEn: string[];
}

const LOCAL_KEYS =
  'bepviet_user_v1, bepviet_system_users_v1 (chỉ bản demo cục bộ), bepviet_system_users_version_v1 (chỉ bản demo cục bộ), ' +
  'bepviet_local_credentials_v1 (chỉ bản demo cục bộ), bepviet_auth_session_v1, bepviet_verifications_v1, bepviet_friends_v1, ' +
  'bepviet_custom_recipes_v1, bepviet_world_recipes_v1, bepviet_dish_sync_v1, ' +
  'bepviet_downloaded_recipes, bepviet_meal_plan_v1, bepviet_shopping_list_v1, bepviet_reminders_v1, ' +
  'bepviet_food_log_v1, bepviet_food_catalog_v1, bepviet_lang_v1, bepviet_theme_v1, bepviet_prefs_v1, ' +
  'bepviet_submissions_v1, bepviet_post_comments_v1, bepviet_post_reports_v1, bepviet_cloud_meta_v1, ' +
  'bepviet_active_tab_v1, bepviet_consent_v1';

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
      'Hồ sơ xác minh (tự nguyện): họ tên, số điện thoại, ngày sinh; với trang nhà hàng thêm tên quán và các mục tùy chọn (địa chỉ, ngày mở cửa, ẩm thực, mô tả). Không thu CCCD hay thông tin thanh toán. Hồ sơ chỉ lưu trên thiết bị của bạn và chỉ tài khoản quản trị trên thiết bị đó xem được để duyệt. Với trang nhà hàng đã duyệt, tên quán, tên người đại diện và các mục tùy chọn hiển thị công khai; số điện thoại và ngày sinh không hiển thị công khai.',
      'Phân loại dữ liệu: email, tên hiển thị, ảnh đại diện, nhật ký ăn uống, hồ sơ xác minh và dữ liệu đồng bộ là dữ liệu cá nhân cơ bản; hồ sơ sức khỏe là dữ liệu cá nhân nhạy cảm. Ứng dụng không thu thập dữ liệu theo dõi hành vi trực tuyến.',
      'Dữ liệu sử dụng: nhật ký ăn uống và calo, thực đơn hằng ngày, danh sách đi chợ, giờ nhắc bữa ăn, công thức tự tạo, danh sách món tải ngoại tuyến, chuỗi ngày nấu và điểm XP.',
      `Bộ nhớ cục bộ trên thiết bị: các khóa ${LOCAL_KEYS}, cùng phiên đăng nhập do Supabase lưu dưới khóa sb-<mã dự án>-auth-token.`,
      'Không thu thập vị trí, danh bạ, dữ liệu sinh trắc học hay lịch sử duyệt web. Số điện thoại chỉ được thu khi bạn tự nguyện gửi hồ sơ xác minh. Ảnh món ăn bạn chọn để chấm điểm được xử lý ngay trên thiết bị, không gửi lên máy chủ đồng bộ.',
      'Ảnh món ăn dùng cho tính năng ước tính calo bằng AI chỉ được gửi tới Google Gemini sau khi bạn tích ô đồng ý riêng. Trước khi gửi, ảnh được thu nhỏ và gỡ siêu dữ liệu (vị trí, thiết bị). Ảnh không được lưu trên máy chủ Bếp Việt, không ghi vào nhật ký hay dữ liệu đồng bộ; máy chủ chỉ chuyển tiếp ảnh và trả kết quả về trình duyệt. Chỉ gửi ảnh món ăn - không gửi ảnh có mặt người, giấy tờ hoặc thông tin nhạy cảm khác.',
    ],
    bodyEn: [
      'Account: email address, display name, avatar (if you choose one), consent timestamp and consent version. Passwords are one-way hashed by Supabase Auth; the app cannot read them.',
      'Health profile you enter: sex, age, height, weight, activity level, weight goal and calorie/macro targets. This is health data and is only synced when you tick the consent box.',
      'Verification application (voluntary): full name, phone number, date of birth; for a restaurant page, the restaurant name plus optional fields (address, opening date, cuisine, description). No citizen ID or payment information is collected. The application stays on your device and is visible only to admin accounts on that device for review. Once a restaurant page is approved, the restaurant name, representative name and optional details are shown publicly; phone number and date of birth are never shown publicly.',
      'Data classification: email, display name, avatar, food log, verification application and sync data are basic personal data; the health profile is sensitive personal data. The app collects no online behavioural tracking data.',
      'Usage data: food and calorie log, daily meal plan, shopping list, meal reminder times, custom recipes, offline recipe list, cooking streak and XP.',
      `Local storage on your device: keys ${LOCAL_KEYS}, plus the Supabase session stored under sb-<project-ref>-auth-token.`,
      'We do not collect location, contacts, biometrics or browsing history. A phone number is collected only when you voluntarily submit a verification application. Dish photos you pick for scoring are processed on-device and are not sent to the sync server.',
      'Dish photos used for AI calorie estimates are sent to Google Gemini only after you tick a separate consent box. Before sending, the photo is downscaled and its metadata (location, device) is stripped. The photo is not stored on the Bếp Việt server, not written to the food log or synced data; the server only forwards it and returns the result to your browser. Send food photos only - not photos showing faces, identity documents or other sensitive information.',
    ],
  },
  {
    id: 'purpose',
    titleVi: '3. Mục đích xử lý',
    titleEn: '3. Purpose of processing',
    bodyVi: [
      'Xác thực email/mật khẩu và bảo vệ tài khoản của bạn.',
      'Đồng bộ bốn nhóm dữ liệu giữa các thiết bị khi bạn đăng nhập: hồ sơ, thực đơn & đi chợ, nhật ký calo & sức khỏe, công thức tự tạo.',
      'Xét duyệt hồ sơ xác minh đầu bếp/nhà hàng và quản lý gói tháng mô phỏng. Hồ sơ không rời khỏi thiết bị và không được dùng cho mục đích nào khác.',
      'Hiển thị công khai trang nhà hàng đã duyệt với tên quán, tên người đại diện và các thông tin bạn chọn công bố; số điện thoại và ngày sinh không hiển thị công khai.',
      'Tính nhu cầu calo, macro và hiển thị nhật ký dinh dưỡng - các phép tính diễn ra trên thiết bị.',
      'Ước tính calo từ ảnh món ăn: khi bạn chủ động tích ô đồng ý và bấm phân tích, ảnh được gửi tới Google Gemini để nhận diện món và khẩu phần; kết quả chỉ là ước tính để bạn chỉnh trước khi ghi. Đồng ý chỉ áp dụng cho ảnh và lần phân tích hiện tại; bỏ ảnh hoặc đóng tab là dừng.',
      'Không bán, không cho thuê, không dùng email cho quảng cáo. Ứng dụng không chạy quảng cáo hay công cụ đo lường hành vi.',
    ],
    bodyEn: [
      'Email/password authentication and account protection.',
      'Syncing four data groups across devices after you sign in: profile, meal plan & shopping, calorie & health log, custom recipes.',
      'Reviewing chef/restaurant verification applications and managing the simulated monthly plan. The application never leaves your device and is not used for any other purpose.',
      'Showing the approved restaurant page publicly with the restaurant name, representative name and the details you choose to publish; phone number and date of birth are never shown publicly.',
      'Calculating calorie/macro needs and showing your nutrition log - calculations run on-device.',
      'Estimating calories from a dish photo: when you tick the consent box and press analyze, the photo is sent to Google Gemini to identify the dish and portion; the result is only an estimate for you to adjust before logging. Consent applies only to that photo and that analysis; removing the photo or closing the tab stops it.',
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
      'Hồ sơ xác minh và gói tháng (mô phỏng) chỉ lưu cục bộ cho đến khi bạn rút hồ sơ, hủy xác minh trong Trang cá nhân hoặc xóa nhóm dữ liệu Hồ sơ & cộng đồng; thao tác xóa có hiệu lực ngay.',
      'Bản sao lưu của nhà cung cấp hạ tầng (nếu gói dịch vụ có) được luân chuyển theo cấu hình của nhà cung cấp; chủ quản không tự duy trì bản sao riêng.',
      'Yêu cầu xóa gửi qua email được xử lý trong 20 ngày, tối đa 30 ngày nếu hồ sơ phức tạp, theo Nghị định 356/2025/NĐ-CP.',
    ],
    bodyEn: [
      'Data is kept until you delete your account or request erasure.',
      'The "Delete account & cloud data" button under Settings → Data & Sync immediately deletes the login account and all sync rows; this cannot be undone.',
      'Signing out only stops syncing on the device; it does not delete data already stored in the cloud.',
      'Verification applications and the simulated monthly plan stay local until you withdraw the application, cancel verification in your profile, or delete the Profile & community data group; deletion takes effect immediately.',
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
      'Netlify: phát hành trang tĩnh và có thể ghi log truy cập (địa chỉ IP) theo vận hành máy chủ; Bếp Việt không dùng log này để theo dõi hành vi.',
      'Unsplash: tải ảnh món ăn; máy chủ Unsplash nhận địa chỉ IP. TheMealDB: tải công thức thế giới và nhận địa chỉ IP. Phông chữ Fraunces được lưu trên chính trang nên không phát sinh yêu cầu tới máy chủ phông chữ bên ngoài.',
      'Wikimedia Commons: tải ảnh món ăn và nhận địa chỉ IP; ảnh có thể thuộc giấy phép yêu cầu ghi công tác giả. Mixkit: tải video xem trước và nhận địa chỉ IP.',
      'Open Food Facts: nhận từ khóa tra cứu thực phẩm, không kèm email hay hồ sơ sức khỏe.',
      'Google Gemini (generativelanguage.googleapis.com): chỉ nhận ảnh món ăn khi bạn tích ô đồng ý riêng cho tính năng ước tính calo; không kèm email, tên hay hồ sơ sức khỏe. Ảnh được xử lý trên hạ tầng Google ngoài Việt Nam theo điều khoản API của Google và không được lưu lại trên máy chủ Bếp Việt.',
      'Không có dịch vụ quảng cáo, không có công cụ phân tích hành vi.',
      'Việc chuyển dữ liệu ra ngoài lãnh thổ Việt Nam thuộc phạm vi Điều 20 Luật 91/2025/QH15; chủ quản chịu trách nhiệm lập hồ sơ đánh giá tác động chuyển dữ liệu xuyên biên giới theo quy định trước khi vận hành chính thức.',
    ],
    bodyEn: [
      `Supabase stores account and sync data in ${HOSTING_REGION}. Account data is transferred outside Vietnam.`,
      'Netlify serves the static site and may keep access logs (IP address) as part of server operations; Bếp Việt does not use these logs to track behaviour.',
      'Unsplash serves dish images; Unsplash receives the IP address. TheMealDB serves world recipes and receives the IP address. Fraunces fonts are bundled with the site, so no request goes to an external font server.',
      'Wikimedia Commons serves some dish images and receives the IP address; those images may be licensed with an attribution requirement. Mixkit serves preview videos and receives the IP address.',
      'Open Food Facts receives food search keywords only, with no email or health profile attached.',
      'Google Gemini (generativelanguage.googleapis.com) only receives a dish photo when you tick the dedicated consent box for calorie estimation; no email, name or health profile is attached. The photo is processed on Google infrastructure outside Vietnam under Google API terms and is not retained on the Bếp Việt server.',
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
      'sessionStorage chỉ dùng các khóa bepviet_cloud_reload_at và bepviet_preload_reload_at để chống tải lại trang liên tục; khóa tự mất khi đóng tab.',
      `Các khóa dữ liệu ứng dụng: ${LOCAL_KEYS}.`,
      'Ảnh chụp dùng cho phân tích calo chỉ nằm trong bộ nhớ tạm của tab đang mở, không ghi vào localStorage và mất khi đóng hoặc tải lại trang.',
      'Xóa dữ liệu cục bộ bằng Cài đặt → Dữ liệu & Đồng bộ → Xóa dữ liệu theo nhóm.',
    ],
    bodyEn: [
      'No advertising or analytics cookies are used.',
      'The Supabase session is stored in localStorage under sb-<project-ref>-auth-token so you stay signed in between visits.',
      'sessionStorage only holds bepviet_cloud_reload_at and bepviet_preload_reload_at to prevent repeated page reloads; those keys disappear when the tab closes.',
      `Application data keys: ${LOCAL_KEYS}.`,
      'A photo used for calorie analysis stays only in the open tab’s temporary memory, is not written to localStorage, and disappears when the tab closes or reloads.',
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
      'Rút đồng ý: đăng xuất để ngừng đồng bộ và xóa bản ghi đồng ý trên thiết bị; lần đăng nhập sau bạn sẽ được hỏi đồng ý lại. Xóa tài khoản thì xóa luôn dữ liệu trên mây. Việc rút đồng ý không làm mất khả năng dùng các tính năng cục bộ.',
      'Rút đồng ý hồ sơ xác minh: nút Rút hồ sơ (khi đang chờ duyệt) hoặc Hủy xác minh (khi đã duyệt) trong Trang cá nhân xóa ngay bản ghi và huy hiệu.',
      'Hạn chế xử lý hoặc phản đối: gửi email tới đầu mối dữ liệu.',
      'Khiếu nại: gửi email tới đầu mối; bạn cũng có quyền khiếu nại tới cơ quan quản lý về dữ liệu cá nhân.',
      'Thời hạn phản hồi: xác nhận trong 2 ngày làm việc; cung cấp/xem/chỉnh sửa trong 10 ngày (15 ngày nếu phải qua bên xử lý); rút đồng ý/hạn chế/phản đối trong 15 ngày (20 ngày); xóa trong 20 ngày (30 ngày). Có thể gia hạn một lần theo luật và sẽ thông báo lý do.',
    ],
    bodyEn: [
      'To know, access and rectify: view your profile in the app, edit it directly or contact the data contact.',
      'To erasure: use the in-app account deletion button or email us.',
      'To withdraw consent: sign out to stop syncing and clear the consent record on this device; you will be asked to consent again on the next sign-in. Deleting the account also erases cloud data. Withdrawal does not remove access to local features.',
      'To withdraw verification consent: the Withdraw application button (while pending) or Cancel verification button (when approved) in your profile deletes the record and badge immediately.',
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
