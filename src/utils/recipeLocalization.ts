import { reviewMealDb } from './mealDbReview';
import { scaleAmount, scaledGrams } from './servings';
import { applyVietnameseReview } from './recipeVietnamese';
import { applyOssoBuco, isOssoBuco } from './ossoBuco';
import type { CookingStep, Ingredient, Language, Recipe, RecipeCategory } from '../types';
import { applyDinnerPartyPotRoast, isDinnerPartyPotRoast } from './dinnerPartyPotRoast';

/**
 * Bộ Việt hóa song ngữ tự động cho công thức nấu ăn từ mọi nguồn quốc tế.
 * - Khi người dùng dùng tiếng Việt: tự động hiển thị tên món, mô tả hấp dẫn,
 *   nguyên liệu, đơn vị đo và hướng dẫn nấu bằng tiếng Việt chuẩn mực.
 * - Khi người dùng chuyển sang tiếng Anh: tự động hiển thị đầy đủ bản tiếng Anh.
 */

const VIETNAMESE_DIACRITICS_RE =
  /[ăâđêôơưáàảãạắằẳẵặấầẩẫậéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/i;

const LEGACY_SYNC_DESC_RE =
  /(cập nhật tự động|cơ sở dữ liệu themealdb|nguyên liệu và hướng dẫn giữ nguyên bản|đồng bộ từ kho dữ liệu mở|food-recipes-json-file|ovi\/dummyjson|kodecocodes\/recipes|auto-imported from|imported from the open github|xem hướng dẫn chi tiết tại nguồn themealdb|món ăn mới vừa ra mắt trên thế giới từ|rất thích hợp để đổi vị cho bữa cơm nhà|công thức rõ ràng từng bước, hoàn thành trong khoảng|easy step-by-step instructions ready)/i;

export function hasVietnameseText(text: string | undefined | null): boolean {
  if (!text) return false;
  return VIETNAMESE_DIACRITICS_RE.test(text);
}

function normKey(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function capitalizeSentence(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

export function toVietnameseTitleCase(text: string): string {
  const trimmed = text.replace(/\s+/g, ' ').trim();
  if (!trimmed) return '';
  const lowercaseWords = new Set(['và', 'với', 'cùng', 'kèm', 'kiểu', 'từ', 'trong', 'theo', 'vị', 'nhân', 'sốt']);
  return trimmed
    .split(' ')
    .map((word, index) => {
      if (!word) return word;
      if (word === '&' || word === '-' || word === '/') return word;
      const lower = word.toLowerCase();
      if (index > 0 && lowercaseWords.has(lower)) return lower;
      if (word.startsWith('(') && word.length > 1) {
        return `(${word.charAt(1).toUpperCase()}${word.slice(2)}`;
      }
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

/** Từ điển ánh xạ tên món chính xác cho các món phổ biến từ TheMealDB, GitHub & ẩm thực thế giới. */
const EXACT_DISH_TITLE_MAP: Record<string, string> = {
  'tomato salad': 'Salad Cà Chua',
  // Món Việt trên TheMealDB / BBC / DummyJSON
  'vietnamese style caramel pork': 'Thịt Heo Kho Caramel Kiểu Việt',
  'vietnamese grilled pork bun thit nuong': 'Bún Thịt Nướng Kiểu Việt',
  'vietnamese fresh spring rolls': 'Gỏi Cuốn Tươi Kiểu Việt',
  'vietnamese prawn spiralized rolls': 'Gỏi Cuốn Tôm Bào Sợi Kiểu Việt',
  'prawn spiralized rolls': 'Gỏi Cuốn Tôm Bào Sợi',
  'bang bang prawn salad': 'Gỏi Tôm Sốt Mè Cay',
  'barbecue pork buns': 'Bánh Bao Nhân Xá Xíu',
  'beef banh mi bowls with sriracha mayo carrot pickled cucumber': 'Cơm Tô Bò Bánh Mì Sốt Sriracha & Đồ Chua',
  'beef pho': 'Phở Bò Truyền Thống',
  'noodle bowl salad': 'Bún Trộn Rau Thơm Kiểu Việt',
  'prawn noodle salad with crispy shallots': 'Bún Trộn Tôm Hành Phi Giòn',
  'purple sprouting broccoli tempura with nuoc cham': 'Bông Cải Chiên Giòn Chấm Nước Mắm Chua Ngọt',
  'rice paper dumplings': 'Há Cảo Bánh Tráng Chiên Giòn',
  'salmon noodle soup': 'Bún Cá Hồi Nấu Thanh',
  'salmon noodle wraps': 'Gỏi Cuốn Cá Hồi Bún Tươi',
  'salt pepper squid': 'Mực Chiên Muối Tiêu',
  'sea bass with sizzled ginger chilli spring onions': 'Cá Chẽm Hấp Gừng Ớt Hành Lá',
  'steak vietnamese noodle salad': 'Bún Bò Áp Chảo Trộn Rau Thơm',
  'tangy carrot cabbage onion salad': 'Gỏi Cải Bắp Cà Rốt Chua Ngọt',
  'vietnamese lemongrass chicken': 'Gà Xào Sả Ớt Kiểu Việt',
  'shaking beef': 'Bò Lúc Lắc',
  'summer rolls': 'Gỏi Cuốn Tôm Thịt',

  // Danh mục DummyJSON & Quốc tế
  'classic margherita pizza': 'Pizza Margherita Cổ Điển',
  'italian margherita pizza': 'Pizza Margherita Kiểu Ý',
  'vegetarian stir fry': 'Rau Củ Xào Chay Thập Cẩm',
  'chocolate chip cookies': 'Bánh Quy Sô Cô La Chip',
  'chicken alfredo pasta': 'Mì Ý Gà Sốt Kem Alfredo',
  'chicken alfredo primavera': 'Mì Ý Gà Sốt Kem Rau Củ Primavera',
  'mango salsa chicken': 'Ức Gà Áp Chảo Sốt Xoài Salsa',
  'quinoa salad with avocado': 'Salad Hạt Diêm Mạch & Bơ Tươi',
  'tomato basil bruschetta': 'Bánh Mì Nướng Cà Chua Húng Quế Bruschetta',
  'beef and broccoli stir fry': 'Thịt Bò Xào Bông Cải Xanh',
  'caprese salad': 'Salad Cà Chua Phô Mai Caprese',
  'caprese bruschetta': 'Bánh Mì Nướng Phô Mai Cà Chua Caprese',
  'shrimp scampi pasta': 'Mì Ý Tôm Sốt Bơ Tỏi Scampi',
  'chicken biryani': 'Cơm Gà Nấu Gia Vị Biryani',
  'chicken karahi': 'Gà Xào Cà Chua Gia Vị Karahi',
  'aloo keema': 'Thịt Băm Nấu Khoai Tây Aloo Keema',
  'chapli kebabs': 'Thịt Nướng Gia Vị Chapli Kebab',
  'saag spinach with makki di roti': 'Cải Bó Xôi Nấu Saag & Bánh Ngô Roti',
  'japanese ramen soup': 'Mì Ramen Nước Dùng Kiểu Nhật',
  'moroccan chickpea tagine': 'Đậu Gà Hầm Nồi Đất Tagine Kiểu Maroc',
  'korean bibimbap': 'Cơm Trộn Hàn Quốc Bibimbap',
  'greek moussaka': 'Cà Tím Thịt Băm Đút Lò Moussaka Hy Lạp',
  'butter chicken murgh makhani': 'Cà Ri Gà Sốt Bơ Kiểu Ấn (Butter Chicken)',
  'thai green curry': 'Cà Ri Xanh Thái Lan',
  'mango lassi': 'Sinh Tố Xoài Sữa Chua Mango Lassi',
  'italian tiramisu': 'Bánh Tiramisu Kiểu Ý',
  'turkish kebabs': 'Thịt Xiên Nướng Kiểu Thổ Nhĩ Kỳ',
  'blueberry banana smoothie': 'Sinh Tố Việt Quất Chuối',
  'mexican street corn elote': 'Bắp Nướng Phô Mai Đường Phố Mexico (Elote)',
  'russian borscht': 'Súp Củ Dền Đỏ Borscht Kiểu Nga',
  'south indian masala dosa': 'Bánh Xèo Giòn Nam Ấn Masala Dosa',
  'lebanese falafel wrap': 'Bánh Cuộn Đậu Gà Chiên Falafel',
  'brazilian caipirinha': 'Thức Uống Chanh Đường Caipirinha Kiểu Brazil',
  'spanish patatas bravas': 'Khoai Tây Chiên Sốt Cay Tây Ban Nha',
  'air fryer patatas bravas': 'Khoai Tây Nồi Chiên Không Dầu Sốt Cay',
  'mediterranean quinoa salad': 'Salad Hạt Diêm Mạch Địa Trung Hải',
  'japanese matcha green tea ice cream': 'Kem Trà Xanh Matcha Nhật Bản',
  'brazilian chocolate brigadeiros': 'Kẹo Truffle Sô Cô La Brigadeiros Brazil',
  'mexican chicken enchiladas': 'Bánh Cuộn Gà Phô Mai Nướng Enchiladas',
  'chicken enchilada casserole': 'Gà Cuộn Sốt Cà Phô Mai Đút Lò Enchilada',
  'thai coconut shrimp curry': 'Cà Ri Tôm Nước Cốt Dừa Thái Lan',
  'greek spanakopita': 'Bánh Nướng Rau Bina Phô Mai Spanakopita',
  'moroccan couscous salad': 'Salad Hạt Couscous Kiểu Maroc',
  'classic mojito': 'Mojito Chanh Bạc Hà Cổ Điển',
  'teriyaki chicken stir fry': 'Gà Xào Sốt Teriyaki Nhật Bản',
  'mango avocado salsa': 'Salad Xoài Bơ Tươi Salsa',
  'shrimp and asparagus stir fry': 'Tôm Xào Măng Tây Tươi',
  'pesto pasta with cherry tomatoes': 'Mì Ý Sốt Pesto & Cà Chua Bi',
  'hawaiian chicken skewers': 'Gà Xiên Nướng Thơm Kiểu Hawaii',
  'cucumber avocado rolls': 'Cơm Cuộn Dưa Leo & Bơ Tươi',
  'mediterranean chickpea salad': 'Salad Đậu Gà Địa Trung Hải',
  'pineapple coconut smoothie': 'Sinh Tố Dứa Nước Cốt Dừa',

  // Kodeco & BBC & TheMealDB mở rộng
  'crock pot roast': 'Thịt Bò Hầm Nồi Chậm Khoai Tây',
  'roasted asparagus': 'Măng Tây Nướng Dầu Ô Liu Tỏi',
  'curried lentils and rice': 'Cơm Đậu Lăng Nấu Cà Ri Thơm',
  'big night pizza': 'Pizza Nhân Xúc Xích Phô Mai Đãi Tiệc',
  'cranberry and apple stuffed acorn squash recipe': 'Bí Đỏ Nhồi Táo & Nam Việt Quất Nướng',
  'mic s yorkshire puds': 'Bánh Nướng Phồng Yorkshire Kiểu Anh',
  'old fashioned oatmeal cookies': 'Bánh Quy Yến Mạch Nho Khô Cổ Điển',
  'blueberry oatmeal squares': 'Bánh Yến Mạch Việt Quất Nướng Vuông',
  'curried chicken salad': 'Salad Ức Gà Sốt Cà Ri Béo Ngậy',
  'drunken noodles pad kee mao': 'Phở Xào Cay Húng Quế Thái Lan (Pad Kee Mao)',
  'lemongrass beef stew with noodles': 'Bò Kho Sả Ăn Kèm Mì Tươi',
  'massaman beef curry': 'Cà Ri Bò Massaman Thái Lan',
  'pad see ew': 'Phở Xào Xì Dầu Thái Lan (Pad See Ew)',
  'chicken karaage': 'Gà Chiên Giòn Karaage Nhật Bản',
  'honey teriyaki salmon': 'Cá Hồi Áp Chảo Sốt Mật Ong Teriyaki',
  'japanese gohan rice': 'Cơm Trắng Dẻo Kiểu Nhật (Gohan)',
  'japanese katsudon': 'Cơm Thịt Heo Chiên Xù Trứng Katsudon',
  'air fryer egg rolls': 'Chả Giò Chiên Nồi Chiên Không Dầu',
  'beef lo mein': 'Mì Xào Thịt Bò Lo Mein',
  'chicken congee': 'Cháo Gà Gừng Hành Ấm Bụng',
  'chicken fried rice': 'Cơm Chiên Gà Trứng Rau Củ',
  'apam balik': 'Bánh Kếch Đậu Phộng Bắp Ngọt Apam Balik',
  'ayam percik': 'Gà Nướng Sốt Cốt Dừa Cay Ayam Percik',
  'beef rendang': 'Bò Hầm Cốt Dừa Gia Vị Rendang',
  'laksa king prawn noodles': 'Mì Laksa Tôm Sú Nước Cốt Dừa Cay',
  'beef asado': 'Bò Hầm Sốt Cà Chua Xì Dầu Asado',
  'beef caldereta': 'Bò Hầm Sốt Cà Chua Ớt Chuông Caldereta',
  'beef mechado': 'Bò Hầm Khoai Tây Sốt Cà Mechado',
  'bistek': 'Thịt Bò Áp Chảo Sốt Xì Dầu Chanh Bistek',
  'budino di ricotta': 'Bánh Pudding Phô Mai Ricotta Kiểu Ý',
  'chilli prawn linguine': 'Mì Ý Linguine Tôm Xào Ớt Tỏi',
  'fettuccine alfredo': 'Mì Ý Sốt Kem Phô Mai Fettuccine Alfredo',
  'braised beef chilli': 'Thịt Bò Hầm Đậu Đỏ Sốt Cay',
  'cajun spiced fish tacos': 'Bánh Taco Cá Tẩm Gia Vị Cajun',
  'chickpea fajitas': 'Bánh Cuộn Đậu Gà Xào Ớt Chuông Fajitas',
  'chicken quinoa greek salad': 'Salad Gà Hạt Diêm Mạch Kiểu Hy Lạp',
  'garides saganaki': 'Tôm Hầm Sốt Cà Chua Phô Mai Feta Hy Lạp',
  'gigantes plaki': 'Đậu Trắng Khổng Lồ Đút Lò Sốt Cà Chua',
  'honey yogurt cheesecake': 'Bánh Phô Mai Sữa Chua Mật Ong Hy Lạp',
  'ajo blanco': 'Súp Lạnh Hạnh Nhân Tỏi Ajo Blanco',
  'arroz al horno baked rice': 'Cơm Đút Lò Sườn & Đậu Gà Tây Ban Nha',
  'arroz con gambas y calamar': 'Cơm Hải Sản Tôm Mực Tây Ban Nha',
  'adana kebab': 'Thịt Xiên Nướng Cay Adana Kebab',
  'apricot turkish delight mess': 'Kem Trộn Mơ Tươi & Kẹo Dẻo Thổ Nhĩ Kỳ',
  'aubergine hummus grills': 'Cà Tím Nướng Kèm Sốt Đậu Gà Hummus',
  'aubergine couscous salad': 'Salad Cà Tím Nướng & Hạt Couscous',
  'chicken couscous': 'Gà Hầm Hạt Couscous Kiểu Maroc',
  'lamb tagine': 'Thịt Cừu Hầm Nồi Đất Tagine Maroc',
  'lamb tomato and sweet spices': 'Thịt Cừu Hầm Cà Chua & Gia Vị Ngọt Thơm',
  'moroccan carrot soup': 'Súp Cà Rốt Hầm Gia Vị Maroc',
  'fruity red cabbage': 'Bắp Cải Tím Hầm Táo Chua Ngọt',
  'ivy house roast potatoes': 'Khoai Tây Nướng Vỏ Giòn Thảo Mộc',
  'dolcelatte stuffed figs': 'Quả Sung Nhồi Phô Mai Nướng Mật Ong',
  'korean rice pot': 'Cơm Nồi Đất Thập Cẩm Kiểu Hàn',
  'slow roasted pork shoulder with leeks apricots thyme': 'Vai Heo Quay Chậm Kèm Tỏi Tây & Mơ Khô',
  'raspberry martini fizz': 'Thức Uống Phúc Bồn Tử Chanh Tươi',
  'sticky thai pork': 'Thịt Heo Rim Keo Gia Vị Thái Lan',
  'piernik polish gingerbread': 'Bánh Gừng Mật Ong Truyền Thống Ba Lan',
  'venetian style scallops': 'Sò Điệp Áp Chảo Bơ Tỏi Kiểu Venice',
  '15 minute mix match salad': 'Salad Trộn Nhanh 15 Phút Tươi Mát',
  'beetroot shots with tarragon yogurt ice cubes': 'Nước Ép Củ Dền Sữa Chua Thảo Mộc Lạnh',
  'right every time roasties': 'Khoai Tây Nướng Giòn Rụm Chuẩn Vị',
  'apricot pancakes with honey butter': 'Bánh Kếp Mơ Tươi Sốt Bơ Mật Ong',
  'grilled duck breast with minted peas': 'Ức Vịt Áp Chảo Kèm Đậu Hà Lan Bạc Hà',
  'poule au pot with stuffing balls garlic cream': 'Gà Hầm Rau Củ Sốt Kem Tỏi Kiểu Pháp',
  'classic roast chicken': 'Gà Quay Thảo Mộc Cổ Điển',
  'garlic butter salmon': 'Cá Hồi Áp Chảo Bơ Tỏi',
};

/** Cụm từ ẩm thực dài ưu tiên dịch trước khi dịch từng từ lẻ (sắp xếp dài -> ngắn). */
const INGREDIENT_PHRASES: [string, string][] = [
  ['beef tomatoes', 'cà chua quả lớn'],
  ['tahini paste', 'sốt mè tahini'],
  ['makrut lime leaves', 'lá chanh makrut'],
  ['lime leaves', 'lá chanh'],
  ['paella rice', 'gạo nấu paella'],
  ['clear honey', 'mật ong trong'],
  ['lemon vinaigrette dressing', 'sốt dầu giấm chanh vàng'],
  ['feta cheese', 'phô mai feta'],
  ['fresh mint leaves', 'lá bạc hà tươi'],
  ['ginger cordial', 'siro gừng'],
  ['meringue nests', 'bánh trứng đường meringue dạng tổ'],
  ['finely chopped', 'băm nhuyễn'],
  ['peeled and deveined', 'bóc vỏ, rút chỉ lưng'],
  ['extra virgin olive oil', 'dầu ô liu nguyên chất'],
  ['extra-virgin olive oil', 'dầu ô liu nguyên chất'],
  ['freshly ground black pepper', 'tiêu đen xay mới'],
  ['ground black pepper', 'tiêu đen xay'],
  ['black pepper', 'tiêu đen'],
  ['white pepper', 'tiêu trắng'],
  ['cracked black pepper', 'tiêu đen đập dập'],
  ['salt and pepper to taste', 'muối và tiêu vừa ăn'],
  ['salt and pepper', 'muối và tiêu'],
  ['sea salt flakes', 'muối biển dạng mảnh'],
  ['sea salt', 'muối biển'],
  ['kosher salt', 'muối hạt'],
  ['table salt', 'muối ăn'],
  ['light soy sauce', 'xì dầu (nước tương) nhạt'],
  ['dark soy sauce', 'xì dầu (nước tương) đậm'],
  ['soy sauce', 'nước tương (xì dầu)'],
  ['fish sauce', 'nước mắm'],
  ['oyster sauce', 'dầu hào'],
  ['hoisin sauce', 'tương đen hoisin'],
  ['worcestershire sauce', 'sốt Worcestershire'],
  ['hot sauce', 'tương ớt'],
  ['sriracha mayo', 'sốt mayonnaise cay Sriracha'],
  ['chili sauce', 'tương ớt'],
  ['chilli sauce', 'tương ớt'],
  ['sweet chilli sauce', 'tương ớt ngọt'],
  ['sweet chili sauce', 'tương ớt ngọt'],
  ['tomato sauce', 'sốt cà chua'],
  ['tomato paste', 'tương cà cô đặc'],
  ['tomato puree', 'cà chua xay nhuyễn'],
  ['tomato purée', 'cà chua xay nhuyễn'],
  ['passata', 'sốt cà chua nghiền mịn'],
  ['teriyaki sauce', 'sốt teriyaki'],
  ['barbecue sauce', 'sốt nướng BBQ'],
  ['bbq sauce', 'sốt nướng BBQ'],
  ['nuoc cham', 'nước mắm chua ngọt'],
  ['pesto sauce', 'sốt pesto húng quế'],
  ['coconut milk', 'nước cốt dừa'],
  ['coconut cream', 'kem dừa đặc'],
  ['coconut water', 'nước dừa tươi'],
  ['coconut oil', 'dầu dừa'],
  ['sesame oil', 'dầu mè'],
  ['vegetable oil', 'dầu thực vật'],
  ['sunflower oil', 'dầu hướng dương'],
  ['canola oil', 'dầu hạt cải'],
  ['rapeseed oil', 'dầu hạt cải'],
  ['peanut oil', 'dầu đậu phộng'],
  ['groundnut oil', 'dầu đậu phộng'],
  ['ground nut oil', 'dầu đậu phộng'],
  ['roasted peanuts', 'đậu phộng rang'],
  ['roasted peanut', 'đậu phộng rang'],
  ['fresh coriander leaves', 'lá rau mùi (ngò rí) tươi'],
  ['coriander leaves', 'lá rau mùi (ngò rí)'],
  ['cilantro leaves', 'lá rau mùi (ngò rí)'],
  ['juice of', 'nước cốt của'],
  ['olive oil', 'dầu ô liu'],
  ['cooking oil', 'dầu ăn'],
  ['rice vinegar', 'giấm gạo'],
  ['apple cider vinegar', 'giấm táo'],
  ['balsamic vinegar', 'giấm balsamic'],
  ['white wine vinegar', 'giấm rượu vang trắng'],
  ['red wine vinegar', 'giấm rượu vang đỏ'],
  ['white vinegar', 'giấm trắng'],
  ['shaoxing wine', 'rượu nấu ăn Thiệu Hưng'],
  ['rice wine', 'rượu gạo nấu ăn'],
  ['white wine', 'rượu vang trắng'],
  ['red wine', 'rượu vang đỏ'],
  ['chicken stock', 'nước dùng gà'],
  ['chicken broth', 'nước dùng gà'],
  ['beef stock', 'nước dùng bò'],
  ['beef broth', 'nước dùng bò'],
  ['vegetable stock', 'nước dùng rau củ'],
  ['vegetable broth', 'nước dùng rau củ'],
  ['fish stock', 'nước dùng cá'],
  ['brown sugar', 'đường nâu'],
  ['dark brown sugar', 'đường nâu đậm'],
  ['light brown sugar', 'đường nâu nhạt'],
  ['caster sugar', 'đường cát mịn'],
  ['golden caster sugar', 'đường cát vàng mịn'],
  ['sherry cooking wine', 'rượu nấu ăn sherry'],
  ['cooking wine', 'rượu nấu ăn'],
  ['shaoxing wine', 'rượu nấu ăn Thiệu Hưng'],
  ['rice wine', 'rượu gạo nấu ăn'],
  ['dry sherry', 'rượu sherry khô'],
  ['sherry vinegar', 'giấm rượu sherry'],
  ['red wine vinegar', 'giấm rượu vang đỏ'],
  ['white wine vinegar', 'giấm rượu vang trắng'],
  ['red wine', 'rượu vang đỏ'],
  ['white wine', 'rượu vang trắng'],
  ['sesame seed oil', 'dầu mè (dầu vừng)'],
  ['bicarbonate of soda', 'bột baking soda'],
  ['pomegranate molasses', 'mật lựu cô đặc'],
  ['shortcrust pastry', 'vỏ bánh ngàn lớp bơ'],
  ['tamarind pulp', 'cốt me chua'],
  ['orange zest', 'vỏ cam bào'],
  ['duck sauce', 'sốt vịt quay chua ngọt'],
  ['black olives', 'ô liu đen'],
  ['green olives', 'ô liu xanh'],
  ['red chilli powder', 'bột ớt đỏ'],
  ['red chili powder', 'bột ớt đỏ'],
  ['turmeric powder', 'bột nghệ'],
  ['thai red curry paste', 'sốt cà ri đỏ Thái'],
  ['thai green curry paste', 'sốt cà ri xanh Thái'],
  ['basil leaves', 'lá húng quế'],
  ['coriander leaves', 'lá rau mùi (ngò rí)'],
  ['cilantro leaves', 'lá rau mùi (ngò rí)'],
  ['parsley leaves', 'lá ngò tây'],
  ['curry leaves', 'lá cà ri'],
  ['cumin seeds', 'hạt thì là Ai Cập (cumin)'],
  ['coriander seeds', 'hạt rau mùi (ngò rí)'],
  ['mustard seeds', 'hạt mù tạt'],
  ['fennel seeds', 'hạt tiểu hồi'],
  ['sesame seeds', 'hạt mè (vừng)'],
  ['poppy seeds', 'hạt anh túc'],
  ['yellow pepper', 'ớt chuông vàng'],
  ['red pepper', 'ớt chuông đỏ'],
  ['green pepper', 'ớt chuông xanh'],
  ['hot pepper', 'ớt cay'],
  ['courgettes', 'bí ngòi xanh'],
  ['courgette', 'bí ngòi xanh'],
  ['aubergines', 'cà tím'],
  ['aubergine', 'cà tím'],
  ['granulated sugar', 'đường cát trắng'],
  ['white sugar', 'đường trắng'],
  ['broccoli florets', 'bông cải xanh cắt nhánh'],
  ['cauliflower florets', 'súp lơ trắng cắt nhánh'],
  ['icing sugar', 'đường bột'],
  ['powdered sugar', 'đường bột'],
  ['palm sugar', 'đường thốt nốt'],
  ['maple syrup', 'si-rô cây phong'],
  ['golden syrup', 'si-rô đường vàng'],
  ['pork belly', 'thịt ba chỉ heo'],
  ['pork shoulder', 'thịt vai heo'],
  ['pork loin', 'thịt thăn heo'],
  ['pork tenderloin', 'thịt thăn nội heo'],
  ['minced pork', 'thịt heo băm'],
  ['ground pork', 'thịt heo băm'],
  ['pork ribs', 'sườn heo'],
  ['chicken breast', 'ức gà'],
  ['chicken breasts', 'ức gà'],
  ['chicken thigh', 'đùi gà'],
  ['chicken thighs', 'má đùi gà'],
  ['chicken wings', 'cánh gà'],
  ['chicken drumsticks', 'tỏi gà'],
  ['whole chicken', 'gà nguyên con'],
  ['minced beef', 'thịt bò băm'],
  ['ground beef', 'thịt bò băm'],
  ['beef brisket', 'thịt nạm bò'],
  ['beef chuck', 'thịt vai bò'],
  ['beef tenderloin', 'thịt thăn bò'],
  ['sirloin steak', 'thịt thăn ngoại bò'],
  ['beef steak', 'thịt bò bít tết'],
  ['beef mince', 'thịt bò băm'],
  ['lamb shoulder', 'thịt vai cừu'],
  ['lamb leg', 'thịt đùi cừu'],
  ['duck breast', 'ức vịt'],
  ['salmon fillet', 'phi lê cá hồi'],
  ['salmon fillets', 'phi lê cá hồi'],
  ['sea bass', 'cá chẽm (cá vược)'],
  ['king prawns', 'tôm sú lớn'],
  ['tiger prawns', 'tôm sú'],
  ['raw prawns', 'tôm tươi'],
  ['cooked prawns', 'tôm đã luộc'],
  ['spring onions', 'hành lá'],
  ['spring onion', 'hành lá'],
  ['green onions', 'hành lá'],
  ['green onion', 'hành lá'],
  ['red onion', 'hành tây tím'],
  ['red onions', 'hành tây tím'],
  ['yellow onion', 'hành tây vàng'],
  ['white onion', 'hành tây trắng'],
  ['brown onion', 'hành tây'],
  ['crispy shallots', 'hành phi giòn'],
  ['garlic cloves', 'tép tỏi'],
  ['garlic clove', 'tép tỏi'],
  ['garlic powder', 'bột tỏi'],
  ['onion powder', 'bột hành'],
  ['fresh ginger', 'gừng tươi'],
  ['ginger root', 'củ gừng tươi'],
  ['ground ginger', 'bột gừng'],
  ['red chilli', 'ớt đỏ'],
  ['red chili', 'ớt đỏ'],
  ['green chilli', 'ớt xanh'],
  ['green chili', 'ớt xanh'],
  ['chilli flakes', 'ớt khô nghiền'],
  ['chili flakes', 'ớt khô nghiền'],
  ['red pepper flakes', 'ớt mảnh khô'],
  ['chilli powder', 'bột ớt'],
  ['chili powder', 'bột ớt'],
  ['cayenne pepper', 'bột ớt cayenne'],
  ['smoked paprika', 'bột ớt chuông xông khói'],
  ['sweet paprika', 'bột ớt chuông ngọt'],
  ['curry powder', 'bột cà ri'],
  ['curry paste', 'sốt cà ri'],
  ['green curry paste', 'sốt cà ri xanh Thái'],
  ['red curry paste', 'sốt cà ri đỏ Thái'],
  ['massaman curry paste', 'sốt cà ri Massaman'],
  ['garam masala', 'bột gia vị Garam Masala'],
  ['five spice powder', 'bột ngũ vị hương'],
  ['five-spice powder', 'bột ngũ vị hương'],
  ['chinese five spice', 'ngũ vị hương'],
  ['star anise', 'hoa hồi'],
  ['cinnamon stick', 'thanh quế'],
  ['cinnamon sticks', 'thanh quế'],
  ['bay leaf', 'lá nguyệt quế'],
  ['bay leaves', 'lá nguyệt quế'],
  ['kaffir lime leaves', 'lá chanh Thái'],
  ['lime juice', 'nước cốt chanh xanh'],
  ['lemon juice', 'nước cốt chanh vàng'],
  ['lime zest', 'vỏ chanh xanh bào'],
  ['lemon zest', 'vỏ chanh vàng bào'],
  ['fresh basil leaves', 'lá húng quế tươi'],
  ['fresh basil', 'húng quế tươi'],
  ['thai basil', 'húng quế Thái'],
  ['fresh coriander', 'rau mùi (ngò rí) tươi'],
  ['fresh cilantro', 'rau mùi (ngò rí) tươi'],
  ['fresh parsley', 'ngò tây tươi'],
  ['fresh mint', 'lá bạc hà tươi'],
  ['mint leaves', 'lá bạc hà'],
  ['fresh thyme', 'cỏ xạ hương tươi'],
  ['fresh rosemary', 'lá hương thảo tươi'],
  ['fresh dill', 'thì là tươi'],
  ['cherry tomatoes', 'cà chua bi'],
  ['plum tomatoes', 'cà chua trái dài'],
  ['chopped tomatoes', 'cà chua cắt hạt lựu'],
  ['canned tomatoes', 'cà chua đóng hộp'],
  ['sun-dried tomatoes', 'cà chua sấy khô'],
  ['bell pepper', 'ớt chuông'],
  ['bell peppers', 'ớt chuông'],
  ['red bell pepper', 'ớt chuông đỏ'],
  ['green bell pepper', 'ớt chuông xanh'],
  ['yellow bell pepper', 'ớt chuông vàng'],
  ['red pepper', 'ớt chuông đỏ'],
  ['green pepper', 'ớt chuông xanh'],
  ['sweet potato', 'khoai lang'],
  ['sweet potatoes', 'khoai lang'],
  ['baby potatoes', 'khoai tây bi'],
  ['new potatoes', 'khoai tây non'],
  ['green beans', 'đậu cô ve'],
  ['french beans', 'đậu cô ve'],
  ['bean sprouts', 'giá đỗ'],
  ['snow peas', 'đậu Hà Lan dẹp'],
  ['sugar snap peas', 'đậu Hà Lan ngọt'],
  ['green peas', 'đậu Hà Lan'],
  ['red cabbage', 'bắp cải tím'],
  ['white cabbage', 'bắp cải trắng'],
  ['chinese cabbage', 'cải thảo'],
  ['napa cabbage', 'cải thảo'],
  ['bok choy', 'cải thìa'],
  ['pak choi', 'cải thìa'],
  ['baby spinach', 'cải bó xôi non'],
  ['purple sprouting broccoli', 'bông cải xanh thân tím'],
  ['shiitake mushrooms', 'nấm hương tươi'],
  ['button mushrooms', 'nấm mỡ'],
  ['chestnut mushrooms', 'nấm mỡ nâu'],
  ['fresh mozzarella cheese', 'phô mai mozzarella tươi'],
  ['mozzarella cheese', 'phô mai mozzarella'],
  ['parmesan cheese', 'phô mai parmesan'],
  ['cheddar cheese', 'phô mai cheddar'],
  ['feta cheese', 'phô mai feta'],
  ['cream cheese', 'phô mai kem'],
  ['ricotta cheese', 'phô mai ricotta'],
  ['goat cheese', 'phô mai dê'],
  ['heavy cream', 'kem tươi béo'],
  ['double cream', 'kem tươi đặc'],
  ['whipping cream', 'kem tươi whipping'],
  ['sour cream', 'kem chua'],
  ['greek yogurt', 'sữa chua Hy Lạp'],
  ['greek yoghurt', 'sữa chua Hy Lạp'],
  ['natural yogurt', 'sữa chua không đường'],
  ['unsalted butter', 'bơ lạt'],
  ['salted butter', 'bơ mặn'],
  ['melted butter', 'bơ đun chảy'],
  ['peanut butter', 'bơ đậu phộng'],
  ['pizza dough', 'đế bột bánh pizza'],
  ['all-purpose flour', 'bột mì đa dụng'],
  ['all purpose flour', 'bột mì đa dụng'],
  ['plain flour', 'bột mì đa dụng'],
  ['self-raising flour', 'bột mì tự nổi'],
  ['bread flour', 'bột mì làm bánh mì'],
  ['rice flour', 'bột gạo'],
  ['corn flour', 'bột bắp'],
  ['cornflour', 'bột bắp'],
  ['cornstarch', 'bột bắp'],
  ['corn starch', 'bột bắp'],
  ['szechuan peppercorns', 'tiêu Tứ Xuyên'],
  ['sichuan peppercorns', 'tiêu Tứ Xuyên'],
  ['ginger-garlic paste', 'hỗn hợp gừng tỏi xay'],
  ['ginger garlic paste', 'hỗn hợp gừng tỏi xay'],
  ['tamarind paste', 'cốt me chua'],
  ['balsamic glaze', 'sốt giấm balsamic cô đặc'],
  ['ice cubes', 'đá viên'],
  ['sesame seed', 'hạt mè (vừng)'],
  ['lime, cut into wedges', 'chanh xanh cắt múi cau'],
  ['lime wedges', 'chanh xanh cắt múi cau'],
  ['lemon wedges', 'chanh vàng cắt múi cau'],
  ['sour cream for serving', 'kem chua ăn kèm'],
  ['flatbread for serving', 'bánh mì dẹt ăn kèm'],
  ['tortilla chips for serving', 'bánh giòn tortilla ăn kèm'],
  ['pomegranate seeds', 'hạt lựu tươi'],
  ['matcha green tea powder', 'bột trà xanh matcha'],
  ['norwegian seaweed (nori)', 'lá rong biển nori'],
  ['nori sheets', 'lá rong biển nori'],
  ['ladyfinger cookies', 'bánh quy sâm banh ladyfinger'],
  ['curry leaves', 'lá cà ri tươi'],
  ['falafel balls', 'viên đậu gà chiên falafel'],
  ['phyllo dough', 'lá bột ngàn lớp phyllo'],
  ['orange juice', 'nước ép cam tươi'],
  ['petit pois', 'đậu Hà Lan non'],
  ['pickle juice', 'nước dưa muối chua'],
  ['fennel bulb', 'củ thì là tây'],
  ['digestive biscuits', 'bánh quy yến mạch'],
  ['vine leaves', 'lá nho tươi'],
  ['white rum', 'rượu rum trắng'],
  ['dark rum', 'rượu rum đen'],
  ['club soda', 'nước soda có ga'],
  ['fromage frais', 'phô mai tươi đánh mịn'],
  ['black pudding', 'dồi huyết kiểu Anh'],
  ['pul biber', 'ớt mảnh Thổ Nhĩ Kỳ'],
  ['meringue nests', 'bánh meringue giòn'],
  ['turkish delight', 'kẹo dẻo Thổ Nhĩ Kỳ'],
  ['biryani masala', 'gia vị cơm Biryani'],
  ['brown gravy mix', 'bột sốt nâu'],
  ['dry ranch dressing mix', 'gia vị trộn salad Ranch'],
  ['fruit mix', 'trái cây khô tổng hợp'],
  ['cornmeal (makki ka atta)', 'bột bắp vàng'],
  ['cachaça (brazilian sugarcane spirit)', 'rượu mía Brazil (Cachaça)'],
  ['dipping sauce', 'nước chấm'],
  ['kitchen paper', 'giấy thấm dầu'],
  ['baking paper', 'giấy nến nướng bánh'],
  ['baking parchment', 'giấy nến nướng bánh'],
  ['baking powder', 'bột nở'],
  ['baking soda', 'muối nở (baking soda)'],
  ['vanilla extract', 'tinh chất vani'],
  ['cocoa powder', 'bột ca cao'],
  ['chocolate chips', 'hạt sô cô la chip'],
  ['dark chocolate', 'sô cô la đen'],
  ['milk chocolate', 'sô cô la sữa'],
  ['rice noodles', 'bún/phở gạo'],
  ['rice vermicelli', 'bún gạo sợi nhỏ'],
  ['egg noodles', 'mì trứng'],
  ['ramen noodles', 'mì ramen'],
  ['udon noodles', 'mì udon'],
  ['rice paper', 'bánh tráng cuốn'],
  ['jasmine rice', 'gạo thơm lài'],
  ['basmati rice', 'gạo thơm Basmati'],
  ['sushi rice', 'gạo dẻo Nhật'],
  ['brown rice', 'gạo lứt'],
  ['white rice', 'gạo trắng'],
  ['cooked rice', 'cơm nguội/cơm chín'],
  ['bread crumbs', 'bột chiên xù'],
  ['breadcrumbs', 'bột chiên xù'],
  ['panko breadcrumbs', 'bột chiên xù panko'],
  ['pine nuts', 'hạt thông'],
  ['cashew nuts', 'hạt điều'],
  ['sesame seeds', 'hạt mè (vừng)'],
  ['roasted peanuts', 'đậu phộng rang'],
  ['crushed peanuts', 'đậu phộng rang giã dập'],
  ['chickpeas', 'đậu gà'],
  ['black beans', 'đậu đen'],
  ['kidney beans', 'đậu thận đỏ'],
  ['red lentils', 'đậu lăng đỏ'],
  ['green lentils', 'đậu lăng xanh'],
  ['tomato ketchup', 'tương cà chua'],
  ['sweetcorn', 'bắp ngọt'],
  ['corn kernels', 'hạt bắp ngọt'],
  ['pickled cucumber', 'dưa leo muối chua'],
  ['fresh herbs', 'rau thơm tươi'],
  ['mixed herbs', 'thảo mộc khô tổng hợp'],
  ['egg yolks', 'lòng đỏ trứng'],
  ['egg yolk', 'lòng đỏ trứng'],
  ['egg whites', 'lòng trắng trứng'],
  ['egg white', 'lòng trắng trứng'],
  ['free-range eggs', 'trứng gà thả vườn'],
  ['large eggs', 'trứng gà lớn'],
  ['condensed milk', 'sữa đặc có đường'],
  ['whole milk', 'sữa tươi nguyên kem'],
  ['almond milk', 'sữa hạnh nhân'],
  ['rolled oats', 'yến mạch cán dẹt'],
  ['dried apricots', 'mơ khô'],
  ['dried cranberries', 'nam việt quất khô'],
  ['matcha powder', 'bột trà xanh matcha'],
];

/** Từ đơn nguyên liệu & tính từ sơ chế phổ biến. */
const INGREDIENT_WORDS: Record<string, string> = {
  halved: 'bổ đôi',
  crumbled: 'bóp vụn',
  shredded: 'bào sợi',
  softened: 'để mềm',
  cubed: 'cắt khối',
  blanched: 'chần sơ',
  deveined: 'rút chỉ lưng',
  // Thịt & hải sản
  pork: 'thịt heo',
  beef: 'thịt bò',
  chicken: 'thịt gà',
  lamb: 'thịt cừu',
  duck: 'thịt vịt',
  turkey: 'thịt gà tây',
  veal: 'thịt bê',
  bacon: 'thịt xông khói',
  ham: 'thịt nguội',
  sausage: 'xúc xích',
  sausages: 'xúc xích',
  chorizo: 'xúc xích chorizo',
  steak: 'thịt bò bít tết',
  meat: 'thịt',
  ribs: 'sườn',
  fish: 'cá',
  salmon: 'cá hồi',
  tuna: 'cá ngừ',
  cod: 'cá tuyết',
  prawns: 'tôm',
  prawn: 'tôm',
  shrimp: 'tôm',
  shrimps: 'tôm',
  squid: 'mực',
  calamari: 'mực',
  octopus: 'bạch tuộc',
  crab: 'cua',
  scallops: 'sò điệp',
  scallop: 'sò điệp',
  mussels: 'vẹm',
  clams: 'ngao/nghêu',
  anchovies: 'cá cơm muối',
  seafood: 'hải sản',
  tofu: 'đậu phụ',
  egg: 'trứng gà',
  eggs: 'trứng gà',

  // Rau củ & trái cây
  onion: 'hành tây',
  onions: 'hành tây',
  shallot: 'hành tím',
  shallots: 'hành tím',
  garlic: 'tỏi',
  ginger: 'gừng',
  lemongrass: 'sả',
  chilli: 'ớt',
  chillies: 'ớt',
  chili: 'ớt',
  chilies: 'ớt',
  tomato: 'cà chua',
  tomatoes: 'cà chua',
  potato: 'khoai tây',
  potatoes: 'khoai tây',
  carrot: 'cà rốt',
  carrots: 'cà rốt',
  cucumber: 'dưa leo',
  cucumbers: 'dưa leo',
  cabbage: 'bắp cải',
  broccoli: 'bông cải xanh',
  cauliflower: 'bông cải trắng',
  spinach: 'cải bó xôi',
  lettuce: 'xà lách',
  kale: 'cải xoăn',
  celery: 'cần tây',
  leek: 'tỏi tây',
  leeks: 'tỏi tây',
  asparagus: 'măng tây',
  aubergine: 'cà tím',
  aubergines: 'cà tím',
  eggplant: 'cà tím',
  courgette: 'bí ngồi',
  zucchini: 'bí ngồi',
  pumpkin: 'bí đỏ',
  squash: 'bí',
  beetroot: 'củ dền đỏ',
  radish: 'củ cải đỏ',
  mushroom: 'nấm',
  mushrooms: 'nấm',
  corn: 'bắp ngọt',
  peas: 'đậu Hà Lan',
  beans: 'đậu',
  lentils: 'đậu lăng',
  avocado: 'bơ tươi',
  avocados: 'bơ tươi',
  mango: 'xoài chín',
  mangoes: 'xoài chín',
  pineapple: 'dứa (thơm)',
  apple: 'táo',
  apples: 'táo',
  banana: 'chuối',
  bananas: 'chuối',
  lemon: 'chanh vàng',
  lemons: 'chanh vàng',
  lime: 'chanh xanh',
  limes: 'chanh xanh',
  orange: 'cam',
  oranges: 'cam',
  apricot: 'mơ',
  apricots: 'mơ',
  fig: 'quả sung',
  figs: 'quả sung',
  blueberry: 'việt quất',
  blueberries: 'việt quất',
  raspberry: 'phúc bồn tử',
  raspberries: 'phúc bồn tử',
  strawberry: 'dâu tây',
  strawberries: 'dâu tây',
  cranberry: 'nam việt quất',
  cranberries: 'nam việt quất',
  raisins: 'nho khô',
  coconut: 'dừa',
  olives: 'ô liu',

  // Rau thơm & gia vị
  coriander: 'rau mùi (ngò rí)',
  cilantro: 'rau mùi (ngò rí)',
  parsley: 'ngò tây',
  basil: 'húng quế',
  mint: 'bạc hà',
  thyme: 'cỏ xạ hương',
  rosemary: 'hương thảo',
  oregano: 'lá kinh giới tây',
  tarragon: 'lá ngải giấm',
  dill: 'thì là',
  sage: 'lá xô thơm',
  chives: 'hẹ tây',
  salt: 'muối',
  sugar: 'đường',
  pepper: 'tiêu',
  paprika: 'bột ớt chuông',
  cumin: 'thì là Ai Cập (cumin)',
  turmeric: 'bột nghệ',
  cinnamon: 'quế',
  cardamom: 'thảo quả',
  cloves: 'đinh hương',
  clove: 'đinh hương',
  allspice: 'tiêu Jamaica (allspice)',
  ghee: 'bơ tinh luyện ghee',
  mirin: 'rượu ngọt mirin Nhật',
  sake: 'rượu sake nấu ăn',
  scallions: 'hành lá',
  scallion: 'hành lá',
  challots: 'hành tím',
  mascarpone: 'phô mai mascarpone',
  fennel: 'thì là tây',
  starch: 'tinh bột',
  shortening: 'mỡ thực vật làm bánh',
  pretzels: 'bánh quy xoắn mặn',
  soda: 'nước soda',
  cajun: 'gia vị Cajun',
  salsa: 'sốt salsa tươi',
  nutmeg: 'nhục đậu khấu',
  saffron: 'nhụy hoa nghệ tây',
  honey: 'mật ong',
  vinegar: 'giấm',
  oil: 'dầu ăn',
  butter: 'bơ',
  mustard: 'mù tạt',
  mayonnaise: 'sốt mayonnaise',
  mayo: 'sốt mayonnaise',
  ketchup: 'tương cà',
  sauce: 'nước sốt',
  broth: 'nước dùng',
  stock: 'nước dùng',
  water: 'nước lọc',
  caramel: 'nước màu caramel',
  tamarind: 'me chua',
  vanilla: 'vani',
  yeast: 'men nở',
  spices: 'gia vị',
  spice: 'gia vị',

  // Tinh bột, sữa & hạt
  rice: 'gạo/cơm',
  noodles: 'mì/bún',
  noodle: 'mì/bún',
  pasta: 'mì Ý',
  spaghetti: 'mì Ý sợi dài',
  linguine: 'mì Ý dẹt',
  fettuccine: 'mì Ý bản dẹt',
  flour: 'bột mì',
  bread: 'bánh mì',
  buns: 'bánh mì mềm',
  tortillas: 'bánh tortilla',
  quinoa: 'hạt diêm mạch',
  couscous: 'hạt couscous',
  oats: 'yến mạch',
  oatmeal: 'yến mạch',
  milk: 'sữa tươi',
  cream: 'kem tươi',
  cheese: 'phô mai',
  mozzarella: 'phô mai mozzarella',
  parmesan: 'phô mai parmesan',
  cheddar: 'phô mai cheddar',
  feta: 'phô mai feta',
  ricotta: 'phô mai ricotta',
  yogurt: 'sữa chua',
  yoghurt: 'sữa chua',
  chocolate: 'sô cô la',
  peanuts: 'đậu phộng',
  almonds: 'hạnh nhân',
  walnuts: 'hạt óc chó',
  cashews: 'hạt điều',
  pistachios: 'hạt dẻ cười',
  hummus: 'sốt đậu gà hummus',
  pesto: 'sốt pesto',

  // Tính từ sơ chế
  fresh: 'tươi',
  dried: 'khô',
  ground: 'xay',
  minced: 'băm nhuyễn',
  chopped: 'thái nhỏ',
  'finely chopped': 'băm nhỏ',
  sliced: 'thái lát',
  'thinly sliced': 'thái lát mỏng',
  diced: 'cắt hạt lựu',
  grated: 'bào nhỏ',
  crushed: 'đập dập',
  peeled: 'bóc vỏ',
  seeded: 'bỏ hạt',
  deseeded: 'bỏ hạt',
  cooked: 'đã nấu chín',
  raw: 'tươi sống',
  roasted: 'rang/nướng',
  toasted: 'rang thơm',
  frozen: 'đông lạnh',
  canned: 'đóng hộp',
  tinned: 'đóng hộp',
  boneless: 'rút xương',
  skinless: 'bỏ da',
  large: 'cỡ lớn',
  medium: 'cỡ vừa',
  small: 'cỡ nhỏ',
  whole: 'nguyên',
  warm: 'ấm',
  hot: 'nóng',
  cold: 'lạnh',
  boiling: 'đun sôi',
  optional: 'tùy chọn',
  leaves: 'lá',
  leaf: 'lá',
  seeds: 'hạt',
  seed: 'hạt',
  powder: 'bột',
  black: 'đen',
  red: 'đỏ',
  yellow: 'vàng',
  green: 'xanh',
  white: 'trắng',
  brown: 'nâu',
  golden: 'vàng',
  wine: 'rượu',
  sherry: 'rượu sherry',
  cooking: 'nấu ăn',
  juice: 'nước cốt',
  zest: 'vỏ bào',
  pulp: 'thịt quả',
  thinly: 'mỏng',
  finely: 'nhỏ',
  roughly: 'thô',
  lightly: 'nhẹ',
  'to taste': 'vừa ăn',
  'to serve': 'ăn kèm',
  'for garnish': 'trang trí',
  'for frying': 'để chiên',
  and: 'và',
  or: 'hoặc',
  with: 'với',
  without: 'không',
  plus: 'thêm',
  extra: 'thêm',
};

const SORTED_INGREDIENT_PHRASES = [...INGREDIENT_PHRASES].sort((a, b) => b[0].length - a[0].length);

/** Ánh xạ đơn vị đo lường Anh -> Việt và Việt -> Anh. */
const UNIT_EN_TO_VI: Record<string, string> = {
  tbsp: 'muỗng canh',
  tbsps: 'muỗng canh',
  tblsp: 'muỗng canh',
  tblsps: 'muỗng canh',
  tbls: 'muỗng canh',
  tbs: 'muỗng canh',
  tablespoon: 'muỗng canh',
  tablespoons: 'muỗng canh',
  tsp: 'muỗng cà phê',
  tsps: 'muỗng cà phê',
  teaspoon: 'muỗng cà phê',
  teaspoons: 'muỗng cà phê',
  cup: 'chén',
  cups: 'chén',
  rasher: 'lát',
  rashers: 'lát',
  bag: 'túi',
  bags: 'túi',
  box: 'hộp',
  boxes: 'hộp',
  carton: 'hộp',
  cartons: 'hộp',
  pint: 'pinta',
  pints: 'pinta',
  quart: 'lít',
  quarts: 'lít',
  clove: 'tép',
  cloves: 'tép',
  slice: 'lát',
  slices: 'lát',
  bunch: 'bó',
  bunches: 'bó',
  sprig: 'nhánh',
  sprigs: 'nhánh',
  stalk: 'nhánh',
  stalks: 'nhánh',
  stick: 'thanh',
  sticks: 'thanh',
  can: 'lon',
  cans: 'lon',
  tin: 'hộp',
  tins: 'hộp',
  pack: 'gói',
  packet: 'gói',
  package: 'gói',
  pinch: 'nhúm',
  dash: 'chút',
  handful: 'nắm',
  handfuls: 'nắm',
  piece: 'miếng',
  pieces: 'miếng',
  fillet: 'phi lê',
  fillets: 'phi lê',
  leaf: 'lá',
  leaves: 'lá',
  head: 'bắp/củ',
  bulb: 'củ',
  serving: 'phần',
  servings: 'phần',
  portion: 'phần',
  sheet: 'tờ',
  sheets: 'tờ',
  jar: 'hũ',
  bottle: 'chai',
  drop: 'giọt',
  drops: 'giọt',
  knob: 'nhánh nhỏ',
  thumb: 'đốt nhỏ',
  oz: 'oz',
  lb: 'lb',
  lbs: 'lb',
  g: 'g',
  kg: 'kg',
  ml: 'ml',
  l: 'lít',
  litre: 'lít',
  litres: 'lít',
  liter: 'lít',
  liters: 'lít',
};

const UNIT_VI_TO_EN: Record<string, string> = {
  'muỗng canh': 'tbsp',
  'thìa canh': 'tbsp',
  'muỗng cà phê': 'tsp',
  'thìa cà phê': 'tsp',
  chén: 'cup',
  bát: 'bowl',
  tép: 'cloves',
  củ: 'bulb',
  quả: 'pcs',
  trái: 'pcs',
  lát: 'slices',
  bó: 'bunch',
  nhánh: 'sprigs',
  cây: 'stalks',
  thanh: 'sticks',
  lon: 'can',
  hộp: 'tin',
  gói: 'pack',
  nhúm: 'pinch',
  chút: 'dash',
  nắm: 'handful',
  miếng: 'pieces',
  lá: 'leaves',
  phần: 'serving',
  bông: 'flowers',
  con: 'pcs',
  cái: 'pcs',
  bắp: 'heads',
  chai: 'bottles',
  giọt: 'drops',
  túi: 'bags',
  dải: 'strips',
  viên: 'balls',
  'nhánh nhỏ': 'sprigs',
  'lát dày': 'thick slices',
  'gói nhỏ': 'sachets',
  'phi lê': 'fillets',
  tấm: 'sheets',
  'gói gia vị': 'seasoning packet',
  bìa: 'blocks',
  'củ nhỏ': 'small bulbs',
  'củ to': 'large bulbs',
  'chén nhỏ': 'small cups',
  'bát nhỏ': 'small bowls',
  'nhúm nhỏ': 'small pinches',
  'dĩa nhỏ': 'small plates',
  cuộn: 'rolls',
  vỏ: 'shells',
  chiếc: 'pcs',
  xiên: 'skewers',
  'lòng đỏ': 'yolks',
  pinta: 'pints',
  'bắp/củ': 'heads',
  nụ: 'buds',
  khoanh: 'rounds',
  muỗng: 'spoons',
  lít: 'L',
  'vừa đủ': 'to taste',
};

export function formatIngredientUnit(unit: string, language: Language): string {
  const clean = (unit || '').trim();
  if (!clean) return '';
  const lower = clean.toLowerCase();
  if (language === 'en') {
    const base = lower.split(' (')[0];
    return Object.hasOwn(UNIT_VI_TO_EN, base) ? UNIT_VI_TO_EN[base] + clean.slice(base.length) : clean;
  }
  return UNIT_EN_TO_VI[lower] ?? clean;
}

export function missingAmountsNotice(recipe: Recipe, language: Language): string {
  if (!recipe.ingredients.length || !recipe.ingredients.every(i =>
    i.amount === 'chưa ghi lượng' || i.amount === 'tùy khẩu vị')) return '';
  return language === 'en'
    ? 'The source lists ingredients without quantities. Serving changes cannot scale them.'
    : 'Nguồn không ghi định lượng nguyên liệu nên không thể quy đổi theo số người ăn.';
}

export function formatScaledMeasure(amount: string, unit: string, factor: number, language: Language): string {
  const grams = scaledGrams(amount, unit, factor);
  if (grams !== null) {
    return '≈' + grams.toLocaleString(language === 'vi' ? 'vi-VN' : 'en-US', { maximumFractionDigits: grams < 1 ? 3 : 1 }) + ' g';
  }
  const value = formatIngredientAmount(scaleAmount(amount, factor, unit), language);
  const text = `${value} ${formatIngredientUnit(unit, language)}`.trim();
  return language === 'vi' ? text.replace(/(\d)\.(?=\d)/g, '$1,') : text;
}

export function formatIngredientAmount(amount: string, language: Language): string {
  const clean = (amount || '').trim();
  if (!clean) return '';
  if (language === 'en') {
    const translated: Record<string, string> = {
      'vài nhánh': 'a few sprigs', 'chưa ghi lượng': 'quantity not specified',
      'chưa xác minh': 'unverified', 'để trang trí': 'for garnish', 'để phủ mặt': 'for topping',
      'để phủ bóng': 'for glazing', 'một ít để rắc': 'a sprinkling', 'đã luộc': 'boiled',
      'thái nhỏ để trang trí': 'chopped, for garnish',
    };
    if (Object.hasOwn(translated, clean)) return translated[clean];
    if (/^vừa đủ$/i.test(clean)) return 'to taste';
    if (/^tùy khẩu vị$/i.test(clean)) return 'to taste';
    return clean
      .replace(/\bmuỗng canh\b/gi, 'tbsp')
      .replace(/\bmuỗng cà phê\b/gi, 'tsp')
      .replace(/\bchén\b/gi, 'cup')
      .replace(/\btép\b/gi, 'cloves')
      .replace(/\bnhúm\b/gi, 'pinch')
      .replace(/\bnắm\b/gi, 'handful')
      .replace(/\blát\b/gi, 'slices')
      .replace(/\bnhánh\b/gi, 'sprigs')
      .replace(/\bphần\b/gi, 'serving');
  }
  return localizeMeasureTextVi(clean);
}

export function localizeMeasureTextVi(raw: string): string {
  let out = raw.replace(/\s+/g, ' ').trim();
  if (!out) return '';
  if (/^(?:sprigs of fresh|nhánh of tươi)$/i.test(out)) return 'vài nhánh';
  if (/^(to taste|as needed|for garnish|to garnish|to serve|for serving)$/i.test(out)) return 'vừa đủ';
  if (/^for frying$/i.test(out)) return 'vừa đủ chiên';
  if (/^for greasing$/i.test(out)) return 'vừa đủ phết khuôn';
  if (/^for dusting$/i.test(out)) return 'vừa đủ rắc áo';
  if (/^(?:a\s+)?pinch(?:\s+of)?$/i.test(out)) return '1 nhúm';
  if (/^(?:a\s+)?handful(?:\s+of)?$/i.test(out)) return '1 nắm';
  if (/^(?:a\s+)?splash(?:\s+of)?$/i.test(out)) return '1 chút';
  if (/^(?:a\s+)?drizzle(?:\s+of)?$/i.test(out)) return '1 chút rưới';
  if (/^(?:a\s+)?knob(?:\s+of)?$/i.test(out)) return '1 miếng nhỏ';

  // Rút gọn dạng song đơn vị kiểu "650g/1lb 8 oz" hoặc "6oz/180g" sang gram gọn gàng
  const dualMetricFirst = out.match(/^(\d+(?:\.\d+)?\s*(?:g|kg|ml|l))\s*\/\s*[\d.\s/]+(?:oz|lbs?|fl\.?\s*oz|pints?).*$/i);
  if (dualMetricFirst) return dualMetricFirst[1].replace(/\s+/g, '');
  const dualMetricSecond = out.match(/^[\d.\s/]+(?:oz|lbs?|fl\.?\s*oz|pints?)\s*\/\s*(\d+(?:\.\d+)?\s*(?:g|kg|ml|l))$/i);
  if (dualMetricSecond) return dualMetricSecond[1].replace(/\s+/g, '');

  // Chuyển nhanh oz / ounces / lb / fl oz sang g hoặc ml cho dễ nấu hơn khi chỉ có số + đơn vị
  const flOzMatch = out.match(/^(\d+(?:\.\d+)?)\s*fl\.?\s*oz$/i);
  if (flOzMatch) {
    const ml = Math.round(Number(flOzMatch[1]) * 29.57);
    if (ml > 0) return `${ml}ml`;
  }
  const ozMatch = out.match(/^(\d+(?:\.\d+)?)\s*(?:oz|ounces?)$/i);
  if (ozMatch) {
    const grams = Math.round(Number(ozMatch[1]) * 28.35);
    if (grams > 0) return `${grams}g`;
  }
  const lbMatch = out.match(/^(\d+(?:\.\d+)?)\s*(?:lbs?|pounds?)$/i);
  if (lbMatch) {
    const grams = Math.round(Number(lbMatch[1]) * 453.6);
    if (grams > 0) return `${grams}g`;
  }

  out = out
    .replace(/(\d+(?:\.\d+)?)\s*-?\s*ounces?\b/gi, (_m, n: string) => `${Math.round(Number(n) * 28.35)}g`)
    .replace(/(\d+(?:\.\d+)?)\s*-?\s*pounds?\b/gi, (_m, n: string) => `${Math.round(Number(n) * 453.6)}g`);

  const replacements: [RegExp, string][] = [
    [/\btablespoons?\b/gi, 'muỗng canh'],
    [/\btblsps?\.?\b/gi, 'muỗng canh'],
    [/\btbsps?\.?\b/gi, 'muỗng canh'],
    [/\btbls\.?\b/gi, 'muỗng canh'],
    [/\btbs\.?\b/gi, 'muỗng canh'],
    [/\bteaspoons?\b/gi, 'muỗng cà phê'],
    [/\btsps?\.?\b/gi, 'muỗng cà phê'],
    [/\bcups?\b/gi, 'chén'],
    [/\bcloves?\b/gi, 'tép'],
    [/\bslices?\b/gi, 'lát'],
    [/\brashers?\b/gi, 'lát'],
    [/\bbunches?\b/gi, 'bó'],
    [/\bsprigs?\b/gi, 'nhánh'],
    [/\bstalks?\b/gi, 'nhánh'],
    [/\bsticks?\b/gi, 'thanh'],
    [/\bcans?\b/gi, 'lon'],
    [/\btins?\b/gi, 'hộp'],
    [/\bpackets?\b/gi, 'gói'],
    [/\bpackages?\b/gi, 'gói'],
    [/\bpacks?\b/gi, 'gói'],
    [/\bbags?\b/gi, 'túi'],
    [/\bbox(?:es)?\b/gi, 'hộp'],
    [/\bcartons?\b/gi, 'hộp'],
    [/\bpinch(?:es)?\b/gi, 'nhúm'],
    [/\bdash(?:es)?\b/gi, 'chút'],
    [/\bsplash(?:es)?\b/gi, 'chút'],
    [/\bdrizzle\b/gi, 'chút rưới'],
    [/\bhandfuls?\b/gi, 'nắm'],
    [/\bpieces?\b/gi, 'miếng'],
    [/\bfillets?\b/gi, 'phi lê'],
    [/\bleaves\b/gi, 'lá'],
    [/\bleaf\b/gi, 'lá'],
    [/\bsheets?\b/gi, 'tờ'],
    [/\bjars?\b/gi, 'hũ'],
    [/\bbottles?\b/gi, 'chai'],
    [/\bdrops?\b/gi, 'giọt'],
    [/\bknobs?\b/gi, 'miếng nhỏ'],
    [/\bzest of\b/gi, 'vỏ bào của'],
    [/\bheaped\b/gi, 'đầy'],
    [/\blevel\b/gi, 'gạt ngang'],
    [/\bgenerous\b/gi, 'đầy'],
    [/\broom temperature\b/gi, 'nhiệt độ phòng'],
    [/\blightly beaten\b/gi, 'đánh tan nhẹ'],
    [/\bbeaten\b/gi, 'đánh tan'],
    [/\bwhisked\b/gi, 'đánh đều'],
    [/\bfinely chopped\b/gi, 'băm nhỏ'],
    [/\broughly chopped\b/gi, 'thái thô'],
    [/\bcoarsely chopped\b/gi, 'thái thô'],
    [/\bthinly sliced\b/gi, 'thái lát mỏng'],
    [/\bfinely sliced\b/gi, 'thái lát mỏng'],
    [/\bfinely diced\b/gi, 'cắt hạt lựu nhỏ'],
    [/\bfinely grated\b/gi, 'bào nhuyễn'],
    [/\bfreshly grated\b/gi, 'mới bào'],
    [/\bfreshly ground\b/gi, 'mới xay'],
    [/\bchopped\b/gi, 'thái nhỏ'],
    [/\bsliced\b/gi, 'thái lát'],
    [/\bdiced\b/gi, 'cắt hạt lựu'],
    [/\bcubed\b/gi, 'cắt khối'],
    [/\bminced\b/gi, 'băm nhuyễn'],
    [/\bgrated\b/gi, 'bào nhỏ'],
    [/\bshredded\b/gi, 'bào sợi'],
    [/\bcrushed\b/gi, 'đập dập'],
    [/\bpeeled\b/gi, 'gọt vỏ'],
    [/\bdeseeded\b/gi, 'bỏ hạt'],
    [/\bseeded\b/gi, 'bỏ hạt'],
    [/\bhalved\b/gi, 'cắt đôi'],
    [/\bquartered\b/gi, 'cắt tư'],
    [/\bsoftened\b/gi, 'để mềm'],
    [/\bmelted\b/gi, 'đun chảy'],
    [/\bdrained\b/gi, 'để ráo'],
    [/\brinsed\b/gi, 'rửa sạch'],
    [/\bdivided\b/gi, 'chia đôi'],
    [/\bmedium\b/gi, 'vừa'],
    [/\blarge\b/gi, 'lớn'],
    [/\bsmall\b/gi, 'nhỏ'],
    [/\bwhole\b/gi, 'nguyên'],
    [/\bfresh\b/gi, 'tươi'],
    [/\bdried\b/gi, 'khô'],
    [/\bground\b/gi, 'xay'],
    [/\bfrozen\b/gi, 'đông lạnh'],
    [/\bboiling\b/gi, 'sôi'],
    [/\bwarm\b/gi, 'ấm'],
    [/\bcold\b/gi, 'lạnh'],
    [/\bhot\b/gi, 'nóng'],
    [/\bto taste\b/gi, 'vừa ăn'],
    [/\bto serve\b/gi, 'ăn kèm'],
    [/\bfor serving\b/gi, 'ăn kèm'],
    [/\bfor garnish\b/gi, 'trang trí'],
    [/\bto garnish\b/gi, 'trang trí'],
    [/\bfor frying\b/gi, 'vừa đủ chiên'],
    [/\boptional\b/gi, 'tùy chọn'],
    [/\bthinly\b/gi, 'mỏng'],
    [/\bfinely\b/gi, 'nhỏ'],
    [/\broughly\b/gi, 'thô'],
    [/\blightly\b/gi, 'nhẹ'],
    [/\bjuice\b/gi, 'nước cốt'],
    [/\band\b/gi, 'và'],
    [/\bwith\b/gi, 'với'],
    [/\bred\b/gi, 'đỏ'],
    [/\bgreen\b/gi, 'xanh'],
    [/\byellow\b/gi, 'vàng'],
  ];

  for (const [pattern, replacement] of replacements) {
    out = out.replace(pattern, replacement);
  }
  return out.replace(/\s+/g, ' ').trim();
}

function applyProtectedReplacements(
  input: string,
  phrasePairs: [string, string][],
  regexPairs: [RegExp, string][],
  wordLookup: (lowerWord: string, rawWord: string) => string | undefined,
): string {
  const tokens: string[] = [];
  const stash = (value: string): string => {
    const id = tokens.length;
    tokens.push(value);
    return `\u0001${id}\u0002`;
  };

  let text = input;

  for (const [pattern, replacement] of regexPairs) {
    if (pattern.test(text)) {
      text = text.replace(pattern, () => stash(replacement));
    }
  }

  // Bỏ qua cụm không xuất hiện trước khi tạo regex kiểm tra ranh giới Unicode.
  const lower = text.toLowerCase();
  for (const [en, vi] of phrasePairs) {
    if (!lower.includes(en)) continue;
    const re = new RegExp(`(?<!\\p{L})${escapeRegExp(en)}(?!\\p{L})`, 'giu');
    if (re.test(text)) {
      text = text.replace(re, () => stash(vi));
    }
  }

  // Chỉ dịch các từ ASCII độc lập, tuyệt đối không cắt ngang từ tiếng Việt có dấu
  text = text.replace(/(?<!\p{L})[A-Za-z][A-Za-z'-]*(?!\p{L})/gu, (token) => {
    const mapped = wordLookup(token.toLowerCase(), token);
    return mapped !== undefined ? mapped : token;
  });

  // Khôi phục toàn bộ cụm đã bảo vệ
  text = text.replace(/\u0001(\d+)\u0002/g, (_m, idxStr: string) => tokens[Number(idxStr)] ?? '');
  return text;
}

export function translateIngredientNameToVi(rawName: string): string {
  const cleaned = rawName.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  if (hasVietnameseText(cleaned)) return cleaned;

  let text = cleaned;
  // Tách cụm định lượng lỡ bị dính đầu tên (vd: "400g pork belly" -> "pork belly")
  text = text.replace(/^\d+(?:[.,/]\d+)?\s*(?:g|kg|ml|l|tbsp|tsp|cups?|oz|lbs?)\s+/i, '');

  text = applyProtectedReplacements(text, SORTED_INGREDIENT_PHRASES, [], (lower) => INGREDIENT_WORDS[lower]);

  // Làm gọn các dấu thừa và viết hoa đầu câu
  text = text
    .replace(/\s+,/g, ',')
    .replace(/\s+\)/g, ')')
    .replace(/\(\s+/g, '(')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return capitalizeSentence(text);
}

export function hasExactDishTitleTranslation(rawTitle: string): boolean {
  const cleaned = rawTitle.replace(/\s+/g, ' ').trim();
  return Boolean(cleaned && EXACT_DISH_TITLE_MAP[normKey(cleaned)]);
}

/** Dịch tên món ăn từ tiếng Anh / ngoại ngữ sang tiếng Việt tự nhiên. */
export function translateDishTitleToVi(rawTitle: string): string {
  const cleaned = rawTitle.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  if (hasVietnameseText(cleaned)) return cleaned;

  const exact = EXACT_DISH_TITLE_MAP[normKey(cleaned)];
  if (exact) return exact;

  // Tách tiền tố phong cách vùng miền / phương pháp để đưa về trật tự tiếng Việt tự nhiên
  let working = cleaned;
  const suffixNotes: string[] = [];

  const styleRules: [RegExp, string][] = [
    [/\bvietnamese[- ]style\b/gi, 'kiểu Việt'],
    [/\bvietnamese\b/gi, 'kiểu Việt'],
    [/\bthai[- ]style\b/gi, 'kiểu Thái'],
    [/\bthai\b/gi, 'Thái Lan'],
    [/\bjapanese[- ]style\b/gi, 'kiểu Nhật'],
    [/\bjapanese\b/gi, 'Nhật Bản'],
    [/\bkorean[- ]style\b/gi, 'kiểu Hàn'],
    [/\bkorean\b/gi, 'Hàn Quốc'],
    [/\bchinese[- ]style\b/gi, 'kiểu Hoa'],
    [/\bchinese\b/gi, 'Trung Hoa'],
    [/\bitalian[- ]style\b/gi, 'kiểu Ý'],
    [/\bitalian\b/gi, 'kiểu Ý'],
    [/\bfrench[- ]style\b/gi, 'kiểu Pháp'],
    [/\bfrench\b/gi, 'kiểu Pháp'],
    [/\bmexican[- ]style\b/gi, 'kiểu Mexico'],
    [/\bmexican\b/gi, 'Mexico'],
    [/\bindian[- ]style\b/gi, 'kiểu Ấn Độ'],
    [/\bindian\b/gi, 'Ấn Độ'],
    [/\bgreek[- ]style\b/gi, 'kiểu Hy Lạp'],
    [/\bgreek\b/gi, 'Hy Lạp'],
    [/\bspanish[- ]style\b/gi, 'kiểu Tây Ban Nha'],
    [/\bspanish\b/gi, 'Tây Ban Nha'],
    [/\bturkish\b/gi, 'Thổ Nhĩ Kỳ'],
    [/\bmoroccan\b/gi, 'Maroc'],
    [/\bmediterranean\b/gi, 'Địa Trung Hải'],
    [/\bclassic\b/gi, 'cổ điển'],
    [/\btraditional\b/gi, 'truyền thống'],
    [/\bhomemade\b/gi, 'nhà làm'],
    [/\beasy\b/gi, 'dễ làm'],
    [/\bquick\b/gi, 'nhanh gọn'],
    [/\bair fryer\b/gi, 'nồi chiên không dầu'],
    [/\b(\d+)[- ]ingredients?\b/gi, '$1 nguyên liệu'],
  ];

  for (const [re, note] of styleRules) {
    if (re.test(working)) {
      working = working.replace(re, (match) => {
        const resolved = match.replace(re, note).trim();
        if (resolved && !suffixNotes.includes(resolved)) suffixNotes.push(resolved);
        return ' ';
      });
    }
  }

  // Các cụm món phổ biến dài -> ngắn
  const dishPhrases: [string, string][] = [
    ['cocoa dusted almonds', 'hạnh nhân phủ bột ca cao'],
    ['cocoa-dusted almonds', 'hạnh nhân phủ bột ca cao'],
    ['cocoa dusted', 'phủ bột ca cao'],
    ['cocoa-dusted', 'phủ bột ca cao'],
    ['chocolate covered', 'phủ sô cô la'],
    ['chocolate-covered', 'phủ sô cô la'],
    ['caramel pork', 'thịt heo kho caramel'],
    ['caramelized pork', 'thịt heo kho caramel'],
    ['stir fry', 'xào thập cẩm'],
    ['stir-fry', 'xào thập cẩm'],
    ['fried rice', 'cơm chiên'],
    ['noodle soup', 'mì nước'],
    ['noodle salad', 'bún trộn'],
    ['spring rolls', 'gỏi cuốn'],
    ['spiralized rolls', 'gỏi cuốn rau củ bào sợi'],
    ['egg rolls', 'chả giò'],
    ['spiralized', 'bào sợi'],
    ['rolls', 'gỏi cuốn'],
    ['roll', 'cuốn'],
    ['sweet and sour', 'sốt chua ngọt'],
    ['salt and pepper', 'rang muối tiêu'],
    ['garlic butter', 'sốt bơ tỏi'],
    ['black pepper', 'sốt tiêu đen'],
    ['green curry', 'cà ri xanh'],
    ['red curry', 'cà ri đỏ'],
    ['ice cream', 'kem lạnh'],
    ['chocolate chip', 'sô cô la chip'],
    ['roast chicken', 'gà quay'],
    ['roast beef', 'bò quay'],
    ['roast pork', 'thịt heo quay'],
    ['roast potatoes', 'khoai tây nướng'],
    ['pork buns', 'bánh bao thịt heo'],
    ['beef stew', 'bò hầm'],
    ['chicken soup', 'súp gà'],
    ['chicken salad', 'salad gà'],
    ['beef bowl', 'cơm tô bò'],
    ['rice bowl', 'cơm tô'],
    ['fried chicken', 'gà chiên giòn'],
    ['grilled chicken', 'gà nướng'],
    ['grilled salmon', 'cá hồi nướng'],
    ['baked salmon', 'cá hồi đút lò'],
    ['pan seared', 'áp chảo'],
    ['slow roasted', 'quay chậm'],
    ['slow cooked', 'hầm chậm'],
    ['stuffed', 'nhồi nhân'],
    ['braised', 'kho/hầm'],
    ['steamed', 'hấp'],
    ['grilled', 'nướng'],
    ['roasted', 'quay nướng'],
    ['baked', 'đút lò'],
    ['fried', 'chiên giòn'],
    ['crispy', 'giòn rụm'],
    ['spicy', 'cay đậm vị'],
    ['creamy', 'sốt kem béo'],
    ['sticky', 'rim keo'],
    ['tangy', 'chua ngọt'],
    ['vegetarian', 'chay'],
    ['vegan', 'thuần chay'],
    ['curry', 'cà ri'],
    ['soup', 'súp/canh'],
    ['stew', 'hầm'],
    ['salad', 'salad'],
    ['smoothie', 'sinh tố'],
    ['cookies', 'bánh quy'],
    ['cookie', 'bánh quy'],
    ['cake', 'bánh ngọt'],
    ['pie', 'bánh nướng'],
    ['pancakes', 'bánh kếp'],
    ['pancake', 'bánh kếp'],
    ['dumplings', 'há cảo'],
    ['wraps', 'bánh cuộn'],
    ['wrap', 'bánh cuộn'],
    ['bowls', 'cơm tô'],
    ['bowl', 'cơm tô'],
    ['skewers', 'xiên nướng'],
    ['tacos', 'bánh taco'],
    ['pasta', 'mì Ý'],
    ['noodles', 'mì'],
    ['rice', 'cơm'],
    ['recipe', ''],
  ];

  // Áp dụng cụm món + nguyên liệu có bảo vệ cụm đã dịch
  const mergedPhrases = [...dishPhrases, ...SORTED_INGREDIENT_PHRASES].sort((a, b) => b[0].length - a[0].length);
  working = applyProtectedReplacements(working, mergedPhrases, [], (lower) => {
    if (lower === 'with') return 'kèm';
    if (lower === 'and') return 'và';
    if (lower === 'in') return 'sốt';
    return INGREDIENT_WORDS[lower];
  });

  working = working.replace(/\s+/g, ' ').replace(/^\s*[-,&]+\s*|\s*[-,&]+\s*$/g, '').trim();
  const combined = suffixNotes.length > 0 ? `${working} ${suffixNotes.join(' ')}` : working;
  return toVietnameseTitleCase(combined || cleaned);
}

/** Dịch các bước hướng dẫn nấu ăn tiếng Anh sang tiếng Việt dễ đọc cho người nội trợ. */
const STEP_PHRASES: [RegExp, string][] = [
  [/\bto make(?: the)? dipping sauce\b/gi, 'Để pha nước chấm'],
  [/\bto make(?: the)? sauce\b/gi, 'Để làm phần nước sốt'],
  [/\ball(?: the)? ingredients\b/gi, 'toàn bộ nguyên liệu'],
  [/\bhas dissolved\b/gi, 'tan hoàn toàn'],
  [/\bline(?: a)?(?: baking)? tray with\b/gi, 'Lót khay bằng'],
  [/\bmake sure you have\b/gi, 'chuẩn bị sẵn thêm'],
  [/\btablespoons?\b/gi, 'muỗng canh'],
  [/\btbsp\.?\b/gi, 'muỗng canh'],
  [/\bteaspoons?\b/gi, 'muỗng cà phê'],
  [/\btsp\.?\b/gi, 'muỗng cà phê'],
  [/\bcups?\b/gi, 'chén'],
  [/\bpreheat(?: the)? oven to\b/gi, 'Làm nóng lò nướng trước ở nhiệt độ'],
  [/\bheat(?: the)? oven to\b/gi, 'Làm nóng lò nướng ở nhiệt độ'],
  [/\bbring(?: it| the water| the broth| the mixture)? to a boil\b/gi, 'đun sôi'],
  [/\bbring to the boil\b/gi, 'đun sôi'],
  [/\breduce(?: the)? heat to low\b/gi, 'hạ lửa nhỏ'],
  [/\breduce(?: the)? heat to medium-low\b/gi, 'hạ lửa vừa nhỏ'],
  [/\breduce(?: the)? heat to medium\b/gi, 'hạ lửa vừa'],
  [/\breduce(?: the)? heat\b/gi, 'hạ nhỏ lửa'],
  [/\bturn(?: the)? heat down\b/gi, 'hạ nhỏ lửa'],
  [/\bover medium-high heat\b/gi, 'trên lửa vừa lớn'],
  [/\bover medium-low heat\b/gi, 'trên lửa vừa nhỏ'],
  [/\bover high heat\b/gi, 'trên lửa lớn'],
  [/\bover medium heat\b/gi, 'trên lửa vừa'],
  [/\bover low heat\b/gi, 'trên lửa nhỏ'],
  [/\bon medium-high heat\b/gi, 'ở lửa vừa lớn'],
  [/\bon high heat\b/gi, 'ở lửa lớn'],
  [/\bon medium heat\b/gi, 'ở lửa vừa'],
  [/\bon low heat\b/gi, 'ở lửa nhỏ'],
  [/\bin a large bowl\b/gi, 'trong một tô lớn'],
  [/\bin a medium bowl\b/gi, 'trong một tô vừa'],
  [/\bin a small bowl\b/gi, 'trong một chén nhỏ'],
  [/\bin a mixing bowl\b/gi, 'trong tô trộn'],
  [/\bin a large pot\b/gi, 'trong một nồi lớn'],
  [/\bin a saucepan\b/gi, 'trong nồi nhỏ'],
  [/\bin a large skillet\b/gi, 'trong chảo lớn'],
  [/\bin a large frying pan\b/gi, 'trong chảo chiên lớn'],
  [/\bin a frying pan\b/gi, 'trong chảo chiên'],
  [/\bin a large pan\b/gi, 'trong chảo lớn'],
  [/\bin a pan\b/gi, 'trong chảo'],
  [/\bin a wok\b/gi, 'trong chảo sâu lòng'],
  [/\bon a baking sheet\b/gi, 'lên khay nướng'],
  [/\bon a baking tray\b/gi, 'lên khay nướng'],
  [/\bin the preheated oven\b/gi, 'trong lò đã làm nóng'],
  [/\bin the oven\b/gi, 'trong lò nướng'],
  [/\bseason with salt and pepper\b/gi, 'nêm muối và tiêu vừa ăn'],
  [/\bseason to taste\b/gi, 'nêm nếm vừa khẩu vị'],
  [/\bseason well\b/gi, 'nêm gia vị đậm đà'],
  [/\buntil golden brown\b/gi, 'đến khi vàng ruộm'],
  [/\buntil golden\b/gi, 'đến khi chín vàng'],
  [/\buntil tender\b/gi, 'đến khi chín mềm'],
  [/\buntil softened\b/gi, 'đến khi mềm thơm'],
  [/\buntil fragrant\b/gi, 'đến khi dậy mùi thơm'],
  [/\buntil cooked through\b/gi, 'đến khi chín đều hoàn toàn'],
  [/\buntil thickened\b/gi, 'đến khi nước sốt sánh lại'],
  [/\buntil crispy\b/gi, 'đến khi giòn rụm'],
  [/\buntil melted\b/gi, 'đến khi tan chảy'],
  [/\bstirring occasionally\b/gi, 'thỉnh thoảng đảo đều'],
  [/\bstirring constantly\b/gi, 'đảo đều liên tục'],
  [/\bstirring well\b/gi, 'trộn thật đều'],
  [/\bstir well\b/gi, 'đảo đều tay'],
  [/\bstir to combine\b/gi, 'trộn đều các nguyên liệu'],
  [/\bmix well\b/gi, 'trộn đều'],
  [/\bwhisk together\b/gi, 'đánh đều cùng nhau'],
  [/\bset aside\b/gi, 'để sang một bên'],
  [/\bremove from(?: the)? heat\b/gi, 'tắt bếp và nhắc xuống'],
  [/\btake off the heat\b/gi, 'tắt bếp'],
  [/\bdrain well\b/gi, 'vớt ra để thật ráo nước'],
  [/\bdrain and rinse\b/gi, 'đổ ráo và xả sạch'],
  [/\bslice and serve hot\b/gi, 'Cắt miếng vừa ăn và thưởng thức khi còn nóng'],
  [/\bserve immediately\b/gi, 'Dọn ra và thưởng thức ngay khi còn nóng'],
  [/\bserve hot\b/gi, 'Dọn ra và thưởng thức khi còn nóng'],
  [/\bserve warm\b/gi, 'Dọn ra và thưởng thức khi còn ấm nóng'],
  [/\bserve with\b/gi, 'Dọn ăn kèm với'],
  [/\bgarnish with\b/gi, 'Rắc trang trí thêm'],
  [/\btop with\b/gi, 'Phủ lên trên với'],
  [/\bdrizzle with\b/gi, 'Rưới nhẹ thêm'],
  [/\bsprinkle with\b/gi, 'Rắc đều thêm'],
  [/\bmarinate for\b/gi, 'ướp trong khoảng'],
  [/\bsimmer for\b/gi, 'đun nhỏ lửa liu riu khoảng'],
  [/\bcook for\b/gi, 'nấu khoảng'],
  [/\bbake for\b/gi, 'nướng trong lò khoảng'],
  [/\broast for\b/gi, 'quay nướng khoảng'],
  [/\bfry for\b/gi, 'chiên khoảng'],
  [/\bstir-fry for\b/gi, 'xào lửa lớn khoảng'],
  [/\bboil for\b/gi, 'luộc khoảng'],
  [/\bsteam for\b/gi, 'hấp khoảng'],
  [/\blet(?: it)? rest for\b/gi, 'để nghỉ khoảng'],
  [/\blet(?: it)? cool\b/gi, 'để nguội bớt'],
  [/\bheat(?: the)? oil\b/gi, 'Đun nóng dầu ăn'],
  [/\bheat(?: the)? butter\b/gi, 'Đun tan chảy bơ'],
  [/\badd(?: the)?\b/gi, 'cho'],
  [/\bpour(?: in| over)?\b/gi, 'rưới/đổ'],
  [/\broll out\b/gi, 'cán mỏng'],
  [/\bspread\b/gi, 'phết đều'],
  [/\bplace\b/gi, 'đặt'],
  [/\btransfer\b/gi, 'chuyển sang'],
  [/\bcombine\b/gi, 'trộn đều'],
  [/\bcover and\b/gi, 'đậy nắp và'],
  [/\bminutes?\b/gi, 'phút'],
  [/\bmins?\b/gi, 'phút'],
  [/\bhours?\b/gi, 'giờ'],
  [/\bhrs?\b/gi, 'giờ'],
  [/\bseconds?\b/gi, 'giây'],
  [/\bsecs?\b/gi, 'giây'],
];

const STEP_VERB_WORDS: Record<string, string> = {
  heat: 'đun nóng',
  cook: 'nấu',
  simmer: 'đun liu riu',
  boil: 'luộc/đun sôi',
  fry: 'chiên',
  saute: 'xào',
  sauté: 'xào',
  bake: 'nướng',
  roast: 'quay nướng',
  grill: 'nướng vỉ',
  steam: 'hấp',
  sear: 'áp chảo',
  braise: 'kho hầm',
  stir: 'đảo đều',
  mix: 'trộn',
  toss: 'trộn đều',
  whisk: 'đánh đều',
  beat: 'đánh bông',
  chop: 'thái nhỏ',
  slice: 'thái lát',
  dice: 'cắt hạt lựu',
  mince: 'băm nhuyễn',
  peel: 'bóc vỏ',
  grate: 'bào sợi',
  crush: 'đập dập',
  rinse: 'rửa sạch',
  wash: 'rửa sạch',
  drain: 'để ráo',
  marinate: 'ướp',
  season: 'nêm nếm',
  taste: 'nêm thử',
  serve: 'dọn ra thưởng thức',
  garnish: 'trang trí',
  sprinkle: 'rắc',
  drizzle: 'rưới',
  cover: 'đậy nắp',
  uncover: 'mở nắp',
  flip: 'lật mặt',
  turn: 'trở mặt',
  remove: 'vớt ra',
  melt: 'đun chảy',
  cool: 'để nguội',
  chill: 'làm lạnh',
  preheat: 'làm nóng trước',
  oven: 'lò nướng',
  pan: 'chảo',
  skillet: 'chảo',
  pot: 'nồi',
  saucepan: 'nồi nhỏ',
  wok: 'chảo sâu lòng',
  bowl: 'tô',
  plate: 'đĩa',
  spoon: 'muỗng',
  knife: 'dao',
  lid: 'nắp vung',
  mixture: 'hỗn hợp',
  dough: 'khối bột',
  batter: 'bột pha',
  crust: 'vỏ bánh',
  pieces: 'miếng',
  chunks: 'khúc vừa ăn',
  strips: 'sợi dài',
  cubes: 'miếng vuông',
  until: 'cho đến khi',
  then: 'sau đó',
  about: 'khoảng',
  for: 'trong',
  into: 'vào',
  over: 'lên trên',
  with: 'với',
  and: 'và',
  or: 'hoặc',
  from: 'từ',
  remaining: 'còn lại',
  half: 'một nửa',
  both: 'cả hai',
  sides: 'mặt',
  side: 'mặt',
  evenly: 'đều tay',
  gently: 'nhẹ tay',
  carefully: 'cẩn thận',
  thoroughly: 'kỹ lưỡng',
  slowly: 'từ từ',
  immediately: 'ngay lập tức',
  together: 'cùng nhau',
  before: 'trước khi',
  after: 'sau khi',
  while: 'trong lúc',
  when: 'khi',
  if: 'nếu',
  needed: 'cần thiết',
  ready: 'sẵn sàng',
  hot: 'nóng',
  warm: 'ấm',
  cold: 'lạnh',
  thick: 'sánh đặc',
  smooth: 'mịn mượt',
  soft: 'mềm',
  tender: 'chín mềm',
  golden: 'vàng thơm',
  brown: 'vàng nâu',
  crispy: 'giòn rụm',
  the: '',
  a: '',
  an: '',
};

export function translateStepToVi(rawStep: string): string {
  const cleaned = rawStep.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  if (LEGACY_SYNC_DESC_RE.test(cleaned)) {
    return 'Sơ chế nguyên liệu sạch sẽ, chế biến và nêm nếm hài hòa theo khẩu vị gia đình, dọn nóng và thưởng thức.';
  }
  if (/^purée until smooth\.?$/i.test(cleaned)) return 'Xay đến khi mịn.';
  if (hasVietnameseText(cleaned)) return cleaned;

  let text = cleaned
    .replace(/\bin a (large )?bowl\b/gi, (_, large) => large ? 'trong tô lớn' : 'trong tô')
    .replace(/\bchill before serving\b/gi, 'để lạnh trước khi dùng')
    .replace(/\bblend the strawberries\b/gi, 'xay nhuyễn dâu tây')
    .replace(/\bfold in the cream and crushed meringue\b/gi, 'trộn nhẹ kem tươi và bánh trứng đường bóp vụn vào hỗn hợp')
    .replace(/\bgarnish with mint\b/gi, 'trang trí bằng bạc hà');

  // Chuyển độ F sang độ C nếu chưa có °C
  text = text.replace(/(\d{3})\s*°?\s*F\b(?!\s*\()/gi, (_m, fStr: string) => {
    const f = Number(fStr);
    const c = Math.round(((f - 32) * 5) / 9 / 5) * 5;
    return `${c}°C (${f}°F)`;
  });

  text = applyProtectedReplacements(text, SORTED_INGREDIENT_PHRASES, STEP_PHRASES, (lower) => {
    if (lower in INGREDIENT_WORDS) return INGREDIENT_WORDS[lower];
    if (lower in STEP_VERB_WORDS) return STEP_VERB_WORDS[lower];
    return undefined;
  });

  text = text
    .replace(/\s+,/g, ',')
    .replace(/\s+\./g, '.')
    .replace(/\s+;/g, ';')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return capitalizeSentence(text).replace(/([.!?]\s+)(\p{Ll})/gu, (_, space, letter) => space + letter.toUpperCase());
}

const CATEGORY_VI_PHRASE: Record<RecipeCategory, string> = {
  man: 'món mặn đậm đà',
  canh: 'món canh súp nóng hổi',
  xao: 'món xào thơm lừng',
  chay: 'món thanh đạm giàu rau củ',
  sang: 'món ăn sáng giàu năng lượng',
  trang_mieng: 'món tráng miệng thơm ngon',
};

const CATEGORY_EN_PHRASE: Record<RecipeCategory, string> = {
  man: 'savory main dish',
  canh: 'comforting soup',
  xao: 'flavorful stir-fry',
  chay: 'fresh plant-forward dish',
  sang: 'energizing breakfast dish',
  trang_mieng: 'sweet treat',
};

function cleanCountryVi(country: string | undefined): string {
  const raw = (country || '').trim();
  if (!raw || raw === 'Quốc tế' || raw === 'Cocktail') return '';
  // Bỏ phần tiếng Anh trong ngoặc (vd: "Ý (Italy)" -> "Ý") để câu văn tự nhiên
  return raw.replace(/\s*\([^)]+\)\s*/g, '').trim();
}

function cleanCountryEn(country: string | undefined): string {
  const raw = (country || '').trim();
  if (!raw || raw === 'Quốc tế' || raw === 'Cocktail') return '';
  if (/việt nam/i.test(raw)) return 'Vietnamese';
  if (/nhật bản|japan/i.test(raw)) return 'Japanese';
  if (/hàn quốc|korea/i.test(raw)) return 'Korean';
  if (/thái lan|thailand/i.test(raw)) return 'Thai';
  if (/trung quốc|china/i.test(raw)) return 'Chinese';
  if (/ấn độ|india/i.test(raw)) return 'Indian';
  if (/thổ nhĩ kỳ|turkey/i.test(raw)) return 'Turkish';
  if (/tây ban nha|spain/i.test(raw)) return 'Spanish';
  if (/hy lạp|greece/i.test(raw)) return 'Greek';
  if (/nga|russia/i.test(raw)) return 'Russian';
  if (/anh|uk|brit/i.test(raw)) return 'British';
  if (/pháp|france/i.test(raw)) return 'French';
  if (/đức|germany/i.test(raw)) return 'German';
  if (/ý|italy/i.test(raw)) return 'Italian';
  if (/mỹ|usa|america/i.test(raw)) return 'American';
  if (/maroc|morocco/i.test(raw)) return 'Moroccan';
  if (/mexico/i.test(raw)) return 'Mexican';
  if (/brazil/i.test(raw)) return 'Brazilian';
  if (/pakistan/i.test(raw)) return 'Pakistani';
  if (/philippines/i.test(raw)) return 'Filipino';
  if (/malaysia/i.test(raw)) return 'Malaysian';
  const paren = raw.match(/\(([^)]+)\)/);
  if (paren) return paren[1];
  return raw;
}

const GENERIC_DESC_ING_VI_RE =
  /^(nước lọc|nước|nước nóng|nước sôi|muối|muối ăn|muối biển|muối hạt|tiêu|tiêu đen|tiêu xay|dầu ăn|dầu thực vật|dầu ô liu|hành tỏi & rau thơm tươi|dầu ăn, muối, tiêu và gia vị nêm|nguyên liệu chính theo công thức gốc)$/i;

const GENERIC_DESC_ING_EN_RE =
  /^(water|boiling water|warm water|cold water|salt|sea salt|kosher salt|pepper|black pepper|oil|cooking oil|vegetable oil|olive oil|aromatics & herbs|oil & seasonings|main recipe ingredients)$/i;

const LEADING_PREP_RE = /^(?:bỏ da|không xương|tươi sống|đã nấu chín|xay|thái lát|băm nhỏ|cắt nhỏ|nguyên vỏ)$/i;

function cleanIngredientForDescriptionVi(raw: string): string {
  const withoutParens = raw.replace(/\([^)]*\)/g, ' ');
  const parts = withoutParens.split(',').map((p) => p.trim()).filter(Boolean);
  const picked =
    parts.length > 1 && LEADING_PREP_RE.test(parts[0])
      ? parts.slice(1).join(' ')
      : parts[0] || '';
  const base = picked
    .replace(/\b(?:florets|cubed|softened|halved|diced|sliced|chopped|minced|grated|beaten|melted|peeled|ground)\b/gi, '')
    .replace(/\bwhite đường\b/gi, 'đường trắng')
    .replace(/\bmì ý bản dẹt mì ý\b/gi, 'mì Ý bản dẹt')
    .replace(/^xay\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  return base.toLowerCase();
}

function extractHighlightsVi(ingredientsVi: Ingredient[], max = 4): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const ing of ingredientsVi) {
    const clean = cleanIngredientForDescriptionVi(ing.name || '');
    if (clean.length < 2 || clean.length > 34 || GENERIC_DESC_ING_VI_RE.test(clean)) continue;
    if (seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= max) break;
  }
  return out;
}

function extractHighlightsEn(ingredients: Ingredient[], max = 4): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const ing of ingredients) {
    const clean = (ing.nameEn || ing.name || '')
      .replace(/\([^)]*\)/g, ' ')
      .split(',')[0]
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
    if (clean.length < 2 || clean.length > 34 || GENERIC_DESC_ING_EN_RE.test(clean)) continue;
    if (seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= max) break;
  }
  return out;
}

function joinListVi(items: string[]): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  return `${items.slice(0, -1).join(', ')} và ${items[items.length - 1]}`;
}

function joinListEn(items: string[]): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

type DishProfileKind =
  | 'drink'
  | 'sweet_snack'
  | 'baked_sweet'
  | 'chilled_dessert'
  | 'sweet_breakfast'
  | 'salad'
  | 'cold_soup'
  | 'noodle_soup'
  | 'soup'
  | 'handheld'
  | 'pasta_noodle'
  | 'rice_porridge'
  | 'stew_curry'
  | 'baked_savory'
  | 'crispy_fried'
  | 'stir_fry'
  | 'steamed'
  | 'savory_default';

function detectDishProfile(
  titleVi: string,
  titleEn: string | undefined,
  category: RecipeCategory,
  steps?: CookingStep[]
): DishProfileKind {
  const titleNorm = normKey(`${titleVi} ${titleEn || ''}`);
  const stepsNorm = normKey((steps || []).map((s) => `${s.instruction} ${s.instructionEn || ''}`).join(' '));

  if (/\b(smoothie|lassi|mojito|caipirinha|martini|sake|otoso|cocktail|mocktail|sinh to|nuoc ep|tra sua|ca phe|thuc uong|drink|beverage|latte|fizz|shots?)\b/.test(titleNorm)) {
    return 'drink';
  }
  if (/\b(ajo blanco|gazpacho|sup lanh)\b/.test(titleNorm)) {
    return 'cold_soup';
  }
  const title = titleVi.normalize('NFC').toLowerCase();
  if (
    /(?:^|\s)kẹo(?:\s|$)/.test(title) ||
    /\b(oreo|truffle|brigadeiro|fudge|candy|bark|toffee|praline|cocoa dusted|phu bot ca cao|phu so co la|chocolate covered)\b/.test(titleNorm) ||
    (category === 'trang_mieng' && /\b(almond|hanh nhan)\b/.test(titleNorm))
  ) {
    return 'sweet_snack';
  }
  if (/^(kem|chè)(?:\s|$)/.test(title) || /\b(ice cream|pudding|mousse|tiramisu|cheesecake|flan|sorbet|gelato|trifle|delight mess|budino|panna cotta)\b/.test(titleNorm)) {
    return 'chilled_dessert';
  }
  if (/\b(pancake|waffle|dutch baby|banh kep|french toast|granola|oatmeal|yen mach)\b/.test(titleNorm)) {
    return 'sweet_breakfast';
  }
  if (category === 'trang_mieng' || /\b(cookie|banh quy|muffin|cake|banh ngot|pie|tart|brownie|gingerbread|banh gung|cinnamon roll|scone|cupcake|pastry|banh nuong ngot)\b/.test(titleNorm)) {
    return 'baked_sweet';
  }
  if (/\b(salad|goi(?! cuon)|slaw|salsa|ceviche)\b/.test(titleNorm)) {
    return 'salad';
  }
  if (/\b(pho(?! xao)|ramen|laksa|bun bo|bun rieu|bun ca|hu tieu|mi nuoc|noodle soup|banh canh)\b/.test(titleNorm)) {
    return 'noodle_soup';
  }
  if (category === 'canh' || /\b(soup|sup|canh|chowder|bisque|borscht|broth)\b/.test(titleNorm)) {
    return 'soup';
  }
  if (/\b(pizza|taco|wrap|fajita|enchilada|burrito|bruschetta|dosa|banh mi thit|banh xeo|banh bao|banh cuon|goi cuon|cha gio|ha cao|dumpling|spring roll|egg roll|sandwich|burger)\b/.test(titleNorm)) {
    return 'handheld';
  }
  if (/\b(bread|banh mi|rye|sourdough|focaccia|brioche|baguette)\b/.test(titleNorm)) {
    return 'baked_savory';
  }
  if (/\b(pasta|spaghetti|linguine|fettuccine|alfredo|carbonara|manicotti|lasagna|penne|macaroni|mi y|mi xao|pho xao|pad thai|pad see ew|pad kee mao|lo mein|udon|noodle)\b/.test(titleNorm)) {
    return 'pasta_noodle';
  }
  if (/\b(com|xoi|rice|biryani|bibimbap|paella|arroz|risotto|katsudon|congee|porridge)\b/.test(titleNorm) || (/\bchao\b/.test(titleNorm) && !/\bap chao\b/.test(titleNorm))) {
    return 'rice_porridge';
  }
  if (/\b(ca ri|curry|ham|kho|stew|tagine|rendang|braised|pot roast|asado|caldereta|mechado|casserole|moussaka|rim|dut lo|bourguignon)\b/.test(titleNorm)) {
    return 'stew_curry';
  }
  if (/\b(chien|ran|tempura|karaage|katsu|tonkatsu|crispy|fried|patatas bravas)\b/.test(titleNorm)) {
    return 'crispy_fried';
  }
  if (category === 'xao' || /\b(xao|stir fry|wok|saute)\b/.test(titleNorm)) {
    return 'stir_fry';
  }
  if (/\b(hap|steam)\b/.test(titleNorm)) {
    return 'steamed';
  }
  if (/\b(nuong|quay|roast|grill|kebab|skewer|bbq|baked)\b/.test(titleNorm) || /\b(preheat|oven|lo nuong|nuong trong lo)\b/.test(stepsNorm)) {
    return 'baked_savory';
  }
  return 'savory_default';
}

export function buildConsumerDescriptionVi(
  titleVi: string,
  category: RecipeCategory,
  country: string | undefined,
  ingredientsVi: Ingredient[],
  totalMinutes: number,
  servings: number,
  steps?: CookingStep[],
  titleEn?: string,
): string {
  const origin = cleanCountryVi(country);
  const titleKey = normKey(titleVi);
  const originKey = normKey(origin);
  const originFirstWord = originKey.split(' ')[0] || '';
  const titleAlreadyMentionsOrigin =
    Boolean(originKey) &&
    ((' ' + titleKey + ' ').includes(' ' + originKey + ' ') || (originFirstWord.length >= 4 && titleKey.split(' ').includes(originFirstWord)));
  const originTag = origin && !titleAlreadyMentionsOrigin ? ` kiểu ${origin}` : '';
  const highlights = extractHighlightsVi(ingredientsVi, 4);
  const ingList = joinListVi(highlights);
  const profile = detectDishProfile(titleVi, titleEn, category, steps);

  const metaBits: string[] = [];
  if (totalMinutes > 0) metaBits.push(`thời gian khoảng ${totalMinutes} phút`);
  if (servings > 0) metaBits.push(`khẩu phần ${servings} người`);
  const metaSentence = metaBits.length > 0 ? ` (${metaBits.join(', ')})` : '';

  switch (profile) {
    case 'drink':
      return ingList
        ? `${titleVi}${originTag} là thức uống thơm mát pha từ ${ingList}${metaSentence}, dùng lạnh hoặc thưởng thức thư giãn trong ngày.`
        : `${titleVi}${originTag} là thức uống dễ pha chế${metaSentence}, hương vị hài hòa và dễ uống.`;
    case 'sweet_snack':
      return ingList
        ? `${titleVi}${originTag} là món ngọt ăn vặt thơm bùi với ${ingList}${metaSentence}, thích hợp nhâm nhi nhẹ hoặc dùng cùng trà, cà phê.`
        : `${titleVi}${originTag} là món ngọt ăn vặt gọn nhẹ${metaSentence}, dễ làm tại nhà để nhâm nhi giữa buổi.`;
    case 'chilled_dessert':
      return ingList
        ? `${titleVi}${originTag} là món tráng miệng mịn béo từ ${ingList}${metaSentence}, thưởng thức mát lạnh sau bữa ăn rất dễ chịu.`
        : `${titleVi}${originTag} là món tráng miệng ngọt dịu${metaSentence}, thưởng thức ngon nhất khi để mát.`;
    case 'sweet_breakfast':
      return ingList
        ? `${titleVi}${originTag} là món bánh sáng thơm mềm làm từ ${ingList}${metaSentence}, hợp cho bữa sáng cuối tuần hoặc bữa xế.`
        : `${titleVi}${originTag} là món ăn sáng ngọt dịu, dễ làm${metaSentence}.`;
    case 'baked_sweet':
      return ingList
        ? `${titleVi}${originTag} nướng thơm lừng với ${ingList}${metaSentence}, phù hợp dùng làm món tráng miệng hoặc ăn kèm trà nóng.`
        : `${titleVi}${originTag} là món bánh ngọt nướng thơm${metaSentence}, hợp dùng tráng miệng hoặc bữa trà chiều.`;
    case 'salad':
      return ingList
        ? `${titleVi}${originTag} trộn tươi giòn từ ${ingList}${metaSentence}, vị thanh nhẹ thích hợp làm khai vị hoặc bữa ăn ít dầu mỡ.`
        : `${titleVi}${originTag} là món gỏi/salad tươi mát${metaSentence}, giúp cân bằng vị giác cho bữa ăn.`;
    case 'cold_soup':
      return ingList
        ? `${titleVi}${originTag} là món súp lạnh béo dịu xay mịn từ ${ingList}${metaSentence}, thưởng thức mát lành cho ngày nắng.`
        : `${titleVi}${originTag} là món súp lạnh thanh mát${metaSentence}.`;
    case 'noodle_soup':
      return ingList
        ? `${titleVi}${originTag} là món nước nóng hổi với nước dùng thơm ngọt và ${ingList}${metaSentence}, ăn nóng tròn vị.`
        : `${titleVi}${originTag} là món bún/mì nước nóng hổi${metaSentence}, dễ ăn vào bữa sáng hoặc bữa chính.`;
    case 'soup':
      return ingList
        ? `${titleVi}${originTag} là món canh/súp nóng ấm nấu từ ${ingList}${metaSentence}, vị ngọt thanh dễ ăn.`
        : `${titleVi}${originTag} là món canh/súp ấm bụng${metaSentence}, giúp bữa ăn thêm nhẹ nhàng.`;
    case 'handheld':
      return ingList
        ? `${titleVi}${originTag} kết hợp lớp vỏ vừa miệng cùng nhân ${ingList}${metaSentence}, tiện chia sẻ khi dùng nóng.`
        : `${titleVi}${originTag} có phần vỏ và nhân hài hòa${metaSentence}, tiện thưởng thức cho bữa chính hoặc tụ họp.`;
    case 'pasta_noodle':
      return ingList
        ? `${titleVi}${originTag} quyện đều hương vị giữa sợi mì cùng ${ingList}${metaSentence}, dùng nóng ngay sau khi chế biến.`
        : `${titleVi}${originTag} là món mì đậm đà${metaSentence}, ngon nhất khi thưởng thức lúc còn nóng.`;
    case 'rice_porridge':
      return ingList
        ? `${titleVi}${originTag} kết hợp hạt gạo dẻo thơm cùng ${ingList}${metaSentence}, đủ chất và chắc bụng.`
        : `${titleVi}${originTag} là món cơm/cháo nóng ấm${metaSentence}, dễ ăn và đủ năng lượng.`;
    case 'stew_curry':
      return ingList
        ? `${titleVi}${originTag} nấu mềm thấm đẫm gia vị với ${ingList}${metaSentence}, ăn nóng cùng cơm trắng hoặc bánh mì đều rất hợp.`
        : `${titleVi}${originTag} nấu chín mềm đậm đà${metaSentence}, thích hợp ăn nóng cùng cơm hoặc bánh mì.`;
    case 'crispy_fried':
      return ingList
        ? `${titleVi}${originTag} chiên vàng giòn bên ngoài, giữ độ ngọt mềm của ${ingList}${metaSentence}, thưởng thức ngon nhất lúc mới ra chảo.`
        : `${titleVi}${originTag} chiên giòn rụm, thơm nức${metaSentence}, ngon nhất khi ăn nóng.`;
    case 'stir_fry':
      return ingList
        ? `${titleVi}${originTag} xào nhanh trên lửa lớn để giữ độ tươi giòn của ${ingList}${metaSentence}, ăn nóng rất bắt vị.`
        : `${titleVi}${originTag} là món xào thơm gọn${metaSentence}, giữ trọn độ tươi của nguyên liệu.`;
    case 'steamed':
      return ingList
        ? `${titleVi}${originTag} hấp chín thanh ngọt, giữ trọn vị tự nhiên từ ${ingList}${metaSentence}, ít dầu mỡ và dễ tiêu.`
        : `${titleVi}${originTag} chế biến theo cách hấp thanh đạm${metaSentence}, giữ vị ngọt tự nhiên.`;
    case 'baked_savory':
      return ingList
        ? `${titleVi}${originTag} nướng vàng dậy mùi thơm từ ${ingList}${metaSentence}, dùng nóng cho bữa chính hoặc dịp sum họp.`
        : `${titleVi}${originTag} nướng chín thơm đều${metaSentence}, hấp dẫn khi dọn nóng.`;
    default:
      if (category === 'chay') {
        return ingList
          ? `${titleVi}${originTag} là món thanh đạm giàu rau củ với ${ingList}${metaSentence}, nhẹ bụng mà vẫn tròn vị.`
          : `${titleVi}${originTag} là món chay thanh nhẹ${metaSentence}.`;
      }
      if (category === 'sang') {
        return ingList
          ? `${titleVi}${originTag} là lựa chọn bữa sáng gọn gàng với ${ingList}${metaSentence}, giúp nạp năng lượng nhanh đầu ngày.`
          : `${titleVi}${originTag} là món ăn sáng tiện lợi${metaSentence}.`;
      }
      return ingList
        ? `${titleVi}${originTag} chế biến đậm vị từ ${ingList}${metaSentence}, thích hợp dùng nóng cho bữa chính.`
        : `${titleVi}${originTag} là món chính đậm đà${metaSentence}, dễ nấu tại bếp nhà.`;
  }
}

export function buildConsumerDescriptionEn(
  titleEn: string,
  category: RecipeCategory,
  country: string | undefined,
  ingredients: Ingredient[],
  totalMinutes: number,
  servings: number,
  steps?: CookingStep[],
): string {
  const origin = cleanCountryEn(country);
  const originPrefix = origin ? `${origin} ` : '';
  const highlights = extractHighlightsEn(ingredients, 4);
  const ingList = joinListEn(highlights);
  const profile = detectDishProfile(titleEn, titleEn, category, steps);

  const metaBits: string[] = [];
  if (totalMinutes > 0) metaBits.push(`about ${totalMinutes} min`);
  if (servings > 0) metaBits.push(`serves ${servings}`);
  const metaTail = metaBits.length > 0 ? ` (${metaBits.join(', ')})` : '';

  const withIng = ingList ? ` featuring ${ingList}` : '';
  switch (profile) {
    case 'drink':
      return `${titleEn} is a refreshing ${originPrefix}drink${withIng}${metaTail}.`;
    case 'sweet_snack':
      return `${titleEn} is a bite-sized ${originPrefix}sweet snack${withIng}${metaTail}, ideal for quick snacking or pairing with coffee and tea.`;
    case 'chilled_dessert':
      return `${titleEn} is a smooth ${originPrefix}dessert${withIng}${metaTail}, best enjoyed chilled.`;
    case 'sweet_breakfast':
      return `${titleEn} is a warm ${originPrefix}breakfast bake${withIng}${metaTail}.`;
    case 'baked_sweet':
      return `${titleEn} is a fragrant ${originPrefix}baked treat${withIng}${metaTail}, great for dessert or an afternoon snack.`;
    case 'salad':
      return `${titleEn} is a crisp ${originPrefix}salad${withIng}${metaTail}, light enough for a starter or fresh meal.`;
    case 'cold_soup':
      return `${titleEn} is a chilled ${originPrefix}soup${withIng}${metaTail}.`;
    case 'noodle_soup':
      return `${titleEn} is a steaming ${originPrefix}noodle soup${withIng}${metaTail}.`;
    case 'soup':
      return `${titleEn} is a comforting ${originPrefix}soup${withIng}${metaTail}.`;
    case 'handheld':
      return `${titleEn} pairs a satisfying crust or wrap with ${ingList || 'fresh fillings'}${metaTail}.`;
    case 'pasta_noodle':
      return `${titleEn} tosses tender noodles${withIng}${metaTail}, best served hot.`;
    case 'rice_porridge':
      return `${titleEn} is a hearty ${originPrefix}rice dish${withIng}${metaTail}.`;
    case 'stew_curry':
      return `${titleEn} is a rich, slow-simmered ${originPrefix}dish${withIng}${metaTail}, great over steamed rice or with bread.`;
    case 'crispy_fried':
      return `${titleEn} is fried golden and crisp${withIng}${metaTail}, best enjoyed right away.`;
    case 'stir_fry':
      return `${titleEn} is a quick high-heat ${originPrefix}stir-fry${withIng}${metaTail}.`;
    case 'steamed':
      return `${titleEn} is gently steamed${withIng}${metaTail} for clean, natural flavor.`;
    case 'baked_savory':
      return `${titleEn} is roasted until golden and aromatic${withIng}${metaTail}.`;
    default: {
      const catLabel = CATEGORY_EN_PHRASE[category] || 'dish';
      return `${titleEn} is a ${originPrefix}${catLabel}${withIng}${metaTail}.`;
    }
  }
}

export function localizeIngredient(ing: Ingredient): Ingredient {
  const rawName = (ing.name || '').trim();
  const rawNameEn = (ing.nameEn || '').trim();
  const rawAmount = (ing.amount || '').trim();
  const rawUnit = (ing.unit || '').trim();

  // Giữ bản tiếng Anh gốc (nếu name đang là tiếng Anh thì dùng làm nameEn)
  const nameEn = rawNameEn || (!hasVietnameseText(rawName) ? rawName : rawName);
  const nameVi = hasVietnameseText(rawName) && !textHasUntranslatedEnglish(rawName, 'ingredient')
    ? rawName : translateIngredientNameToVi(nameEn);

  // Tách đơn vị nếu amount chứa cả số lẫn đơn vị tiếng Anh (vd: "2 tbsp" + unit: "")
  let amount = rawAmount;
  let unit = rawUnit;
  if (!unit && amount) {
    const match = amount.match(/^(\d+(?:[.,/]\d+)?(?:\s+\d+\/\d+)?)\s*([a-zA-Z]+(?:\s+[a-zA-Z]+)?)$/);
    if (match) {
      const candidateUnit = match[2].trim().toLowerCase();
      if (candidateUnit in UNIT_EN_TO_VI) {
        amount = match[1].trim();
        unit = UNIT_EN_TO_VI[candidateUnit];
      }
    }
  }

  unit = formatIngredientUnit(unit, 'vi');
  amount = localizeMeasureTextVi(amount);

  return {
    ...ing,
    name: nameVi || rawName,
    nameEn: nameEn || nameVi,
    amount,
    unit,
  };
}

export function localizeStep(step: CookingStep): CookingStep {
  const rawVi = (step.instruction || '').trim();
  const rawEn = (step.instructionEn || '').trim();
  const instructionEn = rawEn || rawVi;
  const instructionVi =
    hasVietnameseText(rawVi) && !LEGACY_SYNC_DESC_RE.test(rawVi)
      ? rawVi
      : translateStepToVi(rawEn || rawVi);
  return {
    ...step,
    instruction: instructionVi,
    instructionEn: LEGACY_SYNC_DESC_RE.test(instructionEn)
      ? 'Prepare ingredients, cook until tender, season to taste and serve warm.'
      : instructionEn,
  };
}

const TAG_EN_TO_VI: Record<string, string> = {
  dinner: 'Bữa tối',
  lunch: 'Bữa trưa',
  breakfast: 'Bữa sáng',
  brunch: 'Bữa sáng muộn',
  dessert: 'Tráng miệng',
  desserts: 'Tráng miệng',
  'main dish': 'Món chính',
  'main dishes': 'Món chính',
  'main course': 'Món chính',
  mainmeal: 'Món chính',
  'side dish': 'Món ăn kèm',
  'side dishes': 'Món ăn kèm',
  side: 'Món ăn kèm',
  starter: 'Khai vị',
  appetizer: 'Khai vị',
  appetizers: 'Khai vị',
  snack: 'Ăn vặt',
  snacks: 'Ăn vặt',
  'easy recipes': 'Dễ làm',
  easy: 'Dễ làm',
  quick: 'Nấu nhanh',
  'quick & easy': 'Nhanh gọn',
  healthy: 'Lành mạnh',
  vegan: 'Thuần chay',
  vegetarian: 'Món chay',
  'gluten free': 'Không gluten',
  'gluten-free': 'Không gluten',
  'dairy free': 'Không sữa',
  'dairy-free': 'Không sữa',
  baking: 'Bánh nướng',
  cake: 'Bánh ngọt',
  pie: 'Bánh nướng',
  tart: 'Bánh tart',
  sweet: 'Món ngọt',
  chocolate: 'Sô cô la',
  soup: 'Canh & Súp',
  soups: 'Canh & Súp',
  stew: 'Món hầm',
  curry: 'Cà ri',
  pasta: 'Mì Ý',
  noodles: 'Món mì',
  rice: 'Món cơm',
  salad: 'Salad',
  salads: 'Salad',
  seafood: 'Hải sản',
  fish: 'Món cá',
  chicken: 'Món gà',
  beef: 'Món bò',
  pork: 'Món heo',
  lamb: 'Món cừu',
  meat: 'Món thịt',
  spicy: 'Vị cay',
  bbq: 'Món nướng',
  grill: 'Món nướng',
  roast: 'Quay nướng',
  fried: 'Chiên giòn',
  'stir fry': 'Món xào',
  'stir-fry': 'Món xào',
  sauce: 'Nước sốt',
  sauces: 'Nước sốt',
  drink: 'Đồ uống',
  drinks: 'Đồ uống',
  beverage: 'Đồ uống',
  smoothie: 'Sinh tố',
  'one pot': 'Nấu 1 nồi',
  'sheet pan': 'Nướng khay',
  'slow cooker': 'Nồi nấu chậm',
  'air fryer': 'Nồi chiên không dầu',
  budget: 'Tiết kiệm',
  cheap: 'Tiết kiệm',
  savory: 'Món mặn',
  savoury: 'Món mặn',
  nutty: 'Béo bùi',
  fruity: 'Trái cây',
  warming: 'Ấm bụng',
  comfort: 'Cơm nhà',
  holiday: 'Dịp lễ',
  christmas: 'Giáng sinh',
  summer: 'Mùa hè',
  winter: 'Mùa đông',
  autumn: 'Mùa thu',
  spring: 'Mùa xuân',
  traditional: 'Truyền thống',
  classic: 'Cổ điển',
  streetfood: 'Ẩm thực đường phố',
  'street food': 'Ẩm thực đường phố',
};

const DROP_ENGLISH_TAGS = new Set([
  'themealdb',
  'github',
  'uncategorized',
  'recipes',
  'recipe',
  'food',
  'posts',
  'blog',
]);

export function translateTagToVi(tag: string): string | null {
  const clean = (tag || '').trim();
  if (!clean) return null;
  const lower = clean.toLowerCase();
  if (DROP_ENGLISH_TAGS.has(lower)) return null;
  if (hasVietnameseText(clean)) return clean;
  if (lower in TAG_EN_TO_VI) return TAG_EN_TO_VI[lower];
  return clean;
}

const ENGLISH_FUNCTION_WORDS = new Set([
  'the', 'of', 'is', 'it', 'that', 'for', 'from', 'with', 'until',
  'then', 'next', 'first', 'second', 'finally', 'into', 'onto', 'over', 'under', 'about', 'around', 'through', 'while',
  'when', 'before', 'after', 'very', 'your', 'their', 'them', 'they', 'this',
  'these', 'each', 'all', 'both', 'other', 'more', 'most', 'some', 'any', 'are',
  'been', 'being', 'have', 'has', 'had', 'does', 'did', 'will',
  'would', 'should', 'could', 'just', 'only', 'also', 'still', 'back',
  'out', 'off', 'up', 'down', 'again', 'once', 'here', 'there', 'where',
  'make', 'take', 'put', 'let', 'set', 'get', 'use', 'using', 'following',
  'pack', 'instructions', 'browned', 'beaten', 'thin', 'thick', 'large', 'small',
  'medium', 'high', 'low', 'add', 'cook', 'cooking', 'heat', 'stir', 'fry', 'bake', 'roast',
  'serve', 'place', 'transfer', 'pour', 'whisk', 'chop', 'slice', 'mix', 'combine',
  'remove', 'drain', 'season', 'preheat', 'minutes', 'mins', 'hours',
  'vegetables', 'vegetable', 'wine', 'and', 'leaves', 'seeds', 'powder',
  'thinly', 'finely', 'roughly', 'lightly', 'juice', 'zest', 'pulp',
  'tbsp', 'tblsp', 'tsp', 'ounces', 'ounce', 'pounds', 'pound', 'skillet', 'saucepan', 'frying',
]);

const ALLOWED_CULINARY_LOANWORDS = new Set([
  'fraiche', 'marnier', 'bonnet', 'queso', 'gem', 'monterey', 'martini', 'edward',
  'dal', 'kuih', 'muka', 'baingan', 'kasuri', 'arnhemse', 'choi', 'goreng',
  'morton', 'diamond', 'bay', 'medames', 'bravas', 'caprese', 'ivy', 'kecap',
  'sherry',
  'pizza', 'pasta', 'salad', 'ramen', 'sushi', 'kimchi', 'curry', 'pesto', 'salsa',
  'taco', 'tacos', 'mojito', 'lassi', 'matcha', 'miso', 'udon', 'soba', 'bento',
  'teriyaki', 'tempura', 'tonkatsu', 'katsudon', 'karaage', 'bibimbap', 'bulgogi',
  'kimchi', 'gochujang', 'tiramisu', 'risotto', 'lasagna', 'spaghetti', 'linguine',
  'fettuccine', 'gnocchi', 'ravioli', 'macaroni', 'penne', 'carbonara', 'bolognese',
  'bruschetta', 'focaccia', 'ciabatta', 'baguette', 'croissant', 'brioche', 'crepe',
  'quiche', 'ratatouille', 'bourguignon', 'bouillabaisse', 'paella', 'tapas', 'churros',
  'gazpacho', 'burrito', 'quesadilla', 'enchilada', 'enchiladas', 'fajitas', 'guacamole',
  'nachos', 'ceviche', 'empanada', 'hummus', 'falafel', 'shawarma', 'kebab', 'kebabs',
  'couscous', 'tagine', 'shakshuka', 'moussaka', 'tzatziki', 'baklava', 'biryani',
  'tikka', 'masala', 'korma', 'vindaloo', 'naan', 'roti', 'dosa', 'samosa', 'paneer',
  'satay', 'rendang', 'laksa', 'pad', 'thai', 'tom', 'yum', 'pho', 'banh', 'bun',
  'cheddar', 'mozzarella', 'parmesan', 'ricotta', 'feta', 'gouda', 'brie', 'mascarpone',
  'halloumi', 'gorgonzola', 'prosciutto', 'chorizo', 'salami', 'pepperoni', 'bacon',
  'tofu', 'edamame', 'nori', 'wasabi', 'mirin', 'sake', 'dashi', 'sriracha', 'hoisin',
  'worcestershire', 'tabasco', 'mayonnaise', 'mayo', 'ketchup', 'caramel', 'vanilla',
  'cocoa', 'chocolate', 'brownie', 'muffin', 'cupcake', 'pancake', 'waffle', 'donut',
  'pudding', 'mousse', 'sorbet', 'gelato', 'cheesecake', 'macaron', 'tart', 'pie',
  'bbq', 'steak', 'burger', 'sandwich', 'hotdog', 'smoothie', 'latte', 'espresso',
  'cappuccino', 'cocktail', 'mocktail', 'cajun', 'paprika', 'oregano', 'thyme',
  'rosemary', 'basil', 'sage', 'saffron', 'cardamom', 'garam', 'sumac', 'zaatar',
  'quinoa', 'chia', 'oat', 'avocado', 'broccoli', 'asparagus', 'eat', 'clean', 'detox',
  'healthy', 'keto', 'vegan', 'gluten', 'omega', 'protein', 'calo', 'kcal', 'ml', 'kg', 'cm',
]);

/** Kiểm tra một đoạn văn bản vẫn còn từ tiếng Anh chưa được Việt hóa tự nhiên. */
export function textHasUntranslatedEnglish(text: string | undefined | null, mode: 'title' | 'ingredient' | 'step'): boolean {
  const clean = (text || '').trim();
  if (!clean) return false;
  if (/(?<!\p{L})(?:halved|crumbled|clear|dressing|shredded|deveined|softened|peeled|chopped|fold in|the|until|with|sprigs|garnish|whisk|stir|simmer|add|chill|serve|mix|blend|preheat|bake|boil|pour|remove|heat|cook|toss|slice|drain|rinse)(?!\p{L})/iu.test(clean)) return true;
  const withoutParens = clean.replace(/\([^)]*\)/g, ' ');
  const tokens = withoutParens.match(/(?<!\p{L})[A-Za-z][A-Za-z'-]*(?!\p{L})/gu) ?? [];
  if (tokens.length === 0) return false;

  const nonLoan = tokens
    .map((w) => w.toLowerCase())
    .filter((w) => w.length >= 2 && !ALLOWED_CULINARY_LOANWORDS.has(w));
  if (nonLoan.length === 0) return false;

  const hasVi = hasVietnameseText(withoutParens);

  if (mode === 'step') {
    const fnHits = nonLoan.filter((w) => ENGLISH_FUNCTION_WORDS.has(w)).length;
    if (!hasVi) return fnHits >= 1 || nonLoan.length >= 3;
    // Khi câu đã có dấu tiếng Việt, chỉ coi là sót tiếng Anh khi xuất hiện các từ tiếng Anh đặc trưng
    // (không nhầm với từ tiếng Việt không dấu như "cho", "sau", "khi", "cao", "hai", "trong").
    return fnHits >= 2;
  }

  if (mode === 'title') {
    const englishDishCue = (w: string) =>
      ENGLISH_FUNCTION_WORDS.has(w) ||
      /^(stir|roasted|baked|grilled|fried|creamy|spicy|easy|quick|homemade|skillet|casserole|stuffed|braised|crispy|tangy|sticky|sweet|sour|honey|garlic|butter|lemon|lime|chicken|beef|pork|lamb|prawn|shrimp|salmon|fish|soup|stew|cake|pie|bread|noodles|rice|style|recipe)$/i.test(
        w
      );
    if (!hasVi) return nonLoan.some(englishDishCue);
    return nonLoan.some(englishDishCue);
  }

  // ingredient / measure
  const englishIngCue = (w: string) =>
    ENGLISH_FUNCTION_WORDS.has(w) ||
    /^(tblsp|tbsp|tsp|ounces?|pounds?|beaten|chopped|sliced|diced|minced|grated|peeled|zest|pulp|paste|pastry|flour|oil|sauce|cream|cheese|butter|pepper|salt|onion|garlic|ginger|lemon|lime|orange|chicken|beef|pork|lamb|fish|prawn|shrimp|courgettes?|aubergines?|carrots?|julienned|sauteed|black|red|yellow|green|white|golden|brown|dark|light|sweet|sour|fresh|dried|frozen|whole|ground|cooking|wine|leaves|leaf|seeds|seed|powder|thinly|finely|roughly|lightly|juice|and|french|italian|greek|indian|chinese|japanese|korean|spanish|mexican)$/i.test(
      w
    );
  if (!hasVi) return nonLoan.some(englishIngCue);
  return nonLoan.some(englishIngCue);
}

/**
 * Xác định công thức tự đồng bộ / quốc tế có cần dịch tự động sang tiếng Việt chuẩn hay không.
 * Bỏ qua công thức do người dùng tự tạo (isCustom).
 */
export function recipeNeedsVietnameseTranslation(recipe: Recipe): boolean {
  if (!recipe || recipe.isCustom) return false;
  if (LEGACY_SYNC_DESC_RE.test(recipe.description || '')) return true;
  if (textHasUntranslatedEnglish(recipe.title, 'title')) return true;
  if (textHasUntranslatedEnglish(recipe.description, 'step')) return true;
  if (
    recipe.ingredients.some(
      (i) =>
        textHasUntranslatedEnglish(i.name, 'ingredient') ||
        textHasUntranslatedEnglish(i.amount, 'ingredient') ||
        textHasUntranslatedEnglish(i.unit, 'ingredient')
    )
  ) {
    return true;
  }
  if (recipe.steps.some((s) => textHasUntranslatedEnglish(s.instruction, 'step'))) return true;
  if (
    (recipe.tags || []).some((tag) => {
      const clean = tag.trim();
      if (!clean) return false;
      const mapped = translateTagToVi(clean);
      return mapped !== clean;
    })
  ) {
    return true;
  }
  return false;
}

export function needsRecipeLocalization(recipe: Recipe): boolean {
  if (!recipe) return false;
  if (!recipe.isCustom && recipe.source && recipeNeedsVietnameseTranslation(recipe)) return true;
  if (!hasVietnameseText(recipe.title)) return true;
  if (!hasVietnameseText(recipe.description) || LEGACY_SYNC_DESC_RE.test(recipe.description || '')) return true;
  if (LEGACY_SYNC_DESC_RE.test(recipe.descriptionEn || '')) return true;
  if (recipe.ingredients.some((i) => !hasVietnameseText(i.name) || !i.nameEn)) return true;
  if (recipe.steps.some((s) => !hasVietnameseText(s.instruction) || LEGACY_SYNC_DESC_RE.test(s.instruction))) return true;
  if ((recipe.tags || []).some((tag) => {
    const mapped = translateTagToVi(tag);
    return mapped !== tag.trim();
  })) {
    return true;
  }
  return false;
}

function hasUntranslatedPhrase(vi: string, en: string): boolean {
  const source = en.toLowerCase();
  const words = vi.toLowerCase().match(/\p{L}+/gu) ?? [];
  return words.some((word, index) => {
    const next = words[index + 1];
    return next && /^[a-z]{3,}$/.test(word) && /^[a-z]{3,}$/.test(next)
      && !ALLOWED_CULINARY_LOANWORDS.has(word) && !ALLOWED_CULINARY_LOANWORDS.has(next)
      && source.includes(word + ' ' + next);
  });
}

export function hasVietnameseRecipeContent(recipe: Recipe): boolean {
  return recipe.ingredients.length > 0 && recipe.steps.length > 0 &&
    hasVietnameseText(recipe.description) &&
    recipe.ingredients.every(ing => ing.name.trim() && !hasUntranslatedPhrase(ing.name, ing.nameEn || '')) &&
    recipe.steps.every(step => hasVietnameseText(step.instruction) && step.instruction !== step.instructionEn &&
      !hasUntranslatedPhrase(step.instruction, step.instructionEn || '')) &&
    !recipeNeedsVietnameseTranslation(recipe);
}

/**
 * Chuẩn hóa song ngữ một công thức bất kỳ:
 * - Đảm bảo `title`, `description`, `ingredients[].name`, `ingredients[].unit`, `steps[].instruction` là tiếng Việt chuẩn, hấp dẫn.
 * - Đảm bảo `titleEn`, `descriptionEn`, `ingredients[].nameEn`, `steps[].instructionEn` là tiếng Anh sạch, không chứa chuỗi kỹ thuật.
 * - Không làm thay đổi công thức tiếng Việt đã được biên soạn sẵn.
 */
const localizedRecipeCache = new WeakMap<Recipe, Recipe>();

/** Đánh dấu danh sách công thức đã được chuẩn hóa song ngữ sẵn (tránh chạy lại regex lúc khởi chạy). */
export function markRecipesLocalized(recipes: readonly Recipe[]): void {
  for (const r of recipes) {
    localizedRecipeCache.set(r, r);
  }
}

export function localizeRecipe(recipe: Recipe): Recipe {
  if (recipe && isOssoBuco(recipe)) return applyOssoBuco(recipe);
  if (recipe && isDinnerPartyPotRoast(recipe)) return applyDinnerPartyPotRoast(recipe);
  const cached = localizedRecipeCache.get(recipe);
  if (cached) return cached;
  if (!needsRecipeLocalization(recipe)) {
    const checked = applyVietnameseReview(reviewMealDb(recipe));
    localizedRecipeCache.set(recipe, checked);
    return checked;
  }

  const originalTitleEn = (recipe.titleEn || recipe.title || '').trim();
  const titleVi = hasVietnameseText(recipe.title)
    ? recipe.title.trim()
    : translateDishTitleToVi(originalTitleEn);
  const titleEn = originalTitleEn || titleVi;

  const localizedIngredients = recipe.ingredients.map(localizeIngredient);
  const localizedSteps = recipe.steps.map(localizeStep);
  const totalMinutes = (recipe.prepTimeMinutes || 0) + (recipe.cookTimeMinutes || 0);

  const descriptionViNeedsRebuild =
    !hasVietnameseText(recipe.description) || LEGACY_SYNC_DESC_RE.test(recipe.description || '');
  const descriptionEnNeedsRebuild =
    !recipe.descriptionEn?.trim() || LEGACY_SYNC_DESC_RE.test(recipe.descriptionEn || '');

  const descriptionVi = descriptionViNeedsRebuild
    ? buildConsumerDescriptionVi(
        titleVi,
        recipe.category,
        recipe.country,
        localizedIngredients,
        totalMinutes,
        recipe.servings,
        localizedSteps,
        titleEn,
      )
    : recipe.description;

  const descriptionEn = descriptionEnNeedsRebuild
    ? buildConsumerDescriptionEn(
        titleEn,
        recipe.category,
        recipe.country,
        localizedIngredients,
        totalMinutes,
        recipe.servings,
        localizedSteps,
      )
    : recipe.descriptionEn;

  // Dọn tag kỹ thuật (TheMealDB / GitHub) và Việt hóa các tag tiếng Anh phổ biến
  const cleanedTags = Array.from(
    new Set(
      (recipe.tags || [])
        .map((tag) => translateTagToVi(tag))
        .filter((tag): tag is string => Boolean(tag))
    )
  );

  const result: Recipe = {
    ...recipe,
    title: titleVi,
    titleEn,
    description: descriptionVi,
    descriptionEn,
    ingredients: localizedIngredients,
    steps: localizedSteps,
    tags: cleanedTags.length > 0 ? cleanedTags : [recipe.country || 'Quốc tế'],
  };
  const checked = applyVietnameseReview(reviewMealDb(result, recipe.ingredients.map(i => i.unit ? '' : i.amount)));
  localizedRecipeCache.set(recipe, checked);
  localizedRecipeCache.set(checked, checked);
  return checked;
}
