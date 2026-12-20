import type { Ingredient, Recipe } from '../types';

// Match the publisher's ingredient quantities as well as the title before importing yield/time.
export const publishedMeals: Record<string, { prep: number; cook: number; servings?: number; url: string }> = {
  '52820': { prep: 15, cook: 30, url: 'https://www.themealdb.com/meal/52820' },
  '52904': { prep: 20, cook: 195, servings: 4, url: 'https://www.bbcgoodfood.com/recipes/5032/beef-bourguignon' },
  '52914': { prep: 20, cook: 60, servings: 8, url: 'https://www.bbcgoodfood.com/recipes/5056/boulangre-potatoes' },
  '52920': { prep: 5, cook: 55, servings: 4, url: 'https://www.bbcgoodfood.com/recipes/3146682/chicken-marengo' },
  '53032': { prep: 20, cook: 6, servings: 4, url: 'https://www.bbcgoodfood.com/recipes/tonkatsu-pork' },
  '53093': { prep: 15, cook: 60, servings: 8, url: 'https://www.allrecipes.com/recipe/26303/syrian-spaghetti/' },
  '53018': { prep: 45, cook: 180, servings: 10, url: 'https://www.allrecipes.com/recipe/138131/bigos-hunters-stew/' },
  '53342': { prep: 10, cook: 90, servings: 8, url: 'https://canadianfoodfocus.org/recipes/classic-canadian-dish-figgy-duff/' },
  // Publisher gives a range of 4-6 family servings. Keep the app's four-serving reference.
  '52843': { prep: 10, cook: 130, url: 'https://www.bbcgoodfood.com/recipes/family-meals-easy-lamb-tagine' },
};

export function applyPublishedIngredients(id: string, ingredients: Ingredient[]) {
  const fix = (key: string, name: string, amount: string, unit: string) => {
    const i = ingredients.findIndex(x => x.nameEn === key);
    if (i >= 0) ingredients[i] = { ...ingredients[i], name, amount, unit };
  };
  if (id === '53018') {
    fix('Bacon', 'Thịt xông khói', '2', 'lát');
    fix('Garlic', 'Tỏi băm', '3', 'tép');
    fix('Sauerkraut', 'Bắp cải muối chua, rửa rồi để ráo', '16', 'oz');
    fix('Tomato Puree', 'Cà chua cô đặc', '2', 'muỗng canh');
    const missing: Ingredient[] = [
      { name: 'Cà rốt cắt hạt lựu', nameEn: 'Diced carrots', amount: '2', unit: 'củ', aisle: 'vegetable' },
      { name: 'Nấm khô', nameEn: 'Dried mushrooms', amount: '1/2', unit: 'oz', aisle: 'pantry' },
      { name: 'Muối', nameEn: 'Salt', amount: '1/4', unit: 'muỗng cà phê', aisle: 'spice' },
      { name: 'Tiêu đen xay', nameEn: 'Ground black pepper', amount: '1/8', unit: 'muỗng cà phê', aisle: 'spice' },
      { name: 'Ớt cayenne xay', nameEn: 'Cayenne pepper', amount: '1', unit: 'nhúm', aisle: 'spice' },
    ];
    for (const i of missing) if (!ingredients.some(x => x.nameEn === i.nameEn)) ingredients.push(i);
  }
  if (id === '53032') {
    fix('Caster Sugar', 'Đường cát mịn', '2', 'muỗng cà phê');
    fix('Vegetable Oil', 'Dầu thực vật', 'đủ để chiên', '');
    fix('Eggs', 'Trứng đánh tan', '2', 'quả');
    fix('Breadcrumbs', 'Bột chiên xù panko', '100', 'g');
    fix('Pork Chops', 'Thăn heo cắt dày, bỏ xương', '4', 'miếng');
  }
  if (id === '53093') fix('Tomato Puree', 'Cà chua cô đặc', '6', 'oz');
  if (id === '52914') {
    fix('Vegetable Stock', 'Nước dùng rau củ', '425', 'ml');
    fix('Thyme', 'Cỏ xạ hương tươi', 'vài', 'nhánh');
    fix('Onions', 'Hành tây thái nhỏ', '2', 'củ');
  }
  if (id === '52920') {
    fix('Chicken Legs', 'Đùi gà', '4', 'cái');
    fix('Chicken Stock Cube', 'Viên nước dùng gà', '1', 'viên');
    fix('Passata', 'Cà chua nghiền với tỏi và rau thơm', '500', 'g');
  }
  if (id === '52904') {
    fix('Thyme', 'Cỏ xạ hương', '1-2', 'nhánh');
    fix('Rosemary', 'Hương thảo', '1-2', 'nhánh');
    fix('Goose Fat', 'Mỡ ngỗng', '1', 'muỗng canh');
    fix('Garlic Clove', 'Tỏi thái lát', '2', 'tép');
    fix('Chestnut Mushroom', 'Nấm mỡ nâu', '250', 'g');
    fix('Cardamom', 'Bạch đậu khấu', '4', 'quả');
  }
}

export const reviewedTitles: Record<string, string> = {
  '52904': 'Bò hầm vang đỏ kiểu Burgundy ăn kèm củ cần tây nghiền',
  '52914': 'Khoai tây nướng kiểu Boulangère',
  '53018': 'Bigos - Thịt hầm bắp cải kiểu Ba Lan',
  '53338': 'Bánh chà là cắt vuông',
  '53450': 'Cháo ngô xay thô (Grits)',
  '52928': 'Bánh chiên hình đuôi hải ly (BeaverTails)',
  '53342': 'Bánh pudding nho khô Figgy Duff',
};
