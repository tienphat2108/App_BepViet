import type { SettingsSectionId } from '../components/SettingsModal';

export type ChatbotTopic =
  | 'overview'
  | 'recipes'
  | 'menu'
  | 'nutrition'
  | 'shopping'
  | 'community'
  | 'account'
  | 'settings'
  | 'gamification'
  | 'privacy';

export type ChatbotAction =
  | { type: 'navigate'; tab: string; labelVi: string; labelEn: string }
  | { type: 'settings'; section?: SettingsSectionId; labelVi: string; labelEn: string }
  | { type: 'open_case'; labelVi: string; labelEn: string }
  | { type: 'open_privacy'; labelVi: string; labelEn: string }
  | { type: 'open_recipe'; recipeId: string; labelVi: string; labelEn: string }
  | { type: 'add_water'; amountMl: number; labelVi: string; labelEn: string }
  | { type: 'open_onboarding'; labelVi: string; labelEn: string };

export interface ChatbotKnowledgeEntry {
  id: string;
  topic: ChatbotTopic;
  /** Các từ khóa / cụm từ đã viết thường không dấu để khớp câu hỏi người dùng. */
  keywords: string[];
  answerVi: string;
  answerEn: string;
  action?: ChatbotAction;
}

export interface ChatbotQuickPrompt {
  id: string;
  vi: string;
  en: string;
}

export const CHATBOT_QUICK_PROMPTS: ChatbotQuickPrompt[] = [
  { id: 'overview', vi: 'Bếp Việt có những tính năng nào?', en: 'What can Bếp Việt do?' },
  { id: 'nutrition', vi: 'Cách tính calo & tra cứu thực phẩm?', en: 'How to track daily calories?' },
  { id: 'account', vi: 'Đổi tên, số điện thoại ở đâu?', en: 'Where to update name & phone?' },
  { id: 'water', vi: 'Bật nhắc uống nước mỗi 2 giờ?', en: 'How to enable 2h water reminders?' },
];

/**
 * Kho tri thức nền của Trợ lý Bếp Việt.
 * Cấu trúc mảng phẳng, tách biệt theo chủ đề để dễ dàng bổ sung hoặc nạp dữ liệu huấn luyện mới về sau.
 */
export const CHATBOT_KNOWLEDGE: ChatbotKnowledgeEntry[] = [
  {
    id: 'sys-overview',
    topic: 'overview',
    keywords: [
      'bep viet la gi',
      'he thong nay la gi',
      'co tinh nang nao',
      'tinh nang noi bat',
      'lam duoc gi',
      'huong dan su dung',
      'gioi thieu',
      'what can',
      'features',
      'help',
    ],
    answerVi:
      'Bếp Việt là cẩm nang nấu ăn và dinh dưỡng gia đình gồm 6 nhóm tiện ích chính:\n' +
      '• Khám phá: công thức món Việt 3 miền & thế giới, lọc theo vùng miền, thời gian, calo.\n' +
      '• Thực đơn ngày: gợi ý sẵn bữa Sáng - Trưa - Tối cân bằng.\n' +
      '• Dinh dưỡng: tính BMI/TDEE, tra cứu thực phẩm thật và ghi nhật ký calo.\n' +
      '• Đi chợ & Tủ lạnh ảo: tự gom nguyên liệu cần mua và theo dõi hạn dùng.\n' +
      '• Cộng đồng & Nhắn tin: chia sẻ món ngon, kết bạn và trò chuyện riêng.\n' +
      '• Cài đặt cá nhân: đổi tên, số điện thoại, mật khẩu, nhắc uống nước mỗi 2 giờ và giao diện Sáng/Tối.',
    answerEn:
      'Bếp Việt is a home-cooking and family nutrition guide with 6 main areas:\n' +
      '• Discover: Vietnamese and world recipes with region, time, and calorie filters.\n' +
      '• Daily Menu: balanced Breakfast, Lunch, and Dinner plans.\n' +
      '• Nutrition: BMI/TDEE calculator, real food lookup, and daily calorie log.\n' +
      '• Shopping & Virtual Fridge: grouped grocery lists and expiry tracking.\n' +
      '• Community & Messages: share dishes, add friends, and chat directly.\n' +
      '• Settings: profile info, password security, 2-hour water reminders, and display themes.',
    action: { type: 'navigate', tab: 'discover', labelVi: 'Khám phá ngay', labelEn: 'Open Discover' },
  },
  {
    id: 'sys-lucky-dish',
    topic: 'recipes',
    keywords: [
      'hom nay an gi',
      'goi y mon',
      'an gi hom nay',
      'ngau nhien',
      'quay ruong',
      'chon mon nhanh',
      'what to eat',
      'random dish',
      'suggest a meal',
    ],
    answerVi:
      'Nếu bạn đang phân vân chưa biết nấu gì, hãy dùng tính năng "Hôm Nay Ăn Gì?" để hệ thống gợi ý ngẫu nhiên một món ngon kèm công thức đầy đủ, hoặc xem sẵn mâm cơm 3 bữa ở mục Thực đơn.',
    answerEn:
      'Not sure what to cook? Try "What to Eat Today?" for a random dish suggestion with full instructions, or open the Daily Menu for a ready 3-meal plan.',
    action: { type: 'open_case', labelVi: 'Mở gợi ý ngẫu nhiên', labelEn: 'Open random picker' },
  },
  {
    id: 'sys-daily-menu',
    topic: 'menu',
    keywords: [
      'thuc don',
      'mam com',
      'bua sang',
      'bua trua',
      'bua toi',
      'len lich an',
      'giam can',
      'combo an',
      'daily menu',
      'meal plan',
    ],
    answerVi:
      'Mục Thực đơn tự động phối sẵn mâm cơm Sáng - Trưa (mặn, canh, xào) - Tối cùng tổng calo ước tính. Bạn có thể đổi ngẫu nhiên toàn bộ thực đơn, chọn combo theo mục tiêu sức khỏe và thêm toàn bộ nguyên liệu vào danh sách đi chợ chỉ bằng một chạm.',
    answerEn:
      'Daily Menu prepares a full Breakfast, Lunch, and Dinner plan with estimated calories. You can shuffle dishes, pick balanced combos, and send every ingredient straight to your shopping list.',
    action: { type: 'navigate', tab: 'daily-menu', labelVi: 'Xem Thực đơn', labelEn: 'Open Daily Menu' },
  },
  {
    id: 'sys-nutrition',
    topic: 'nutrition',
    keywords: [
      'calo',
      'calorie',
      'bmi',
      'tdee',
      'dinh duong',
      'tra cuu thuc pham',
      'nhat ky an uong',
      'chup anh mon',
      'tang can',
      'giu can',
      'macro',
      'dam bot beo',
      'nutrition',
    ],
    answerVi:
      'Trong mục Dinh dưỡng, bạn nhập chiều cao, cân nặng, tuổi và mức vận động để hệ thống tính BMI, BMR, TDEE và lượng calo mục tiêu mỗi ngày. Ngay bên dưới là Nhật ký ăn uống cho phép tra cứu món Việt, thực phẩm đóng gói hoặc chụp ảnh món để tính calo tự động.',
    answerEn:
      'In Nutrition, enter your height, weight, age, and activity level to calculate BMI, TDEE, and daily calorie targets. Below it, use the food log to look up Vietnamese dishes, packaged products, or photograph a meal.',
    action: { type: 'navigate', tab: 'nutrition', labelVi: 'Mở mục Dinh dưỡng', labelEn: 'Open Nutrition' },
  },
  {
    id: 'sys-shopping-pantry',
    topic: 'shopping',
    keywords: [
      'di cho',
      'tu lanh',
      'nguyen lieu',
      'mua sam',
      'het han',
      'canh bao han dung',
      'shopping',
      'grocery',
      'pantry',
      'fridge',
    ],
    answerVi:
      'Mục Đi chợ gom tất cả nguyên liệu từ các món bạn chọn theo từng quầy (rau củ, thịt, hải sản, gia vị...). Sau khi mua xong, bạn chuyển nhanh sang Tủ lạnh ảo để theo dõi hạn sử dụng và lọc các món nấu được từ nguyên liệu sẵn có trong nhà.',
    answerEn:
      'Shopping groups ingredients by aisle from any recipe you pick. Once purchased, move them into your Virtual Fridge to track expiry dates and filter recipes you can cook right away.',
    action: { type: 'navigate', tab: 'shopping', labelVi: 'Mở Đi chợ & Tủ lạnh', labelEn: 'Open Shopping' },
  },
  {
    id: 'sys-cooking-mode',
    topic: 'recipes',
    keywords: [
      'che do nau',
      'nau tung buoc',
      'hen gio nau',
      'giu sang man hinh',
      'so tay',
      'cong thuc cua toi',
      'tao mon',
      'dang cong thuc',
      'cooking mode',
      'my recipes',
    ],
    answerVi:
      'Khi mở bất kỳ công thức nào, bấm "Bắt đầu nấu" để dùng Chế độ nấu từng bước có chữ lớn dễ đọc, đồng hồ đếm ngược và nút giữ sáng màn hình. Các món bạn tự tạo hoặc lưu ngoại tuyến đều nằm gọn trong Sổ tay.',
    answerEn:
      'Open any recipe and tap "Start Cooking" for large step-by-step instructions, built-in timers, and a keep-screen-awake toggle. Your own recipes and offline dishes live in My Recipes.',
    action: { type: 'navigate', tab: 'my-recipes', labelVi: 'Mở Sổ tay', labelEn: 'Open My Recipes' },
  },
  {
    id: 'sys-community-chat',
    topic: 'community',
    keywords: [
      'cong dong',
      'ket ban',
      'ban be',
      'nhan tin',
      'tro chuyen',
      'binh luan',
      'chia se bai',
      'community',
      'friends',
      'messages',
    ],
    answerVi:
      'Ở mục Cộng đồng, bạn có thể xem món ăn thành viên chia sẻ, thả tim, bình luận hoặc chia sẻ lại về Trang cá nhân. Khi hai người đã kết bạn, các bạn có thể nhắn tin riêng với nhau ngay trong mục Tin nhắn.',
    answerEn:
      'In Community, explore shared dishes, like, comment, or repost to your page. Once two members are friends, you can chat privately in Messages.',
    action: { type: 'navigate', tab: 'community', labelVi: 'Mở Cộng đồng', labelEn: 'Open Community' },
  },
  {
    id: 'sys-account-profile',
    topic: 'account',
    keywords: [
      'doi ten',
      'so dien thoai',
      'sdt',
      'ngay sinh',
      'doi mat khau',
      'mat khau',
      'anh dai dien',
      'avatar',
      'thong tin ca nhan',
      'ho so',
      'tai khoan',
      'change name',
      'phone',
      'password',
      'account',
    ],
    answerVi:
      'Bạn có thể đổi tên hiển thị, thêm số điện thoại, ngày sinh, khu vực, ảnh đại diện và đổi mật khẩu trong phần Cài đặt > Tài khoản. Mật khẩu yêu cầu tối thiểu 8 ký tự gồm chữ cái, chữ số và ký tự đặc biệt, kèm nhắc đổi định kỳ mỗi 1 hoặc 2 tháng.',
    answerEn:
      'Update your display name, phone number, birth date, city, avatar, and password inside Settings > Account. Passwords require at least 8 characters with letters, numbers, and a special character, with a 1- or 2-month rotation reminder.',
    action: { type: 'settings', section: 'account', labelVi: 'Mở Cài đặt Tài khoản', labelEn: 'Open Account Settings' },
  },
  {
    id: 'sys-water-reminder',
    topic: 'settings',
    keywords: [
      'uong nuoc',
      'nhac uong nuoc',
      '2 tieng',
      '2 gio',
      'thong bao',
      'nhac gio nau',
      'gio yen lang',
      'water reminder',
      'notifications',
    ],
    answerVi:
      'Mục "Nhắc uống nước mỗi 2 giờ" hoạt động hoàn toàn độc lập trong Cài đặt > Thông báo. Khi bật lên, hệ thống sẽ tự động gửi thông báo cứ đúng mỗi 2 tiếng, hiển thị giờ nhắc kế tiếp và cho phép bạn bấm Gửi thử ngay.',
    answerEn:
      'The "Water reminder every 2 hours" toggle runs independently inside Settings > Notifications. Once turned on, it notifies you every 2 hours and shows your next scheduled reminder.',
    action: { type: 'settings', section: 'notifications', labelVi: 'Mở Cài đặt Thông báo', labelEn: 'Open Notification Settings' },
  },
  {
    id: 'sys-display-data',
    topic: 'settings',
    keywords: [
      'che do toi',
      'che do sang',
      'dark mode',
      'co chu',
      'ngon ngu',
      'tieng anh',
      'sao luu',
      'ngoai tuyen',
      'offline',
      'am thanh',
      'cai dat',
      'theme',
      'backup',
    ],
    answerVi:
      'Trong Cài đặt, bạn có thể đổi giao diện Sáng/Tối/Hệ thống, chỉnh cỡ chữ, độ tương phản cao, ngôn ngữ Việt/Anh ở tab Hiển thị; hoặc tải ảnh món xem ngoại tuyến, sao lưu và khôi phục dữ liệu ở tab Dữ liệu & Đồng bộ.',
    answerEn:
      'In Settings, switch Light/Dark/System themes, text size, contrast, and language under Display, or manage offline photos and backups under Data & Sync.',
    action: { type: 'settings', section: 'display', labelVi: 'Mở Cài đặt Hiển thị', labelEn: 'Open Display Settings' },
  },
  {
    id: 'sys-gamification',
    topic: 'gamification',
    keywords: [
      'xp',
      'thu thach',
      'huy hieu',
      'bang xep hang',
      'chuoi ngay',
      'tich xanh',
      'xac minh',
      'dau bep',
      'nha hang',
      'challenges',
      'badge',
      'verified',
    ],
    answerVi:
      'Khi nấu ăn, gửi ảnh xác nhận món hoặc ghi nhật ký dinh dưỡng, bạn nhận XP, giữ chuỗi ngày và mở khóa huy hiệu ở mục Thử thách. Nếu là đầu bếp hoặc chủ quán ăn, bạn có thể gửi hồ sơ xác minh tích xanh ngay trên Trang cá nhân.',
    answerEn:
      'Cooking dishes, submitting dish photos, and logging meals earn XP, streaks, and badges in Challenges. Chefs and restaurants can apply for a verified badge from their Profile page.',
    action: { type: 'navigate', tab: 'challenges', labelVi: 'Mở Thử thách', labelEn: 'Open Challenges' },
  },
  {
    id: 'sys-privacy',
    topic: 'privacy',
    keywords: [
      'rieng tu',
      'bao mat',
      'du lieu ca nhan',
      'chinh sach',
      'xoa du lieu',
      'privacy',
      'policy',
    ],
    answerVi:
      'Bếp Việt tôn trọng quyền riêng tư của bạn: số điện thoại và ngày sinh chỉ hiển thị với riêng bạn, và bạn có thể xem chi tiết cách xử lý dữ liệu hoặc xóa dữ liệu bất kỳ lúc nào trong Chính sách riêng tư.',
    answerEn:
      'Bếp Việt keeps personal details such as your phone number and birth date private to you. You can review how data is handled anytime in our Privacy Policy.',
    action: { type: 'open_privacy', labelVi: 'Xem Chính sách riêng tư', labelEn: 'View Privacy Policy' },
  },
];
