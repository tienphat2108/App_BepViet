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
      'Mục "Nhắc uống nước mỗi 2 giờ" hoạt động hoàn toàn độc lập trong Cài đặt > Thông báo. Khi bật lên, ứng dụng lên lịch nhắc mỗi 2 giờ khi đang hoạt động, hiển thị giờ nhắc kế tiếp và cho phép bạn bấm Gửi thử ngay.',
    answerEn:
      'The "Water reminder every 2 hours" toggle runs independently inside Settings > Notifications. Once turned on, it schedules reminders every 2 hours while active and shows your next scheduled reminder.',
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
      'Mở Thử thách để xem nhiệm vụ và điểm XP. Với ảnh thành phẩm, hãy chờ duyệt trước khi kiểm tra điểm trên bảng xếp hạng. Nếu là đầu bếp hoặc chủ quán ăn, bạn có thể gửi hồ sơ xác minh tích xanh ngay trên Trang cá nhân.',
    answerEn:
      'Open Challenges to review tasks and XP. For dish photos, wait for approval before checking the leaderboard. Chefs and restaurants can apply for a verified badge from their Profile page.',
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
      'Xem Chính sách riêng tư để biết cách xử lý dữ liệu. Tại Cài đặt → Tài khoản, số điện thoại và ngày sinh có lựa chọn đồng ý riêng.',
    answerEn:
      'See the Privacy Policy for details. Phone and birth date have separate choices in Settings → Account.',
    action: { type: 'open_privacy', labelVi: 'Xem Chính sách riêng tư', labelEn: 'View Privacy Policy' },
  },
];

export const APP_GUIDES: ChatbotKnowledgeEntry[] = [
  {
    id: 'sys-guide-atlas', topic: 'recipes',
    keywords: ['bản đồ món', 'hộ chiếu ẩm thực', 'bản đồ ẩm thực', 'food passport'],
    answerVi: 'Khám Phá → Bản đồ món. Lọc châu lục, nhập tên nước hoặc món rồi chọn quốc gia để xem công thức.',
    answerEn: 'Discover → Food map. Filter by continent, search by dish or country and select a country.',
    action: { type: 'navigate', tab: 'discover', labelVi: 'Mở Khám Phá', labelEn: 'Open section' },
  },
  {
    id: 'sys-guide-filters', topic: 'recipes',
    keywords: ['bộ lọc công thức', 'bộ lọc và quốc gia', 'bộ lọc quốc gia', 'lọc theo calo', 'lọc theo thời gian', 'recipe filters'],
    answerVi: 'Khám Phá → Bộ lọc & Quốc gia. Kéo thanh Thời gian hoặc Calo. Nếu ít kết quả, kiểm tra vùng miền và các nguyên liệu đang loại trừ.',
    answerEn: 'Discover → Filters & Countries. Adjust time or calories and check region and ingredient exclusions.',
    action: { type: 'navigate', tab: 'discover', labelVi: 'Mở Khám Phá', labelEn: 'Open section' },
  },
  {
    id: 'sys-guide-book', topic: 'recipes',
    keywords: ['thêm công thức', 'nhập công thức từ', 'thư mục công thức', 'công thức riêng tư', 'sổ tay công thức', 'import recipe', 'add recipe'],
    answerVi: 'Sổ tay → Thêm công thức. Điền tên, nguyên liệu và các bước. Kiểm tra quyền hiển thị trước khi lưu. Chọn Riêng tư nếu chỉ muốn lưu cho mình.',
    answerEn: 'My Recipes → Add recipe. Enter name, ingredients and steps. Check visibility and choose Private for personal use.',
    action: { type: 'navigate', tab: 'my-recipes', labelVi: 'Mở Sổ tay', labelEn: 'Open section' },
  },
  {
    id: 'sys-guide-batch', topic: 'menu',
    keywords: ['cơm hộp 5 ngày', 'lịch nấu gộp', 'batch prep', 'lịch nấu chủ nhật'],
    answerVi: 'Thực Đơn Hôm Nay → Cơm Hộp 5 Ngày. Chọn số ngày và các món rồi mở Lịch nấu gộp Chủ Nhật để xem thứ tự chuẩn bị.',
    answerEn: 'Daily Menu → 5-day lunch boxes. Choose days and dishes, then open the Sunday prep schedule.',
    action: { type: 'navigate', tab: 'daily-menu', labelVi: 'Mở Thực Đơn Hôm Nay', labelEn: 'Open section' },
  },
  {
    id: 'sys-guide-week', topic: 'menu',
    keywords: ['thực đơn cả tuần', 'gom cả tuần', 'weekly menu'],
    answerVi: 'Thực Đơn → Thực Đơn Cả Tuần. Kiểm tra món từng ngày và nguyên liệu gộp trước khi thêm vào Đi chợ.',
    answerEn: 'Menu → Weekly Menu. Review daily dishes and combined ingredients before adding to Shopping.',
    action: { type: 'navigate', tab: 'daily-menu', labelVi: 'Mở Thực Đơn', labelEn: 'Open section' },
  },
  {
    id: 'sys-guide-family', topic: 'recipes',
    keywords: ['hồ sơ bếp', 'thiết lập bếp', 'lọc dị ứng', 'kitchen profile'],
    answerVi: 'Khám Phá → Thiết lập bếp. Chọn số người, ngân sách và dị ứng rồi lưu. Luôn kiểm tra nguyên liệu và nhãn sản phẩm vì bộ lọc có thể bỏ sót.',
    answerEn: 'Discover → Kitchen setup. Save household size, budget and allergies. Always check ingredients and labels as filters can miss allergens.',
    action: { type: 'navigate', tab: 'discover', labelVi: 'Mở Khám Phá', labelEn: 'Open section' },
  },
  {
    id: 'sys-guide-group', topic: 'community',
    keywords: ['thêm thành viên', 'tạo nhóm trò chuyện', 'nhóm chat', 'add group member', 'create chat group'],
    answerVi: 'Tin Nhắn → chọn nhóm → Thêm thành viên. Gõ tên rồi chọn tài khoản trong kết quả trên thiết bị này. Nhập tên thôi chưa thêm được người.',
    answerEn: 'Messages → choose group → Add member. Search by name and select an account known on this device. Typing a name alone does not add anyone.',
    action: { type: 'navigate', tab: 'messages', labelVi: 'Mở Tin Nhắn', labelEn: 'Open section' },
  },
  {
    id: 'sys-guide-chef', topic: 'account',
    keywords: ['hồ sơ đầu bếp', 'xác minh đầu bếp', 'xác minh và gói tháng', 'chef verification'],
    answerVi: 'Trang cá nhân → Xác minh & gói tháng → Đăng ký → Đầu bếp xác minh. Điền hồ sơ, kiểm tra thông tin rồi tự chọn Gửi hồ sơ.',
    answerEn: 'Profile → Verification & plans → Register → Verified chef. Complete and review the form before choosing Submit application.',
    action: { type: 'navigate', tab: 'profile', labelVi: 'Mở Trang cá nhân', labelEn: 'Open section' },
  },
  {
    id: 'sys-guide-post', topic: 'community',
    keywords: ['viết bài cộng đồng', 'đăng bài cộng đồng', 'viết bài ở đâu', 'community post'],
    answerVi: 'Cộng đồng → Viết bài. Nhập nội dung, chọn trạng thái nếu muốn và kiểm tra thông tin trước khi đăng.',
    answerEn: 'Community → Write post. Add text, optionally choose a mood and review before posting.',
    action: { type: 'navigate', tab: 'community', labelVi: 'Mở Cộng đồng', labelEn: 'Open section' },
  },
  {
    id: 'sys-guide-data', topic: 'settings',
    keywords: ['sao lưu dữ liệu', 'khôi phục dữ liệu', 'ảnh ngoại tuyến', 'tải ảnh món', 'data backup', 'offline photos'],
    answerVi: 'Cài đặt → Dữ liệu. Chọn tải ảnh để xem ngoại tuyến hoặc sao lưu. Kiểm tra nội dung bản sao trước khi khôi phục.',
    answerEn: 'Settings → Data. Download offline photos or make a backup. Check its contents before restoring.',
    action: { type: 'settings', section: 'data', labelVi: 'Mở Cài đặt', labelEn: 'Open section' },
  },
  {
    id: 'sys-guide-consent', topic: 'settings',
    keywords: ['rút lại đồng ý', 'rút đồng ý', 'lưu ngày sinh', 'lưu số điện thoại', 'withdraw consent'],
    answerVi: 'Cài đặt → Tài khoản. Đọc mục đích từng trường, chỉ tích nếu đồng ý rồi nhập và lưu. Có thể rút lại riêng từng trường. Nếu thiếu thông tin bên kiểm soát, nhập mới bị khóa.',
    answerEn: 'Settings → Account. Read each purpose and opt in separately before entering and saving. Withdraw per field. Missing controller details block new entries.',
    action: { type: 'settings', section: 'account', labelVi: 'Mở Cài đặt', labelEn: 'Open section' },
  },
  {
    id: 'sys-guide-switch', topic: 'settings',
    keywords: ['trợ lý bật tắt', 'trợ lý đổi cài đặt', 'assistant settings'],
    answerVi: 'Bạn có thể yêu cầu bật hoặc tắt nhắc uống nước mỗi 2 giờ, nhắc nấu ăn, âm thanh, tương phản cao, giảm chuyển động, thông báo cộng đồng hoặc tin tức. Trả lời Có để xác nhận hoặc Không để hủy.',
    answerEn: 'Request water or cooking reminders, sound, high contrast, reduced motion, community or news notifications. Confirm with Yes or cancel with No.',
    action: { type: 'settings', section: 'notifications', labelVi: 'Mở Cài đặt', labelEn: 'Open section' },
  },
];
