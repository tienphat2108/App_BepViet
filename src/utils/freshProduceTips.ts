import type { AisleType } from '../types';
import { normalizeIngredientName } from './shopping';

// Chỉ mô tả cách chọn khi mua, không suy ra độ an toàn hay hạn dùng từ hình thức.
// https://www.aces.edu/blog/topics/food-safety/buying-storing-preparing-fresh-vegetables/
// https://www.fda.gov/food/buy-store-serve-safe-food/selecting-and-serving-fresh-and-frozen-seafood-safely
const tips: Partial<Record<AisleType, [RegExp, string, string][]>> = {
  vegetable: [
    [/^(?:ca chua|tomato(?:es)?)$/, 'Chọn quả căng, không nứt hay dập quanh cuống.', 'Look for plump tomatoes without cracks or bruises near the stem.'],
    [/^(?:ca tim|eggplants?|aubergines?)$/, 'Chọn quả có vỏ bóng, cuống xanh, thân không nhăn.', 'Look for glossy skin, a green cap and no wrinkles.'],
    [/^(?:(?:cu )?ca rot|carrots?)$/, 'Chọn củ cứng, không mềm ở hai đầu.', 'Pick firm carrots with no soft ends.'],
    [/^(?:dua leo|dua chuot|cucumbers?)$/, 'Chọn quả chắc, vỏ không nhăn, hai đầu không mềm.', 'Choose firm cucumbers without wrinkles or soft ends.'],
    [/^(?:bi do|bi ngo|pumpkins?)$/, 'Chọn quả nặng tay, vỏ cứng và không có vết lõm mềm.', 'Pick a heavy pumpkin with a hard rind and no soft spots.'],
    [/^(?:bi dao|bi xanh|winter melon)$/, 'Chọn quả chắc, vỏ không trầy sâu.', 'Look for firm winter melon without deep cuts.'],
    [/^(?:bi ngoi|zucchini|courgettes?)$/, 'Quả nhỏ hoặc vừa, vỏ mịn thường dễ thái lát mỏng.', 'Choose small or medium smooth squash for thin slices.'],
    [/^(?:muop|muop huong|luffa)$/, 'Chọn quả non, cầm chắc tay, không bị dập.', 'Pick young, firm gourds without bruises.'],
    [/^(?:kho qua|muop dang|bitter melon)$/, 'Chọn quả còn cứng, rãnh không bị thâm nhũn.', 'Look for firm ridges without soft dark patches.'],
    [/^(?:su su|chayote)$/, 'Chọn quả chắc, không nhăn hoặc nảy mầm.', 'Choose firm chayote without wrinkles or sprouts.'],
    [/^(?:su hao|kohlrabi)$/, 'Ưu tiên củ nhỏ, chắc, không nứt vỏ.', 'Look for small, firm bulbs without splits.'],
    [/^(?:cu cai|cu cai trang|daikon|radish(?:es)?)$/, 'Chọn củ chắc, da mịn, không xốp ở mặt cắt.', 'Choose smooth, firm roots without spongy cut ends.'],
    [/^(?:khoai tay|potato(?:es)?)$/, 'Chọn củ chắc, không xanh vỏ hoặc mọc mầm.', 'Pick firm potatoes without green patches or sprouts.'],
    [/^(?:khoai lang|sweet potato(?:es)?)$/, 'Chọn củ nguyên vỏ, không có chỗ lõm mềm.', 'Choose sweet potatoes with intact skin and no soft spots.'],
    [/^(?:bap cai|cai bap|cabbage)$/, 'Chọn bắp cuốn chặt, lá ngoài còn giòn.', 'Choose a compact head with crisp outer leaves.'],
    [/^(?:cai thao|napa cabbage)$/, 'Chọn bắp nặng tay, bẹ trắng giòn, không nhớt.', 'Pick a heavy head with crisp, clean ribs.'],
    [/^(?:cai thia|cai chip|bok choy|pak choi)$/, 'Chọn bẹ căng giòn, lá còn tươi, gốc không thâm.', 'Look for crisp stalks, fresh leaves and a clean base.'],
    [/^(?:cai xanh|cai ngot|cai bo xoi|rau bina|spinach|mustard greens)$/, 'Chọn bó lá còn đứng, không úa vàng hay dập nát.', 'Pick upright greens without yellow or crushed leaves.'],
    [/^(?:rau muong|water spinach)$/, 'Chọn bó có ngọn non, cọng giòn, lá không héo.', 'Look for tender tips, crisp stems and unwilted leaves.'],
    [/^(?:mong toi|rau mong toi|malabar spinach)$/, 'Chọn lá mọng, nguyên vẹn, không có đốm dập.', 'Choose fleshy, unbroken leaves without bruised spots.'],
    [/^(?:xa lach|rau diep|lettuce)$/, 'Chọn lá giòn, mép không thâm, gốc không nhũn.', 'Look for crisp lettuce without brown edges or a soft base.'],
    [/^(?:bong cai xanh|sup lo xanh|broccoli)$/, 'Chọn bông xanh, nụ khép chặt, chưa ngả vàng.', 'Pick tight green florets with no yellowing.'],
    [/^(?:bong cai trang|sup lo trang|cauliflower)$/, 'Chọn bông chắc, các nhánh sít nhau, không thâm.', 'Choose a tight head without dark patches.'],
    [/^(?:dau que|dau co ve|green beans?|string beans?)$/, 'Chọn quả thon, căng, hạt chưa nổi to.', 'Pick slender, crisp pods without bulging seeds.'],
    [/^(?:dau bap|okra)$/, 'Ưu tiên quả nhỏ, non, không có vết dập.', 'Choose small, tender pods without bruises.'],
    [/^(?:bap|ngo|bap my|sweet corn|corn)$/, 'Chọn bắp có bẹ còn xanh, hạt căng đều.', 'Look for green husks and plump, even kernels.'],
    [/^(?:nam|nam rom|nam bao ngu|nam kim cham|nam huong|mushrooms?|shiitake)$/, 'Chọn nấm chắc, bề mặt không nhớt hay dập.', 'Look for firm mushrooms without slime or bruises.'],
    [/^(?:ot chuong|bell peppers?|capsicum)$/, 'Chọn quả căng bóng, các múi chắc, cuống tươi.', 'Choose glossy peppers with firm lobes and fresh stems.'],
    [/^(?:(?:cu )?hanh tay|onions?)$/, 'Chọn củ chắc, cổ khô, vỏ ngoài nguyên vẹn.', 'Pick firm bulbs with dry necks and intact skins.'],
    [/^(?:hanh la|hanh hoa|scallions?|spring onions?|green onions?)$/, 'Chọn gốc trắng chắc, lá xanh không dập.', 'Choose firm white bases and crisp green tops.'],
    [/^(?:rau mui|ngo ri|ngo gai|hung que|rau ram|bac ha|cilantro|coriander|basil|mint)$/, 'Chọn bó còn thơm, lá không đen hay úa.', 'Pick fragrant herbs without black or yellow leaves.'],
    [/^(?:chanh|chanh xanh|chanh vang|limes?|lemons?)$/, 'Để vắt nước, chọn quả nặng tay so với kích thước.', 'For juicing, pick fruit that feels heavy for its size.'],
    [/^(?:toi|toi ta|garlic)$/, 'Chọn củ khô, tép chắc và ôm sát nhau.', 'Pick dry bulbs with tightly packed, firm cloves.'],
    [/^(?:gung|gung tuoi|ginger)$/, 'Chọn nhánh chắc, vỏ không teo nhăn.', 'Choose firm ginger without shrivelled skin.'],
    [/^(?:sa|sa cay|lemongrass)$/, 'Chọn cây có gốc chắc và thơm, không khô quắt.', 'Look for firm, fragrant stalks without shrivelled bases.'],
  ],
  meat: [
    [/^(?:trung|trung ga|trung vit|trung cut|eggs?|chicken eggs?|duck eggs?)$/, 'Mở hộp kiểm tra từng quả, bỏ qua quả nứt vỏ.', 'Open the carton and check each shell for cracks.'],
    [/^(?:thit heo|thit lon|thit ba chi|suon heo|suon non|thit bo|bo than|thit ga|uc ga|dui ga|ga|beef|pork|chicken)$/, 'Chọn thịt được giữ lạnh, bao bì nguyên vẹn và không rỉ nước.', 'Choose chilled meat in intact, leak-free packaging.'],
  ],
  seafood: [
    [/^(?:tom|tom su|tom the|shrimps?|prawns?)$/, 'Chọn tôm giữ lạnh, thịt săn, không có mùi khai.', 'Choose chilled shrimp with firm flesh and no ammonia smell.'],
    [/^(?:ca|ca loc|ca hoi|ca thu|ca basa|ca ro phi|ca chep|ca ngu|fish|salmon|tuna|tilapia)$/, 'Chọn cá giữ lạnh, thịt đàn hồi, mùi nhẹ. Với cá nguyên con, xem thêm độ trong của mắt.', 'Look for chilled fish with springy flesh and a mild smell. Check for clear eyes on whole fish.'],
    [/^(?:ngheu|ngao|so|so huyet|vem|hau|clams?|mussels?|oysters?)$/, 'Với loại còn sống, bỏ qua con vỡ vỏ hoặc không khép lại khi gõ nhẹ.', 'For live shellfish, skip cracked shells and those that stay open when tapped.'],
  ],
};

export function getFreshProduceTip(name: string, aisle: AisleType): { vi: string; en: string } | null {
  const key = normalizeIngredientName(name).replace(/^(?:fresh|qua|trai) /, '').replace(/ (?:tuoi|fresh)$/, '');
  if (!key || (key === 'ca' && /cà/iu.test(name))) return null;
  const group = aisle === 'spice' ? 'vegetable' : aisle;
  const match = tips[group]?.find(([pattern]) => pattern.test(key));
  return match ? { vi: match[1], en: match[2] } : null;
}
