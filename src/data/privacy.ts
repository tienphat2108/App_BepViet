import {
  HOSTING_REGION,
  IS_LEGAL_OWNER_CONFIGURED,
  LEGAL_ADDRESS,
  LEGAL_OWNER,
  PRIVACY_CONTACT,
  PRIVACY_PHONE,
} from './legal';

export {
  HOSTING_REGION,
  IS_LEGAL_OWNER_CONFIGURED,
  LEGAL_ADDRESS,
  LEGAL_OWNER,
  PRIVACY_CONTACT,
  PRIVACY_PHONE,
};

export const PRIVACY_VERSION = '2026-12-07.1';
export const PRIVACY_UPDATED = '07/12/2026';

export const CONSENT_STORAGE_KEY = 'bepviet_consent_v1';
export const AI_VISION_CONSENT_KEY = 'bepviet_ai_vision_consent_v1';
export const AI_CHAT_CONSENT_KEY = 'bepviet_ai_chat_consent_v1';

export interface ConsentPurposes {
  accountAndUsage: boolean;
  sensitiveHealthData: boolean;
  aiPhotoAnalysis: boolean;
  aiChatAssistant?: boolean;
}

export interface ConsentRecord {
  version: string;
  at: string;
  ageConfirmed16Plus?: boolean;
  purposes?: ConsentPurposes;
  aiPhotoConsentAt?: string;
  aiChatConsentAt?: string;
}

export interface ConsentWithdrawalReceipt {
  action: 'consent_withdrawn';
  at: string;
  previousVersion: string | null;
  policyVersion: string;
  controller: string;
  contact: string;
}

export const DEFAULT_CONSENT_PURPOSES: ConsentPurposes = {
  accountAndUsage: false,
  sensitiveHealthData: false,
  aiPhotoAnalysis: false,
  aiChatAssistant: false,
};

function normalizePurposes(raw?: Partial<ConsentPurposes>): ConsentPurposes {
  return {
    accountAndUsage: raw?.accountAndUsage === true,
    sensitiveHealthData: raw?.sensitiveHealthData === true,
    aiPhotoAnalysis: raw?.aiPhotoAnalysis === true,
    ...(typeof raw?.aiChatAssistant === 'boolean' ? { aiChatAssistant: raw.aiChatAssistant } : {}),
  };
}

export function readConsent(): ConsentRecord | null {
  try {
    const raw = localStorage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ConsentRecord>;
    if (typeof parsed.version !== 'string' || typeof parsed.at !== 'string') return null;
    return {
      version: parsed.version,
      at: parsed.at,
      ...(typeof parsed.ageConfirmed16Plus === 'boolean'
        ? { ageConfirmed16Plus: parsed.ageConfirmed16Plus }
        : {}),
      ...(parsed.purposes && typeof parsed.purposes === 'object'
        ? { purposes: normalizePurposes(parsed.purposes) }
        : {}),
      ...(typeof parsed.aiPhotoConsentAt === 'string'
        ? { aiPhotoConsentAt: parsed.aiPhotoConsentAt }
        : {}),
      ...(typeof parsed.aiChatConsentAt === 'string'
        ? { aiChatConsentAt: parsed.aiChatConsentAt }
        : {}),
    };
  } catch {
    return null;
  }
}

export function hasCurrentConsent(): boolean {
  const record = readConsent();
  return record?.version === PRIVACY_VERSION && record.purposes?.accountAndUsage === true;
}

export function saveConsent(options?: {
  ageConfirmed16Plus?: boolean;
  purposes?: Partial<ConsentPurposes>;
  aiPhotoConsentAt?: string;
  aiChatConsentAt?: string;
}): ConsentRecord {
  const previous = readConsent();
  const ageConfirmed16Plus = options?.ageConfirmed16Plus ?? previous?.ageConfirmed16Plus;
  const purposes = normalizePurposes({
    ...(previous?.purposes ?? DEFAULT_CONSENT_PURPOSES),
    ...(options?.purposes ?? {}),
  });
  const aiPhotoConsentAt =
    options?.aiPhotoConsentAt ??
    (purposes.aiPhotoAnalysis ? previous?.aiPhotoConsentAt ?? new Date().toISOString() : undefined);
  const aiChatConsentAt =
    options?.aiChatConsentAt ??
    (purposes.aiChatAssistant ? previous?.aiChatConsentAt ?? new Date().toISOString() : undefined);
  const record: ConsentRecord = {
    version: PRIVACY_VERSION,
    at: new Date().toISOString(),
    ...(typeof ageConfirmed16Plus === 'boolean' ? { ageConfirmed16Plus } : {}),
    purposes,
    ...(aiPhotoConsentAt ? { aiPhotoConsentAt } : {}),
    ...(aiChatConsentAt ? { aiChatConsentAt } : {}),
  };
  try {
    localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Bản ghi đồng ý phía máy chủ (user_metadata) vẫn là bằng chứng chính.
  }
  return record;
}

export function updateConsentPurposes(patch: Partial<ConsentPurposes>): ConsentRecord {
  const now = new Date().toISOString();
  const previous = readConsent();
  const nextPurposes = normalizePurposes({
    ...(previous?.purposes ?? DEFAULT_CONSENT_PURPOSES),
    accountAndUsage: hasCurrentConsent(),
    ...patch,
  });
  return saveConsent({
    ageConfirmed16Plus: previous?.ageConfirmed16Plus,
    purposes: nextPurposes,
    aiPhotoConsentAt: patch.aiPhotoAnalysis ? now : nextPurposes.aiPhotoAnalysis ? previous?.aiPhotoConsentAt : undefined,
    aiChatConsentAt: patch.aiChatAssistant ? now : nextPurposes.aiChatAssistant ? previous?.aiChatConsentAt : undefined,
  });
}

export function clearConsent(): void {
  try {
    localStorage.removeItem(CONSENT_STORAGE_KEY);
    localStorage.removeItem(AI_VISION_CONSENT_KEY);
    localStorage.removeItem(AI_CHAT_CONSENT_KEY);
  } catch {
    // Không chặn đăng xuất nếu trình duyệt khóa bộ nhớ.
  }
}

export function withdrawAllConsents(): ConsentWithdrawalReceipt {
  const previous = readConsent();
  clearConsent();
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('bepviet:withdraw-all'));
  return {
    action: 'consent_withdrawn',
    at: new Date().toISOString(),
    previousVersion: previous?.version ?? null,
    policyVersion: PRIVACY_VERSION,
    controller: IS_LEGAL_OWNER_CONFIGURED ? LEGAL_OWNER : '',
    contact: IS_LEGAL_OWNER_CONFIGURED ? PRIVACY_CONTACT : '',
  };
}

export function buildConsentProofPayload(record: ConsentRecord | null): Record<string, unknown> {
  return {
    app: 'Bếp Việt',
    controller: IS_LEGAL_OWNER_CONFIGURED ? LEGAL_OWNER : '',
    privacyContact: IS_LEGAL_OWNER_CONFIGURED ? PRIVACY_CONTACT : '',
    hostingRegion: HOSTING_REGION,
    policyVersion: PRIVACY_VERSION,
    policyUpdated: PRIVACY_UPDATED,
    exportedAt: new Date().toISOString(),
    legalBasis: 'Luật 91/2025/QH15 & Nghị định 356/2025/NĐ-CP',
    consentRecord: record,
  };
}

export type DataSubjectRequestKind = 'access' | 'withdraw' | 'delete';

export function buildDataRightsTemplate(
  kind: DataSubjectRequestKind,
  language: 'vi' | 'en',
  userEmail?: string,
): { subject: string; body: string; mailto: string } {
  const isEn = language === 'en';
  const accountLine = userEmail ? userEmail : isEn ? '[your account email]' : '[email tài khoản của bạn]';
  const map: Record<DataSubjectRequestKind, { subjectVi: string; subjectEn: string; detailVi: string; detailEn: string; slaVi: string; slaEn: string }> = {
    access: {
      subjectVi: '[Bếp Việt] Yêu cầu truy cập / chỉnh sửa dữ liệu cá nhân',
      subjectEn: '[Bếp Việt] Personal data access / rectification request',
      detailVi: 'Tôi yêu cầu được xem, cung cấp bản sao hoặc chỉnh sửa dữ liệu cá nhân của mình.',
      detailEn: 'I request access to, a copy of, or rectification of my personal data.',
      slaVi: '10 ngày (tối đa 15 ngày nếu cần xác minh bổ sung)',
      slaEn: '10 days (up to 15 days if additional verification is needed)',
    },
    withdraw: {
      subjectVi: '[Bếp Việt] Yêu cầu rút đồng ý / hạn chế xử lý dữ liệu cá nhân',
      subjectEn: '[Bếp Việt] Consent withdrawal / processing restriction request',
      detailVi: 'Tôi yêu cầu rút lại sự đồng ý, hạn chế xử lý hoặc phản đối việc xử lý dữ liệu cá nhân của mình.',
      detailEn: 'I request to withdraw my consent, restrict processing, or object to processing of my personal data.',
      slaVi: '15 ngày (tối đa 20 ngày nếu phức tạp)',
      slaEn: '15 days (up to 20 days for complex requests)',
    },
    delete: {
      subjectVi: '[Bếp Việt] Yêu cầu xóa dữ liệu cá nhân',
      subjectEn: '[Bếp Việt] Personal data erasure request',
      detailVi: 'Tôi yêu cầu xóa toàn bộ dữ liệu cá nhân liên kết với tài khoản của mình.',
      detailEn: 'I request permanent erasure of all personal data associated with my account.',
      slaVi: '20 ngày (tối đa 30 ngày nếu phức tạp)',
      slaEn: '20 days (up to 30 days for complex requests)',
    },
  };
  const entry = map[kind];
  const subject = isEn ? entry.subjectEn : entry.subjectVi;
  const body = isEn
    ? [
        IS_LEGAL_OWNER_CONFIGURED ? `To: ${LEGAL_OWNER} (${PRIVACY_CONTACT})` : '',
        `Account email: ${accountLine}`,
        `Policy version: ${PRIVACY_VERSION}`,
        '',
        entry.detailEn,
        'Additional notes: [optional]',
        '',
        `Reference SLA (Article 5, Decree 356/2025/ND-CP): acknowledgement within 2 business days; completion within ${entry.slaEn}.`,
      ].join('\n')
    : [
        IS_LEGAL_OWNER_CONFIGURED ? `Kính gửi: ${LEGAL_OWNER} (${PRIVACY_CONTACT})` : '',
        `Email tài khoản: ${accountLine}`,
        `Phiên bản chính sách: ${PRIVACY_VERSION}`,
        '',
        entry.detailVi,
        'Ghi chú bổ sung (nếu có): [tùy chọn]',
        '',
        `Thời hạn xử lý theo Điều 5 Nghị định 356/2025/NĐ-CP: xác nhận tiếp nhận trong 2 ngày làm việc; hoàn tất trong ${entry.slaVi}.`,
      ].join('\n');
  const mailto = `mailto:${encodeURIComponent(IS_LEGAL_OWNER_CONFIGURED ? PRIVACY_CONTACT : '')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  return { subject, body, mailto };
}

export interface PolicySection {
  id: string;
  titleVi: string;
  titleEn: string;
  bodyVi: string[];
  bodyEn: string[];
}

export const PRIVACY_SECTIONS: PolicySection[] = [
  {
    id: 'owner',
    titleVi: '1. Chủ quản và đầu mối liên hệ',
    titleEn: '1. Controller and contact',
    bodyVi: [
      IS_LEGAL_OWNER_CONFIGURED ? `Chủ quản: ${LEGAL_OWNER}.${LEGAL_ADDRESS ? ` Địa chỉ: ${LEGAL_ADDRESS}.` : ''} Đầu mối tiếp nhận mọi yêu cầu về dữ liệu cá nhân: ${PRIVACY_CONTACT}${PRIVACY_PHONE ? ` (${PRIVACY_PHONE})` : ''}.` : 'Chưa cấu hình thông tin liên hệ của đơn vị chủ quản.',
      `Hệ thống xác thực và đồng bộ dữ liệu được lưu trữ tại khu vực ${HOSTING_REGION}.`,
      'Bạn vẫn sử dụng đầy đủ nội dung, công thức và tính năng tính calo khi không tạo tài khoản; tài khoản chỉ cần cho việc đồng bộ giữa các thiết bị.',
    ],
    bodyEn: [
      IS_LEGAL_OWNER_CONFIGURED ? `Controller: ${LEGAL_OWNER}.${LEGAL_ADDRESS ? ` Address: ${LEGAL_ADDRESS}.` : ''} Contact for all personal-data requests: ${PRIVACY_CONTACT}${PRIVACY_PHONE ? ` (${PRIVACY_PHONE})` : ''}.` : 'Controller contact details have not been configured.',
      `Authentication and data sync are hosted in ${HOSTING_REGION}.`,
      'All recipes, nutrition content and the calorie calculator remain usable without an account; an account is only required for cross-device sync.',
    ],
  },
  {
    id: 'data',
    titleVi: '2. Dữ liệu thu thập',
    titleEn: '2. Data we collect',
    bodyVi: [
      'Tài khoản: địa chỉ email, tên hiển thị, ảnh đại diện (nếu bạn chọn), thời điểm đồng ý và xác nhận từ đủ 16 tuổi. Số điện thoại và ngày sinh nhập mới tại Cài đặt được lưu riêng trên trình duyệt theo từng lựa chọn, có thể rút tại đó. Hồ sơ đăng ký hoặc bản cũ có thể chứa ngày sinh hoặc số liên kết Zalo. Danh bạ quản trị có thể hiển thị số điện thoại cũ. Mật khẩu được mã hóa một chiều; ứng dụng không đọc được mật khẩu. Người dưới 16 tuổi không tạo tài khoản (theo Điều 24 Luật 91/2025/QH15) nhưng vẫn dùng được chế độ Khách mà không thu thập dữ liệu cá nhân.',
      'Hồ sơ sức khỏe do bạn tự nhập: giới tính, tuổi, chiều cao, cân nặng, mức vận động, mục tiêu cân nặng và mục tiêu dinh dưỡng. Đây là dữ liệu cá nhân nhạy cảm (theo Điều 4 Nghị định 356/2025/NĐ-CP) và có ô đồng ý tách riêng (không tích sẵn); bạn có thể từ chối đồng ý mục này mà vẫn tạo tài khoản và dùng công thức bình thường.',
      'Quyền thiết bị tùy chọn (chỉ bật khi bạn bấm kích hoạt): micro cho điều khiển giọng nói trong Chế độ Nấu (xử lý qua Web Speech API của trình duyệt, Bếp Việt không ghi âm và không tải âm thanh lên máy chủ); camera cho quét mã vạch sản phẩm (giải mã trực tiếp trên thiết bị, chỉ gửi chuỗi số mã vạch để tra cứu Open Food Facts).',
      'Hồ sơ xác minh (tự nguyện): họ tên, số điện thoại, ngày sinh; với trang nhà hàng thêm tên quán và các mục tùy chọn (địa chỉ, ngày mở cửa, ẩm thực, mô tả). Không thu căn cước công dân hay thông tin thanh toán. Với trang nhà hàng đã duyệt, tên quán, tên người đại diện và các mục tùy chọn hiển thị công khai; số điện thoại và ngày sinh không hiển thị công khai.',
      'Phân loại dữ liệu: email, tên hiển thị, ảnh đại diện, nhật ký ăn uống và hồ sơ xác minh là dữ liệu cá nhân cơ bản; hồ sơ sức khỏe là dữ liệu cá nhân nhạy cảm. Ứng dụng không thu thập dữ liệu theo dõi hành vi trực tuyến.',
      'Ký ức căn bếp (ghi chú, ảnh, âm thanh) được lưu riêng theo tài khoản trên thiết bị, không tự đồng bộ. Tệp sao lưu cá nhân có chứa các ký ức này.',
      'Dữ liệu sử dụng: nhật ký ăn uống và calo, thực đơn hằng ngày/tuần, danh sách đi chợ, ghi chú chi tiêu bếp và tiết kiệm thực phẩm, tủ lạnh ảo (nguyên liệu sẵn có, đồ ăn dư và hạn sử dụng), giờ nhắc bữa ăn, công thức tự tạo, ghi chú nấu ăn cá nhân, danh sách món đã lưu xem ngoại tuyến, nhóm bếp gia đình cục bộ, chuỗi ngày nấu và điểm thưởng.',
      'Không thu thập vị trí, danh bạ, dữ liệu sinh trắc học hay lịch sử duyệt web. Ảnh món ăn bạn chọn để chấm điểm được xử lý ngay trên thiết bị.',
      'Ảnh món ăn dùng cho tính năng ước tính calo tự động chỉ được gửi đi sau khi bạn tích ô đồng ý riêng. Trước khi gửi, ảnh được thu nhỏ và gỡ bỏ thông tin vị trí, thiết bị. Ảnh không được lưu lại sau khi phân tích xong. Chỉ gửi ảnh món ăn - không gửi ảnh có mặt người, giấy tờ hoặc thông tin nhạy cảm khác.',
    ],
    bodyEn: [
      'Account: email address, display name, avatar (if you choose one), consent timestamp and 16+ age confirmation. New phone and birth date entries in Settings are stored separately in this browser with individual consent. Withdraw there. Registration and older records may contain dates of birth or Zalo numbers. Local administrators may see legacy phone numbers. Passwords are one-way encrypted; the app cannot read them. Users under 16 do not create accounts (Article 24 of Law 91/2025/QH15) and can still browse in Guest mode without personal data collection.',
      'Health profile you enter: sex, age, height, weight, activity level, weight goal and nutrition targets. This is sensitive personal data (Article 4 of Decree 356/2025/ND-CP) with its own separate, non-preselected consent checkbox; you can decline it and still create an account and use all recipes.',
      'Optional device permissions (only activated when you tap them): microphone for hands-free voice control in Cooking Mode (handled by the browser Web Speech API; Bếp Việt never records or uploads audio); camera for barcode scanning (frames are decoded locally on-device; only barcode digits are queried against Open Food Facts).',
      'Verification application (voluntary): full name, phone number, date of birth; for a restaurant page, the restaurant name plus optional details (address, opening date, cuisine, description). No citizen ID or payment information is collected. Once a restaurant page is approved, the restaurant name, representative name and optional details are shown publicly; phone number and date of birth are never shown publicly.',
      'Data classification: email, display name, avatar, food log and verification application are basic personal data; the health profile is sensitive personal data. The app collects no online behavioural tracking data.',
      'Kitchen memories (notes, photos and audio) stay local to each account without automatic sync. Personal backups include these memories.',
      'Usage data: food and calorie log, daily/weekly meal plans, shopping list, kitchen budget and food-waste savings records, virtual fridge (ingredients on hand, cooked leftovers and optional expiry dates), meal reminder times, custom recipes, private recipe notes, offline saved dishes, local family kitchen polls, cooking streak and reward points.',
      'We do not collect location, contacts, biometrics or browsing history. Dish photos you pick for scoring are processed on-device.',
      'Dish photos used for automatic calorie estimation are sent only after you tick a separate consent box. Before sending, the photo is resized and location/device details are removed. The photo is not kept after analysis. Send food photos only - not photos showing faces, identity documents or other sensitive information.',
    ],
  },
  {
    id: 'purpose',
    titleVi: '3. Mục đích xử lý',
    titleEn: '3. Purpose of processing',
    bodyVi: [
      'Xác thực thông tin đăng nhập và bảo vệ tài khoản của bạn.',
      'Đồng bộ hồ sơ, thực đơn, danh sách đi chợ, nhật ký dinh dưỡng và công thức tự tạo giữa các thiết bị khi bạn đăng nhập.',
      'Xét duyệt hồ sơ xác minh đầu bếp/nhà hàng. Hồ sơ không được dùng cho mục đích nào khác.',
      'Hiển thị công khai trang nhà hàng đã duyệt với tên quán, tên người đại diện và các thông tin bạn chọn công bố; số điện thoại và ngày sinh không hiển thị công khai.',
      'Tính nhu cầu calo, thành phần dinh dưỡng và hiển thị nhật ký ăn uống ngay trên thiết bị.',
      'Ước tính dinh dưỡng, nhận diện nguyên liệu/hóa đơn từ ảnh và trợ lý bếp AI: tính năng AI chỉ gửi dữ liệu khi bạn chủ động tích ô đồng ý rõ ràng (không tích sẵn) và bấm thực hiện; mọi nội dung do AI gợi ý đều được gắn nhãn nhận diện AI và chỉ mang tính tham khảo để bạn kiểm tra, chỉnh sửa trước khi lưu (tuân thủ minh bạch AI theo Luật Trí tuệ nhân tạo 134/2025/QH15 và Nghị định 142/2026/NĐ-CP). Bạn có thể thu hồi đồng ý AI bất cứ lúc nào ngay trong màn hình quét hoặc trong Cài đặt.',
      'Không bán, không cho thuê, không dùng email cho quảng cáo. Ứng dụng không chạy quảng cáo hay công cụ đo lường hành vi.',
    ],
    bodyEn: [
      'Authenticating your sign-in details and protecting your account.',
      'Syncing your profile, meal plan, shopping list, nutrition log and custom recipes across devices after you sign in.',
      'Reviewing chef/restaurant verification applications. The application is not used for any other purpose.',
      'Showing the approved restaurant page publicly with the restaurant name, representative name and the details you choose to publish; phone number and date of birth are never shown publicly.',
      'Calculating calorie/nutrition needs and showing your food log on your device.',
      'AI photo estimation (multi-dish meals, fridge ingredients, receipts) and AI kitchen assistant: AI features send data only after you explicitly tick a non-preselected consent box and submit; all AI outputs are clearly labeled as AI-assisted estimates for your review before saving (under Law on Artificial Intelligence 134/2025/QH15 and Decree 142/2026/ND-CP). You can revoke AI consent anytime in the scanner or Settings.',
      'We do not sell, rent or use your email for advertising. The app runs no ads or behavioral analytics.',
    ],
  },
  {
    id: 'security',
    titleVi: '4. Cách bảo vệ dữ liệu',
    titleEn: '4. How data is protected',
    bodyVi: [
      'Kết nối giữa trình duyệt của bạn và hệ thống luôn được mã hóa an toàn.',
      'Mỗi tài khoản có quyền truy cập riêng biệt; chỉ tài khoản đã đăng nhập mới đọc hoặc chỉnh sửa được dữ liệu của chính mình.',
      'Mật khẩu được mã hóa một chiều; quyền quản trị được xác thực riêng biệt.',
      'Dữ liệu lưu trên trình duyệt của thiết bị không được mã hóa bổ sung. Ai mở được thiết bị đã đăng nhập có thể xem dữ liệu; hãy khóa màn hình và đăng xuất khi dùng máy chung.',
    ],
    bodyEn: [
      'Connections between your browser and our service are encrypted.',
      'Each account has isolated access; only a signed-in account can read or update its own data.',
      'Passwords are one-way encrypted; admin permissions are verified separately.',
      'Data saved in the browser on your device is not additionally encrypted. Anyone who can unlock your signed-in device can view it; lock the screen and sign out on shared devices.',
    ],
  },
  {
    id: 'retention',
    titleVi: '5. Thời hạn lưu và cơ chế xóa',
    titleEn: '5. Retention and deletion',
    bodyVi: [
      'Dữ liệu được lưu cho đến khi bạn xóa tài khoản hoặc yêu cầu xóa.',
      'Nút "Xóa tài khoản & dữ liệu đám mây" trong Cài đặt → Dữ liệu & Đồng bộ xóa ngay tài khoản đăng nhập và toàn bộ dữ liệu đồng bộ; thao tác không thể hoàn tác.',
      'Đăng xuất chỉ ngừng đồng bộ trên thiết bị, không xóa dữ liệu đã lưu trên tài khoản của bạn.',
      'Hồ sơ xác minh lưu trên thiết bị cho đến khi bạn rút hồ sơ, hủy xác minh trong Trang cá nhân hoặc xóa nhóm dữ liệu Hồ sơ & cộng đồng; thao tác xóa có hiệu lực ngay.',
      'Yêu cầu xóa gửi qua email được xử lý trong 20 ngày, tối đa 30 ngày nếu hồ sơ phức tạp, theo Nghị định 356/2025/NĐ-CP.',
    ],
    bodyEn: [
      'Data is kept until you delete your account or request erasure.',
      'The "Delete account & cloud data" button under Settings → Data & Sync immediately deletes your login account and all synced data; this cannot be undone.',
      'Signing out only stops syncing on the device; it does not delete data already saved to your account.',
      'Verification applications stay on the device until you withdraw the application, cancel verification in your profile, or delete the Profile & community data group; deletion takes effect immediately.',
      'Erasure requests sent by email are handled within 20 days, up to 30 days for complex cases, per Decree 356/2025/ND-CP.',
    ],
  },
  {
    id: 'third-party',
    titleVi: '6. Đối tác cung cấp dịch vụ và lưu trữ',
    titleEn: '6. Service partners and storage',
    bodyVi: [
      `Supabase (hệ thống xác thực, cơ sở dữ liệu đồng bộ và kho công thức): đặt tại ${HOSTING_REGION}.`,
      'Netlify (hạ tầng lưu trữ web tĩnh và hàm serverless xử lý trung gian): tiếp nhận yêu cầu nhập công thức từ liên kết và chuyển tiếp ảnh món ăn sau khi bạn đồng ý.',
      'Google Gemini API (phân tích ảnh món ăn, tủ lạnh, hóa đơn bằng AI): chỉ nhận ảnh đã thu nhỏ và gỡ EXIF/GPS khi bạn chủ động tích ô đồng ý riêng; không kèm email, tên hay hồ sơ sức khỏe và không lưu ảnh sau khi trả kết quả.',
      'Open Food Facts và các thư viện ẩm thực công khai (TheMealDB, nguồn công thức mở): chỉ nhận từ khóa/mã vạch hoặc yêu cầu tải nội dung công khai, không kèm thông tin cá nhân.',
      'Khi bạn đồng ý trong khung chat, Netlify xác thực tài khoản và kiểm tra hạn mức qua Supabase rồi chuyển câu hỏi tới TPhase trên Render. TPhase không nhận kèm mã tài khoản, email hay hồ sơ sức khỏe và không lưu hội thoại. Tránh nhập thông tin cá nhân trong câu hỏi.',
      'Không có dịch vụ quảng cáo, không có công cụ phân tích hành vi.',
      'Việc lưu trữ và xử lý dữ liệu qua các nhà cung cấp ngoài lãnh thổ Việt Nam thực hiện theo quy định tại Điều 20 Luật 91/2025/QH15.',
    ],
    bodyEn: [
      `Supabase (authentication, sync database and recipe catalog): hosted in ${HOSTING_REGION}.`,
      'Netlify (web hosting and serverless proxy functions): handles recipe URL imports and forwards dish photos only after your consent.',
      'Google Gemini API (AI dish, fridge and receipt photo analysis): receives resized EXIF/GPS-stripped photos only when you explicitly tick the separate consent box; no email, name or health profile is attached and photos are not retained.',
      'Open Food Facts and public culinary libraries (TheMealDB, open recipe feeds): receive only search keywords, barcode digits or public content requests without personal details.',
      'With your chat consent, Netlify checks your account and quota through Supabase and forwards the question to TPhase on Render. No account ID, email or health profile is attached. TPhase does not store chat history. Avoid personal details in questions.',
      'No advertising services and no behavioral analytics are used.',
      'Storing and processing data via providers outside Vietnam follows Article 20 of Law 91/2025/QH15.',
    ],
  },
  {
    id: 'cookies',
    titleVi: '7. Bộ nhớ trình duyệt',
    titleEn: '7. Browser storage',
    bodyVi: [
      'Không dùng cookie quảng cáo hay cookie theo dõi.',
      'Trình duyệt chỉ lưu thông tin phiên đăng nhập, tùy chọn giao diện (ngôn ngữ, sáng/tối), thực đơn, danh sách đi chợ và các công thức bạn tạo để ứng dụng hoạt động mượt mà ngay cả khi ngoại tuyến.',
      'Ảnh chụp dùng cho phân tích calo chỉ giữ tạm trong lúc tab đang mở và tự mất khi bạn đóng hoặc tải lại trang.',
      'Bạn có thể xóa toàn bộ dữ liệu trên thiết bị bất cứ lúc nào tại Cài đặt → Dữ liệu → Xóa dữ liệu theo nhóm.',
    ],
    bodyEn: [
      'No advertising or tracking cookies are used.',
      'Your browser only stores your sign-in session, display preferences (language, light/dark theme), meal plans, shopping list and custom recipes so the app works smoothly even offline.',
      'A photo used for calorie analysis stays in temporary memory only while the page is open and disappears when you close or reload the page.',
      'You can clear device data anytime via Settings → Data → Delete data by group.',
    ],
  },
  {
    id: 'rights',
    titleVi: '8. Quyền của bạn',
    titleEn: '8. Your rights',
    bodyVi: [
      'Được biết, được truy cập và chỉnh sửa: xem hồ sơ trong ứng dụng, sửa trực tiếp hoặc liên hệ đầu mối.',
      'Được xóa: dùng nút xóa tài khoản trong ứng dụng hoặc gửi email.',
      'Rút đồng ý bằng phương thức điện tử: bạn có thể tắt từng mục đích xử lý (như hồ sơ sức khỏe nhạy cảm, gửi ảnh AI) hoặc bấm "Rút toàn bộ đồng ý" ngay trong Trung tâm Quyền Dữ liệu ở phía trên chính sách này, hoặc đăng xuất để ngừng đồng bộ. Việc rút đồng ý không làm mất khả năng dùng các tính năng ngoại tuyến trên thiết bị.',
      'Sao lưu và nhận bản sao dữ liệu: tải toàn bộ dữ liệu trên thiết bị dưới dạng tệp JSON và tải biên nhận bằng chứng đồng ý bất cứ lúc nào.',
      'Rút đồng ý hồ sơ xác minh: nút Rút hồ sơ (khi đang chờ duyệt) hoặc Hủy xác minh (khi đã duyệt) trong Trang cá nhân xóa ngay hồ sơ và huy hiệu.',
      'Hạn chế xử lý hoặc phản đối: gửi email tới đầu mối liên hệ.',
      'Khiếu nại: gửi email tới đầu mối liên hệ; bạn cũng có quyền khiếu nại tới cơ quan quản lý về bảo vệ dữ liệu cá nhân.',
      'Thời hạn phản hồi: xác nhận trong 2 ngày làm việc; cung cấp/xem/chỉnh sửa trong 10 ngày (15 ngày nếu cần xác minh thêm); rút đồng ý/hạn chế/phản đối trong 15 ngày (20 ngày); xóa trong 20 ngày (30 ngày). Có thể gia hạn một lần theo luật và sẽ thông báo lý do.',
    ],
    bodyEn: [
      'To know, access and rectify: view your profile in the app, edit it directly or contact us.',
      'To erasure: use the in-app account deletion button or email us.',
      'Electronic consent withdrawal: you can revoke individual processing purposes (such as sensitive health profile or AI photo analysis) or click "Withdraw all consents" right in the Data Rights Center at the top of this policy, or sign out to stop syncing. Withdrawal does not block offline on-device features.',
      'Data export and consent proof: download all on-device data as JSON and export your timestamped consent receipt anytime.',
      'To withdraw verification consent: the Withdraw application button (while pending) or Cancel verification button (when approved) in your profile deletes the record and badge immediately.',
      'To restrict or object: email our privacy contact.',
      'To complain: email our privacy contact; you may also complain to the competent personal-data authority.',
      'Response times: acknowledgement within 2 business days; access/rectification within 10 days (15 if further review is needed); consent withdrawal/restriction/objection within 15 days (20); erasure within 20 days (30). One extension is allowed by law with a stated reason.',
    ],
  },
  {
    id: 'contact',
    titleVi: '9. Liên hệ và cập nhật',
    titleEn: '9. Contact and updates',
    bodyVi: [
      IS_LEGAL_OWNER_CONFIGURED ? `Mọi câu hỏi, yêu cầu hoặc khiếu nại: ${PRIVACY_CONTACT}.` : 'Chưa cấu hình thông tin liên hệ của đơn vị chủ quản.',
      `Ngày cập nhật: ${PRIVACY_UPDATED} · Phiên bản ${PRIVACY_VERSION}.`,
      'Khi nội dung đồng ý thay đổi đáng kể, ứng dụng sẽ thông báo để bạn xác nhận lại trước khi tiếp tục đồng bộ.',
    ],
    bodyEn: [
      IS_LEGAL_OWNER_CONFIGURED ? `Questions, requests or complaints: ${PRIVACY_CONTACT}.` : 'Controller contact details have not been configured.',
      `Last updated: ${PRIVACY_UPDATED} · Version ${PRIVACY_VERSION}.`,
      'If this consent content changes materially, the app will ask you to confirm again before syncing continues.',
    ],
  },
];

/**
 * Danh mục khóa lưu trữ nội bộ phục vụ kiểm toán tuân thủ (npm run check:legal).
 * Không hiển thị trực tiếp tên khóa kỹ thuật trên giao diện người dùng.
 */
export const STORAGE_KEY_REGISTRY = {
  sessionAndAuth: [
    'bepviet_auth_session_v1',
    'bepviet_local_credentials_v1',
    'bepviet_password_changed_v1',
    'bepviet_consent_v1',
    'bepviet_cloud_meta_v1',
  ],
  profileAndCommunity: [
    'bepviet_user_v1',
    'bepviet_user_profiles_v1',
    'bepviet_account_consent_v1',
    'bepviet_system_users_v1',
    'bepviet_system_users_version_v1',
    'bepviet_verifications_v1',
    'bepviet_friends_v1',
    'bepviet_messages_v1',
    'bepviet_chat_groups_v1',
    'bepviet_submissions_v1',
    'bepviet_seen_submission_verdicts_v1',
    'bepviet_post_comments_v1',
    'bepviet_post_reports_v1',
  ],
  recipesAndNutrition: [
    'bepviet_custom_recipes_v1',
    'bepviet_world_recipes_v1',
    'bepviet_repaired_dish_images_v1',
    'bepviet_dish_sync_v1',
    'bepviet_downloaded_recipes',
    'bepviet_meal_plan_v1',
    'bepviet_weekly_meal_plan_v1',
    'bepviet_food_catalog_v1',
    'bepviet_food_log_v1',
    'bepviet_wellness_log_v1',
    'bepviet_quick_meals_v1',
    'bepviet_ai_vision_consent_v1',
  ],
  dailyAndPreferences: [
    'bepviet_shopping_list_v1',
    'bepviet_pantry_v1',
    'bepviet_kitchen_finance_v1',
    'bepviet_kitchen_memories_v1:',
    'bepviet_family_kitchen_v1',
    'bepviet_guest_kitchen_v1',
    'bepviet_onboarding_done_v1',
    'bepviet_kitchen_timers_v1',
    'bepviet_reminders_v1',
    'bepviet_water_reminder_next_at_v1',
    'bepviet_web_push_v1',
    'bepviet_lang_v1',
    'bepviet_theme_v1',
    'bepviet_prefs_v1',
    'bepviet_active_tab_v1',
    'bepviet_chatbot_pos_v1',
    'bepviet_chatbot_custom_kb_v1',
    'bepviet_chatbot_history_persisted_v1',
    'bepviet_tphase_uid_v1',
    'bepviet_ai_chat_consent_v1',
  ],
} as const;
