import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { Recipe } from '../src/types';
import { buildRecipeFromMeal } from '../src/services/dishSync';
import { buildRecipeFromRssItem } from '../src/services/liveRecipeFeed';
import {
  formatIngredientAmount,
  formatIngredientUnit,
  hasVietnameseText,
  localizeRecipe,
  translateDishTitleToVi,
  translateIngredientNameToVi,
} from '../src/utils/recipeLocalization';

describe('Bilingual recipe localization (VN default, EN on toggle)', () => {
  it('localizes TheMealDB Vietnamese-style caramel pork cleanly to Vietnamese while preserving English', () => {
    const recipe = buildRecipeFromMeal({
      idMeal: '52999',
      strMeal: 'Vietnamese-style caramel pork',
      strCategory: 'Pork',
      strArea: 'Vietnamese',
      strMealThumb: 'https://www.themealdb.com/images/media/meals/test.jpg',
      strIngredient1: 'Pork belly',
      strMeasure1: '500g',
      strIngredient2: 'Fish sauce',
      strMeasure2: '2 tbsp',
      strIngredient3: 'Brown sugar',
      strMeasure3: '3 tbsp',
      strIngredient4: 'Garlic cloves',
      strMeasure4: '4',
      strIngredient5: 'Spring onions',
      strMeasure5: '2 stalks',
      strInstructions:
        'Heat the oil in a large pan over medium heat.\nAdd pork belly and cook for 5 minutes until golden brown.\nAdd fish sauce, brown sugar and garlic cloves, simmer for 25 minutes until tender.\nServe hot with spring onions.',
    });

    assert.equal(recipe.title, 'Thịt Heo Kho Caramel Kiểu Việt');
    assert.equal(recipe.titleEn, 'Vietnamese-style caramel pork');

    // Mô tả tự nhiên cho người dùng, tuyệt đối không chứa thông báo kỹ thuật nguồn đồng bộ
    assert.equal(hasVietnameseText(recipe.description), true);
    assert.equal(/TheMealDB|cập nhật tự động|giữ nguyên bản|GitHub/i.test(recipe.description), false);
    assert.equal(/Auto-imported|TheMealDB/i.test(recipe.descriptionEn), false);

    // Nguyên liệu tiếng Việt + giữ nguyên nameEn cho chế độ tiếng Anh
    assert.equal(recipe.ingredients[0].name, 'Thịt ba chỉ heo');
    assert.equal(recipe.ingredients[0].nameEn, 'Pork belly');
    assert.equal(recipe.ingredients[1].name, 'Nước mắm');
    assert.equal(recipe.ingredients[1].nameEn, 'Fish sauce');
    assert.equal(recipe.ingredients[1].unit, 'muỗng canh');
    assert.equal(formatIngredientUnit(recipe.ingredients[1].unit, 'en'), 'tbsp');
    assert.equal(formatIngredientAmount('vừa đủ', 'en'), 'to taste');

    // Hướng dẫn tiếng Việt + giữ nguyên instructionEn cho chế độ tiếng Anh
    assert.equal(hasVietnameseText(recipe.steps[0].instruction), true);
    assert.match(recipe.steps[0].instructionEn, /Heat the oil/i);
  });

  it('auto-localizes unseen future foreign dishes from RSS or new APIs', () => {
    const titleVi = translateDishTitleToVi('Spicy garlic shrimp stir fry');
    assert.equal(hasVietnameseText(titleVi), true);
    assert.match(titleVi.toLowerCase(), /tôm/);
    assert.match(titleVi.toLowerCase(), /tỏi/);

    assert.equal(translateIngredientNameToVi('Fresh mozzarella cheese'), 'Phô mai mozzarella tươi');
    assert.equal(translateIngredientNameToVi('Extra virgin olive oil'), 'Dầu ô liu nguyên chất');

    const rssRecipe = buildRecipeFromRssItem(
      {
        title: 'Creamy Garlic Butter Salmon',
        link: 'https://example.com/creamy-garlic-butter-salmon',
        description: 'A quick 20-minute weeknight salmon recipe in rich garlic butter sauce.',
      },
      'Budget Bytes',
    );
    assert.ok(rssRecipe);
    assert.equal(hasVietnameseText(rssRecipe.title), true);
    assert.equal(rssRecipe.titleEn, 'Creamy Garlic Butter Salmon');
    assert.equal(/Budget Bytes|tự động cập nhật/i.test(rssRecipe.description), false);
    assert.equal(hasVietnameseText(rssRecipe.description), true);
  });

  it('upgrades legacy cached world recipes containing old English boilerplate', () => {
    const legacy: Recipe = {
      id: 'world-old-1',
      title: 'Vietnamese-style caramel pork',
      titleEn: 'Vietnamese-style caramel pork',
      description:
        'Vietnamese-style caramel pork là món heo đặc trưng của ẩm thực Việt Nam, được cập nhật tự động từ cơ sở dữ liệu TheMealDB. Nguyên liệu và hướng dẫn giữ nguyên bản tiếng Anh từ nguồn.',
      descriptionEn:
        'Vietnamese-style caramel pork is a classic pork dish from Vietnamese. Auto-imported from TheMealDB; instructions are kept in the original English.',
      category: 'man',
      mealTime: 'trua',
      prepTimeMinutes: 16,
      cookTimeMinutes: 30,
      servings: 4,
      calories: 470,
      protein: 31,
      carbs: 18,
      fat: 27,
      difficulty: 'medium',
      region: 'all',
      country: 'Việt Nam',
      countryCode: 'VN',
      cuisineZone: 'vietnam',
      image: '',
      ingredients: [
        { name: 'Pork belly', amount: '500g', unit: '', aisle: 'meat' },
        { name: 'Fish sauce', amount: '2 tbsp', unit: '', aisle: 'spice' },
      ],
      steps: [
        {
          stepNumber: 1,
          instruction: 'Simmer for 25 minutes until tender.',
          instructionEn: 'Simmer for 25 minutes until tender.',
        },
      ],
      author: { name: 'Bếp Việt', avatar: '' },
      likesCount: 0,
      isCommunityShared: true,
      comments: [],
      tags: ['Quốc tế', 'Việt Nam', 'TheMealDB'],
    };

    const upgraded = localizeRecipe(legacy);
    assert.equal(upgraded.title, 'Thịt Heo Kho Caramel Kiểu Việt');
    assert.equal(upgraded.titleEn, 'Vietnamese-style caramel pork');
    assert.equal(/TheMealDB|giữ nguyên bản/i.test(upgraded.description), false);
    assert.equal(upgraded.ingredients[0].name, 'Thịt ba chỉ heo');
    assert.equal(upgraded.ingredients[0].nameEn, 'Pork belly');
    assert.equal(upgraded.tags.includes('TheMealDB'), false);
  });

  it('ensures all bundled githubRecipes.json entries are clean bilingual recipes without sync boilerplate', () => {
    const filePath = path.resolve(process.cwd(), 'src/data/githubRecipes.json');
    const recipes = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Recipe[];
    assert.ok(recipes.length >= 100);
    for (const r of recipes) {
      assert.equal(
        /cập nhật tự động|cơ sở dữ liệu themealdb|đồng bộ từ kho|giữ nguyên bản tiếng anh/i.test(r.description),
        false,
        `Legacy boilerplate found in description of ${r.id}`,
      );
      assert.equal(hasVietnameseText(r.description), true, `Missing Vietnamese description on ${r.id}`);
      assert.ok(r.titleEn && r.titleEn.length > 0, `Missing titleEn on ${r.id}`);
      assert.ok(r.descriptionEn && r.descriptionEn.length > 0, `Missing descriptionEn on ${r.id}`);
      for (const ing of r.ingredients) {
        assert.ok(ing.nameEn && ing.nameEn.length > 0, `Missing ingredient nameEn on ${r.id}`);
      }
    }
  });
});
