import type { Ingredient, Recipe } from '../types';

// TheMealDB 52810. Cross-check quantities and milestones:
// https://lynnandruss.com/2015/02/16/osso-buco-alla-milanese/
// Oven units and time estimate for the same four shanks:
// https://foodiecookhub.com/en/recipes/osso-buco-alla-milanese/
export function isOssoBuco(r: Recipe) {
  return !r.isCustom && r.source?.provider === 'themealdb' && r.source.id === '52810';
}

export function applyOssoBuco(r: Recipe): Recipe {
  const ingredients: [string, string, string, string, Ingredient['aisle']][] = [
    ['Bắp chân bê cắt khoanh, còn xương', 'Bone-in veal shanks', '4', 'khoanh', 'meat'],
    ['Bột mì', 'Flour', '1/2', 'chén', 'pantry'],
    ['Dầu ô liu', 'Olive oil', '2', 'muỗng canh', 'spice'],
    ['Bơ', 'Butter', '3', 'muỗng canh', 'pantry'],
    ['Hành tây cỡ vừa', 'Medium onion', '1', 'củ', 'vegetable'],
    ['Cà rốt', 'Carrot', '1', 'củ', 'vegetable'],
    ['Cần tây', 'Celery', '1', 'nhánh', 'vegetable'],
    ['Củ thì là', 'Fennel bulb', '1', 'củ', 'vegetable'],
    ['Tỏi để hầm', 'Garlic for braising', '3', 'tép', 'vegetable'],
    ['Vỏ cam', 'Orange zest', '2', 'dải', 'vegetable'],
    ['Kinh giới tây (marjoram)', 'Marjoram', '1,5', 'muỗng cà phê', 'spice'],
    ['Lá nguyệt quế', 'Bay leaf', '1', 'lá', 'spice'],
    ['Vang trắng khô', 'Dry white wine', '1', 'chén', 'pantry'],
    ['Nước dùng gà', 'Chicken stock', '1/2', 'chén', 'pantry'],
    ['Cà chua cắt nhỏ, giữ cả nước', 'Chopped tomatoes with juice', '1', 'chén', 'vegetable'],
    ['Ngò tây băm', 'Chopped parsley', '2', 'muỗng canh', 'vegetable'],
    ['Tỏi băm làm gremolata', 'Minced garlic for gremolata', '1', 'muỗng cà phê', 'vegetable'],
    ['Vỏ chanh vàng bào', 'Grated lemon zest', '1', 'muỗng cà phê', 'vegetable'],
    ['Muối và tiêu', 'Salt and pepper', 'vừa đủ', '', 'spice'],
  ];
  const steps: [string, string][] = [
    ['Làm nóng lò ở 150°C (300°F). Cắt hành tây, cà rốt, cần tây và củ thì là thành miếng khoảng 1,3 cm. Băm tỏi để hầm.', 'Preheat to 300°F (150°C). Dice the vegetables into half-inch pieces. Chop the braising garlic.'],
    ['Nêm muối, tiêu hai mặt từng khoanh bắp bê. Áo một lớp bột mỏng, giũ nhẹ rồi bỏ phần bột thừa.', 'Season the veal, coat lightly with flour and discard unused flour.'],
    ['Đun dầu và một phần ba lượng bơ trong nồi chịu nhiệt, lửa vừa lớn. Áp chảo thịt khoảng 5 phút mỗi mặt, chia mẻ nếu cần. Gắp thịt ra đĩa.', 'Heat oil and a third of the butter in an ovenproof pot over medium-high heat. Sear in batches for about 5 minutes per side. Set aside.'],
    ['Chắt mỡ, bỏ vụn cháy nhưng giữ lớp vàng nâu ở đáy nồi. Cho phần bơ còn lại vào. Xào rau củ với muối, tiêu trên lửa vừa khoảng 6 phút cho mềm, chưa chuyển màu.', 'Discard fat and burnt flecks, keeping browned bits. Add remaining butter. Season and soften vegetables over medium heat for 6 minutes without browning.'],
    ['Đảo tỏi để hầm, vỏ cam, kinh giới tây và lá nguyệt quế cùng rau củ thêm 1-2 phút.', 'Stir in braising garlic, orange peel, marjoram and bay for 1-2 minutes.'],
    ['Thêm vang trắng, đun sôi lửa lớn khoảng 5 phút cho cạn một nửa. Thêm nước dùng và cà chua cả nước, đun thêm khoảng 10 phút cho cô lại còn khoảng 1 chén.', 'Boil wine for 5 minutes to halve its volume. Add stock and tomatoes with juice and reduce to about 1 cup in roughly 10 minutes.'],
    ['Xếp bắp bê vào nồi, mặt xương hướng lên. Rưới cả nước thịt trên đĩa vào nồi. Phủ giấy nến sát mặt thịt, đậy kín và đặt ở tầng dưới của lò.', 'Return veal bone side up with its juices. Cover closely with parchment, put on the lid and place low in the oven.'],
    ['Hầm khoảng 2 giờ đến khi thịt mềm và dễ tách xương. Tính từ lúc đưa vào lò, kiểm tra ở phút thứ 15. Nếu sôi mạnh, giảm nhiệt lò đi khoảng 6-8°C (10-15°F) để chỉ sôi lăn tăn. Ở phút thứ 40, lật thịt và rưới nước hầm lên mặt.', 'Braise about 2 hours until fork-tender. At minute 15, if bubbling vigorously, lower the setting by 10-15°F (6-8°C). At minute 40 turn and baste the veal.'],
    ['Trong lúc hầm, trộn ngò tây, tỏi băm và vỏ chanh bào thành gremolata. Đậy lại, để nơi mát.', 'Meanwhile combine parsley, minced garlic and lemon zest for gremolata. Cover and keep cool.'],
    ['Khi thịt mềm, mở nắp, bỏ giấy nến và rắc một nửa gremolata. Cho nồi trở lại lò, không đậy nắp, thêm 15 phút.', 'Uncover tender veal, remove parchment, add half the gremolata and bake uncovered for 15 minutes.'],
    ['Nhẹ nhàng gắp thịt ra đĩa, giữ ấm. Hớt mỡ và nếm nước hầm. Nếu còn nhạt, đun sôi cho cô lại trong 5-10 phút rồi nêm vừa ăn.', 'Lift out and keep warm. Skim the sauce and taste. If weak, boil for 5-10 minutes to concentrate, then season.'],
    ['Rắc phần gremolata còn lại lên bắp bê và chan sốt nóng. Có thể ăn kèm cơm risotto.', 'Top with the remaining gremolata and hot sauce. Serve with risotto if desired.'],
  ];
  return {
    ...r, title: 'Osso Buco alla Milanese - Bắp bê hầm kiểu Milan', titleEn: 'Osso Buco alla Milanese',
    description: 'Bắp bê hầm vang trắng và rau củ, ăn kèm gremolata thơm vỏ chanh. Ước tính 20 phút sơ chế và 3 giờ nấu, tùy độ mềm của thịt.',
    descriptionEn: 'Veal shanks braised in white wine with vegetables and lemon gremolata. Allow about 20 minutes for prep and 3 hours for cooking.',
    servings: 4, prepTimeMinutes: 20, cookTimeMinutes: 180,
    ingredients: ingredients.map(([name, nameEn, amount, unit, aisle]) => ({ name, nameEn, amount, unit, aisle })),
    steps: steps.map(([instruction, instructionEn], i) => ({ stepNumber: i + 1, instruction, instructionEn })),
  };
}
