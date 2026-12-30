import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeExternalDishImageUrl } from '../src/assets/images';

test('dish images reject SVG data and paths outside the image directory', () => {
  for (const raw of ['data:image/svg+xml;base64,AAAA', '/images/../a.png', '/images/%2e%2e/a.png', '/images/..\\a.png']) {
    assert.equal(sanitizeExternalDishImageUrl(raw), '');
  }
  for (const raw of ['/images/dishes/pho-960w.webp', 'data:image/png;base64,AAAA']) {
    assert.equal(sanitizeExternalDishImageUrl(raw), raw);
  }
});
import {
  parseJsonLdRecipe,
  parseRawRecipeText,
} from '../src/utils/recipeImporter';

test('parseJsonLdRecipe extracts schema.org/Recipe from HTML script tags and @graph with ISO durations', () => {
  const html = `
    <html><head>
      <script type="application/ld+json">
      {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "Recipe",
            "name": "Bún chả Hà Nội chuẩn vị",
            "description": "Thịt nướng than hoa thơm lừng ăn kèm nước chấm chua ngọt.",
            "image": ["https://upload.wikimedia.org/wikipedia/commons/bun-cha.jpg"],
            "recipeYield": "4 servings",
            "prepTime": "PT20M",
            "cookTime": "PT35M",
            "nutrition": { "calories": "540 calories" },
            "recipeIngredient": ["500g thịt ba chỉ", "3 thìa canh nước mắm", "2 củ hành tím"],
            "recipeInstructions": [
              { "@type": "HowToStep", "text": "Ướp thịt với nước mắm và hành tím trong 30 phút." },
              { "@type": "HowToStep", "text": "Nướng thịt trên bếp than 15 phút đến khi xém vàng." }
            ]
          }
        ]
      }
      </script>
    </head></html>
  `;

  const parsed = parseJsonLdRecipe(html);
  assert.ok(parsed);
  assert.equal(parsed.title, 'Bún chả Hà Nội chuẩn vị');
  assert.equal(parsed.servings, 4);
  assert.equal(parsed.prepTimeMinutes, 20);
  assert.equal(parsed.cookTimeMinutes, 35);
  assert.equal(parsed.calories, 540);
  assert.equal(parsed.ingredients.length, 3);
  assert.equal(parsed.steps.length, 2);
  assert.equal(parsed.steps[0].timerSeconds, 1800);
  assert.equal(parsed.image, 'https://upload.wikimedia.org/wikipedia/commons/bun-cha.jpg');
  const objectHtml = html.replace('["' + parsed.image + '"]', JSON.stringify({
    '@type': 'ImageObject', url: 'data:image/svg+xml;base64,AAAA', contentUrl: parsed.image,
  }));
  assert.notEqual(objectHtml, html);
  assert.equal(parseJsonLdRecipe(objectHtml)?.image, parsed.image);
});

test('JSON-LD keeps unknown quantities unset instead of fabricating values for the form', () => {
  const parse = (fields: object) => parseJsonLdRecipe(JSON.stringify({ '@type': 'Recipe', name: 'Bánh', ...fields }))!;
  const partial = parse({ recipeYield: 'Makes 12', cookTime: 'PT12M', nutrition: { calories: '185 kJ' } });
  assert.equal(partial.servings, undefined);
  assert.equal(partial.calories, undefined);
  assert.equal(partial.prepTimeMinutes, undefined);
  assert.equal(partial.cookTimeMinutes, 12);
  const large = parse({ recipeYield: 'Serves 24', nutrition: { calories: '35 kcal' } });
  assert.equal(large.servings, 24);
  assert.equal(large.calories, 35);
  assert.equal(large.cookTimeMinutes, undefined);
});

test('parseRawRecipeText cleans YouTube/TikTok video descriptions, strips timestamps/hashtags and extracts videoUrl', () => {
  const ytDesc = `
    https://www.youtube.com/watch?v=dQw4w9WgXcQ
    Gà rang gừng sả đậm đà cho 3 người
    Nguyên liệu:
    - 600g thịt gà ta
    - 1 củ gừng tươi
    - 2 nhánh sả
    Cách làm:
    00:00 - Chặt gà miếng vừa ăn và ướp gia vị 15 phút.
    02:15 - Phi thơm gừng sả rồi đảo gà lửa vừa 12 phút đến khi săn vàng.
    Đăng ký kênh để xem thêm video mới!
    #bepviet #garanggung #nauan
  `;

  const parsed = parseRawRecipeText(ytDesc);
  assert.equal(parsed.title, 'Gà rang gừng sả đậm đà cho 3 người');
  assert.equal(parsed.servings, 3);
  assert.equal(parsed.ingredients.length, 3);
  assert.equal(parsed.steps.length, 2);
  assert.equal(parsed.steps[0].instruction.startsWith('00:00'), false);
  assert.equal(parsed.steps[0].timerSeconds, 900);
  assert.equal(parsed.videoUrl, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
});
