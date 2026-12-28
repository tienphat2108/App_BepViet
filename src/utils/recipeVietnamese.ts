import type { Recipe } from '../types';

// TheMealDB can revise a recipe under the same ID. Only reuse a review for the original steps.
const reviews: Record<string, { version: number; description: string; descriptionEn: string; steps: string[] }> = {
  '52791': {
    version: 2055001917,
    descriptionEn: 'Eton Mess is an English dessert made with fresh strawberries, whipped cream and crisp meringue.',
    description: 'Eton Mess là món tráng miệng của Anh gồm dâu tây tươi, kem đánh bông và bánh trứng đường giòn tan.',
    steps: [
      'Xay nhuyễn một nửa số dâu tây. Để riêng 4 quả để trang trí, cắt nhỏ số dâu còn lại.',
      'Đánh kem tươi đến khi tạo chóp đứng. Dùng phới trộn nhẹ từ dưới lên để hòa dâu xay và bánh trứng đường bóp vụn vào kem. Trộn thêm dâu cắt nhỏ và siro gừng nếu dùng.',
      'Chia đều hỗn hợp vào 4 ly rượu vang đã làm lạnh. Trang trí mỗi ly bằng dâu tây để riêng và một nhánh bạc hà rồi thưởng thức.',
    ],
  },
  '53375': {
    version: 1652904093,
    descriptionEn: 'Shrimp and snow peas are stir-fried with ginger, garlic and chicken stock, then finished with sesame oil.',
    description: 'Tôm xào đậu Hà Lan dẹp với gừng và tỏi, thêm nước dùng gà và một chút dầu mè để dậy mùi.',
    steps: [
      'Có thể thay đậu Hà Lan dẹp bằng đậu Hà Lan ngọt trái tròn. Tranh thủ sơ chế đậu, gừng và tỏi trong lúc ướp tôm.',
      'Ướp tôm',
      'Trộn bột bắp, rượu sherry khô và muối trong tô lớn. Cho tôm vào đảo đều cho thấm, ướp 15-20 phút. Trong lúc đó, chuẩn bị đậu, gừng và tỏi.',
      'Phi thơm gừng và tỏi',
      'Đun nóng chảo sâu lòng hoặc chảo lớn trên lửa lớn trong 1 phút. Cho dầu đậu phộng vào, chờ khoảng 30 giây cho dầu nóng rồi cho gừng và tỏi vào đảo khoảng 30 giây.',
      'Xào tôm với đậu, nước tương và nước dùng',
      'Cho tôm cùng toàn bộ nước ướp vào chảo, dùng phới vét sạch phần nước ướp trong tô. Thêm đậu Hà Lan dẹp, nước tương và nước dùng gà. Xào khoảng 2 phút đến khi tôm chuyển màu hồng.',
      'Thêm hành lá và dầu mè',
      'Cho hành lá vào xào thêm 1 phút. Tắt bếp, rưới dầu mè, đảo đều lần nữa rồi dùng với cơm nóng.',
    ],
  },
};

export function applyVietnameseReview(recipe: Recipe): Recipe {
  if (recipe.isCustom || recipe.source?.provider !== 'themealdb') return recipe;
  const id = recipe.source.id;
  if (!Object.hasOwn(reviews, id)) return recipe;
  const review = reviews[id];
  if (recipe.steps.length !== review.steps.length) return recipe;
  const source = recipe.steps.map(s => s.instructionEn).join(' ').trim().replace(/\s+/g, ' ');
  let version = 0;
  for (const ch of source) version = (Math.imul(version, 31) + ch.charCodeAt(0)) >>> 0;
  if (version !== review.version) return recipe;
  return {
    ...recipe,
    description: review.description,
    descriptionEn: review.descriptionEn,
    steps: recipe.steps.map((s, index) => ({ ...s, instruction: review.steps[index] })),
    ingredients: recipe.ingredients.map(i => {
      switch (i.nameEn?.toLowerCase()) {
        case 'ginger cordial': return { ...i, name: 'Siro gừng' };
        case 'meringue nests': return { ...i, name: 'Bánh trứng đường meringue dạng tổ' };
        case 'mint': return { ...i, name: 'Bạc hà tươi', amount: /sprigs of fresh|nhánh of tươi/i.test(i.amount) ? 'vài nhánh' : i.amount };
        case 'kosher salt': return { ...i, name: 'Muối kosher' };
        default: return i;
      }
    }),
  };
}
