import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { centralSources } from '../src/data/centralSources';
import { scaleAmount, scaleInstructionText } from '../src/utils/servings';
import test from 'node:test';
import { INITIAL_RECIPES } from '../src/data/recipes';
import { buildVietnamAtlas } from '../src/utils/vietnamAtlas';
import { translateDishTitleToVi } from '../src/utils/recipeLocalization';
import { buildWorldFoodAtlas, filterWorldFoodAtlas } from '../src/utils/worldAtlas';

test('Central specialties have bilingual steps, responsive photos and scalable quantities', () => {
  const vn = buildWorldFoodAtlas(INITIAL_RECIPES, []).countries.find(c => c.code === 'VN')!;
  const central = buildVietnamAtlas(vn.recipes, new Set()).find(r => r.id === 'trung')!;
  for (const [id, source] of Object.entries(centralSources)) {
    const dish = central.recipes.find(d => d.id === id)!;
    assert.equal(dish.image, '/images/dishes/' + id + '-960w.webp');
    for (const size of [480, 960]) assert.ok(existsSync('public' + dish.image.replace('960w', size + 'w')));
    assert.equal(new URL(source.photo).hostname, 'commons.wikimedia.org');
    assert.equal(new URL(source.recipe).protocol, 'https:');
    assert.ok(dish.steps.length && dish.steps.every(s => s.instruction && s.instructionEn));
    assert.ok(dish.ingredients.length && dish.ingredients.every(i => i.name && i.nameEn && i.amount));
  }
  const dumplings = central.recipes.find(d => d.id === 'vn-central-bot-loc')!;
  assert.equal(scaleAmount(dumplings.ingredients.find(i => i.name === 'Bột năng')!.amount, 0.5), '200');
  assert.match(scaleInstructionText(dumplings.steps[0].instruction, 0.5), /3\/4 thìa cà phê.*20 phút/);
  const caoLau = central.recipes.find(d => d.id === 'vn-central-cao-lau')!;
  assert.equal(caoLau.prepTimeMinutes + caoLau.cookTimeMinutes, 195);
  assert.ok(central.recipes.length >= 9);
  const nemLui = central.recipes.find(d => d.id === 'vn-central-nem-lui')!;
  assert.equal(scaleAmount(nemLui.ingredients.find(i => i.name === 'Giò sống')!.amount, 0.5), '250');
});

test('reviewed dishes appear in the right passport and region without guessing mixed variants', () => {
  const ids = ['dau-phu-sot-ca-chua', 'world-52828', 'gh-dummy-32', 'world-53251'];
  const atlas = buildWorldFoodAtlas(INITIAL_RECIPES, ids);
  const vn = atlas.countries.find(c => c.code === 'VN')!;
  const groups = buildVietnamAtlas(vn.recipes, new Set(ids));
  const find = (id: string) => groups.find(g => g.recipes.some(d => d.id === id));
  assert.equal(find(ids[0])?.id, 'bac');
  assert.equal(find(ids[1])?.id, 'nam');
  assert.equal(find(ids[2])?.id, 'nam');
  assert.equal(find(ids[2])?.cookedCount, 2);
  assert.equal(find('world-53238')?.id, 'all');
  assert.equal(find('world-53249')?.id, 'all');
  assert.equal(find(ids[3]), undefined);
  assert.ok(atlas.countries.find(c => c.code === 'TR')?.recipes.some(d => d.id === ids[3]));
  const rolls = vn.recipes.find(d => d.id === 'gh-dummy-32')!;
  assert.doesNotMatch(rolls.title + ' ' + translateDishTitleToVi('Vietnamese Fresh Spring Rolls'), /thịt/i);
});

test('Vietnam atlas partitions the public catalog without guessing origins or counting repeat cooks', () => {
  const vn = INITIAL_RECIPES.filter(r => r.countryCode === 'VN');
  const cooked = [vn[0].id, vn[0].id, 'missing'];
  const catalog = [...INITIAL_RECIPES, vn[0], { ...vn[0], id: 'private', isPrivate: true }];
  const country = buildWorldFoodAtlas(catalog, cooked).countries.find(c => c.code === 'VN')!;
  const regions = buildVietnamAtlas(country.recipes, new Set(cooked));
  assert.deepEqual(regions.map(r => r.id), ['bac', 'trung', 'nam', 'all']);
  assert.equal(regions.reduce((n, r) => n + r.cookedCount, 0), 1);
  assert.deepEqual(regions.flatMap(r => r.recipes.map(d => d.id)).sort(), country.recipes.map(d => d.id).sort());
  for (const group of regions) assert.ok(group.recipes.every(dish => dish.region === group.id));
});

test('Vietnam atlas respects dish search, empty results and independent histories', () => {
  const dish = INITIAL_RECIPES.find(r => r.countryCode === 'VN')!;
  const atlas = buildWorldFoodAtlas([{ ...dish, title: 'Món thử' }, { ...dish, id: 'other', title: 'Bún' }], []);
  const [vn] = filterWorldFoodAtlas(atlas.countries, new Set(), 'asia', 'all', 'mon thu');
  const [region] = buildVietnamAtlas(vn.recipes, new Set([dish.id]));
  assert.deepEqual(region.recipes.map(r => r.id), [dish.id]);
  assert.equal(region.cookedCount, 1);
  assert.equal(buildVietnamAtlas(vn.recipes, new Set())[0].cookedCount, 0);
  assert.deepEqual(buildVietnamAtlas([], new Set()), []);
});
