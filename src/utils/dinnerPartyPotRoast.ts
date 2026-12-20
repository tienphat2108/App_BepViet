import type { Ingredient, Recipe } from '../types';

// Smitten Kitchen, Dinner Party Pot Roast, 15/12/2026.
export function isDinnerPartyPotRoast(recipe: Recipe): boolean {
  return !recipe.isCustom && recipe.source?.provider === 'world-rss' &&
    /^https?:\/\/(?:www\.)?smittenkitchen\.com\/2026\/12\/dinner-party-pot-roast\/?(?:[?#].*)?$/i.test(recipe.source.url);
}

const ingredients: [string, string, string, string, Ingredient['aisle']][] = [
  ['Thịt vai bò rút xương, buộc gọn bằng dây bếp', 'Tied boneless beef chuck', '1,36-1,59', 'kg', 'meat'],
  ['Dầu ăn', 'Cooking oil', 'vừa đủ láng nồi', '', 'pantry'],
  ['Muối kosher Diamond cho phần bò hầm', 'Diamond kosher salt for braising', '4-4,5', 'thìa cà phê', 'spice'],
  ['Tiêu đen mới xay', 'Black pepper', 'vừa ăn', '', 'spice'],
  ['Hành tây vàng, thái hạt lựu', 'Diced yellow onion', '1', 'củ lớn', 'vegetable'],
  ['Tỏi đập dập hoặc băm', 'Minced garlic', '3', 'tép', 'vegetable'],
  ['Cà chua đóng hộp cắt hạt lựu hoặc nghiền', 'Canned chopped tomatoes', '425', 'g', 'pantry'],
  ['Rượu vang đỏ', 'Red wine', '1', 'cốc Mỹ', 'pantry'],
  ['Nước dùng bò', 'Beef stock', '2', 'cốc Mỹ', 'pantry'],
  ['Cỏ xạ hương', 'Thyme', 'vài', 'nhánh', 'spice'],
  ['Lá nguyệt quế', 'Bay leaf', '1', 'lá', 'spice'],
  ['Cà rốt nhiều màu', 'Rainbow carrots', '454', 'g', 'vegetable'],
  ['Kem chua', 'Sour cream', '1', 'cốc Mỹ', 'pantry'],
  ['Cải ngựa chế biến sẵn', 'Prepared horseradish', '2', 'thìa canh', 'spice'],
  ['Muối và tiêu cho sốt kem', 'Salt and pepper for cream', 'vừa ăn', '', 'spice'],
  ['Mùi tây thái nhỏ', 'Chopped parsley', '1', 'nắm', 'vegetable'],
  ['Khoai tây nghiền', 'Mashed potatoes', 'ăn kèm', '', 'vegetable'],
];

const steps = [
  ['Làm nóng lò ở 325°F (khoảng 163°C). Đong riêng 4 thìa cà phê muối kosher Diamond cho 1,36 kg thịt hoặc 4,5 thìa cà phê cho 1,59 kg. Nếu dùng muối khác, bắt đầu với một nửa lượng này. Lấy một phần muối và tiêu xoa đều khắp miếng bò.', 'Preheat to 325°F. Set aside 4 tsp Diamond kosher salt for 1.36 kg beef or 4.5 tsp for 1.59 kg, starting with half for other brands. Rub beef with some salt and pepper.'],
  ['Đun nồi gang chịu nhiệt dung tích khoảng 4-5 lít trên lửa vừa lớn. Khi nồi thật nóng, láng dầu rồi áp chảo thịt khoảng 10 phút cho vàng đều các mặt. Gắp thịt ra đĩa.', 'Heat an ovenproof Dutch oven over medium-high heat. Oil lightly, sear beef all over for about 10 minutes and set aside.'],
  ['Cho hành tây vào nồi, nêm chút muối đã đong và tiêu. Xào 5-7 phút đến khi hành mềm và hơi vàng ở mép. Thêm tỏi, đảo 1 phút.', 'Season and soften onion for 5-7 minutes until lightly browned. Stir in garlic for a minute.'],
  ['Rót vang vào, cạo nhẹ lớp cháy vàng dưới đáy nồi. Đun liu riu đến khi vang còn một phần ba. Thêm cà chua và nước dùng bò, đun cho sôi nhẹ rồi cho nốt phần muối đã đong và thêm tiêu.', 'Deglaze with wine and simmer down to one third. Add tomatoes and stock, bring to a gentle bubble and add remaining salt and more pepper.'],
  ['Cho thịt và nước thịt trên đĩa trở lại nồi. Thêm cỏ xạ hương và lá nguyệt quế, đậy kín rồi hầm trong lò 2 giờ.', 'Return beef and juices, add herbs and braise covered in the oven for 2 hours.'],
  ['Chà sạch cà rốt, cắt bỏ hai đầu và bổ đôi củ to. Cho vào nồi, đậy lại và hầm thêm 1 giờ. Nếu dùng nĩa chưa tách thịt dễ dàng, hầm tiếp tối đa 1 giờ nữa, kiểm tra sau mỗi 30 phút.', 'Trim and scrub carrots, halving thick ones. Add and braise covered for another hour. If beef is not fork-tender, continue for up to an hour in 30-minute intervals.'],
  ['Gắp thịt ra thớt, tháo dây và thái ngang thớ thành lát dày khoảng 2,5 cm. Bỏ lá nguyệt quế và cành xạ hương. Hớt bớt mỡ nếu cần. Muốn sốt mịn, gắp cà rốt ra rồi xay nước hầm bằng máy xay cầm tay.', 'Untie beef and slice across the grain about an inch thick. Remove herbs and skim excess fat. For smooth gravy, lift out carrots and blend the liquid.'],
  ['Nếm lại nước hầm, cho thịt và cà rốt trở lại nồi, hâm nhẹ 5 phút. Trộn kem chua với cải ngựa, nêm muối tiêu vừa ăn. Xếp thịt và cà rốt lên khoai tây nghiền, chan nước hầm, thêm sốt kem và rắc mùi tây.', 'Adjust seasoning and warm meat and carrots in gravy for 5 minutes. Season sour cream mixed with horseradish. Serve over mash with gravy, cream and parsley.'],
];

export function applyDinnerPartyPotRoast(recipe: Recipe): Recipe {
  return {
    ...recipe,
    title: 'Bò hầm vang đỏ với cà rốt',
    titleEn: 'Dinner Party Pot Roast',
    description: 'Thịt vai bò hầm trong lò 3-4 giờ với vang đỏ và cà chua, ăn cùng sốt kem cải ngựa. Đủ cho 6-8 người khi có món ăn kèm.',
    descriptionEn: 'Oven-braised beef with carrots and horseradish cream. Allow 3-4 hours for braising. Serves 6-8 with a side.',
    category: 'man',
    prepTimeMinutes: 30,
    cookTimeMinutes: 180,
    servings: 6,
    ingredients: ingredients.map(([name, nameEn, amount, unit, aisle]) => ({ name, nameEn, amount, unit, aisle })),
    steps: steps.map(([instruction, instructionEn], i) => ({ stepNumber: i + 1, instruction, instructionEn })),
  };
}
