import assert from 'node:assert/strict';
import test from 'node:test';
import { CORE_VIETNAMESE_RECIPES } from '../src/data/coreRecipes';
import { buildRecipeShareUrl, decodeRecipeShareUrl } from '../src/utils/recipeShareUrl';

const dish = CORE_VIETNAMESE_RECIPES[0];
const base = 'https://example.invalid/bep/?token=secret#access_token';
const custom = { ...dish, isCustom: true, author: { name: 'Test', avatar: '', email: 'person@example.invalid' } };

test('public references discard old query and fragment and respect visibility on arrival', () => {
  const link = buildRecipeShareUrl(dish, base);
  assert.equal(link, 'https://example.invalid/bep/?recipe=' + dish.id);
  const params = new URL(link!).searchParams;
  assert.equal(decodeRecipeShareUrl(params, [dish]), dish);
  assert.equal(decodeRecipeShareUrl(params, [{ ...dish, isPrivate: true }]), null);
  assert.equal(buildRecipeShareUrl({ ...custom, isPrivate: true }, base), null);
  assert.equal(buildRecipeShareUrl({ ...dish, postType: 'status' }, base), null);
  params.append('sharedRecipe', 'fake');
  assert.equal(decodeRecipeShareUrl(params, [dish]), null);
});

test('custom links preserve Vietnamese text and timers, omit account fields and unsafe images', () => {
  const link = buildRecipeShareUrl({ ...custom, image: 'https://images.unsplash.com.evil.invalid/a.jpg' }, base);
  assert.ok(link && link.length <= 12000);
  const params = new URL(link).searchParams;
  const json = Buffer.from(params.get('sharedRecipe')!, 'base64url').toString();
  assert.doesNotMatch(json, /person@|author|evil\.invalid|comments|isApproved/);
  const copy = decodeRecipeShareUrl(params, []);
  assert.ok(copy?.isPrivate && !copy.isCommunityShared);
  assert.notEqual(copy.id, custom.id);
  assert.equal(copy.title, dish.title);
  assert.equal(copy.image, '');
  assert.equal(copy.steps[0].instruction, dish.steps[0].instruction);
  assert.equal(copy.steps[0].timerSeconds, dish.steps[0].timerSeconds);
  assert.equal(copy.ingredients[0].amount, dish.ingredients[0].amount);
});

test('malformed, oversized and forged inputs fail closed', () => {
  for (const raw of ['a', '!', 'X'.repeat(12001)]) {
    assert.equal(decodeRecipeShareUrl(new URLSearchParams({ sharedRecipe: raw }), []), null);
  }
  for (const data of [{ title: '<script>' }, { description: 'person@example.invalid' }, { servings: -1 },
    { ingredients: [] }, { steps: [{ instruction: 'javascript:alert(1)', instructionEn: '' }] }]) {
    const payload = Buffer.from(JSON.stringify({ ...custom, ...data })).toString('base64url');
    assert.equal(decodeRecipeShareUrl(new URLSearchParams({ sharedRecipe: payload }), []), null);
  }
  assert.equal(buildRecipeShareUrl({ ...custom, description: 'ế'.repeat(5000) }, base), null);
});

test('catalog API recipe IDs with colon are shareable while URL schemes are rejected', () => {
  const catalogDish = { ...dish, id: 'open:pho-bo-ha-noi', isCustom: false };
  const link = buildRecipeShareUrl(catalogDish, base);
  assert.equal(link, 'https://example.invalid/bep/?recipe=open%3Apho-bo-ha-noi');
  const params = new URL(link!).searchParams;
  assert.equal(decodeRecipeShareUrl(params, [catalogDish]), catalogDish);
  assert.equal(buildRecipeShareUrl({ ...dish, id: 'javascript:alert' }, base), null);
  assert.equal(decodeRecipeShareUrl(new URLSearchParams({ recipe: 'data:text' }), [{ ...dish, id: 'data:text' }]), null);
});
