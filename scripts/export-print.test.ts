import { formatVnd } from '../src/utils/i18n';
import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_RECIPES } from '../src/data/recipes';
import { generateWeeklyMealPlan } from '../src/utils/mealRandomizer';
import {
  buildRecipePrintHtml,
  buildWeeklyMenuPrintHtml,
} from '../src/utils/exportPrintAndCard';

test('buildRecipePrintHtml renders A4 print layout with scaled ingredients and XSS escaping', () => {
  assert.equal(formatVnd(NaN, 'vi'), '0 đ');
  const base = INITIAL_RECIPES[0];
  const recipe = {
    ...base,
    title: 'Món <script>alert(1)</script> Thử Nghiệm',
  };

  const html = buildRecipePrintHtml(recipe, { servings: 6, language: 'vi' });
  assert.ok(html.includes('@page { size: A4;'));
  assert.ok(html.includes('6 khẩu phần'));
  assert.equal(html.includes('<script>'), false);
  assert.ok(html.includes('&lt;script&gt;'));
});

test('buildWeeklyMenuPrintHtml includes all 7 weekdays, household size, and budget', () => {
  const week = generateWeeklyMealPlan(INITIAL_RECIPES, {
    targetCalories: 2000,
    cuisine: 'vietnam',
    diet: 'balanced',
  });

  const html = buildWeeklyMenuPrintHtml(week, {
    householdSize: 4,
    weeklyBudgetVnd: 1_200_000,
    language: 'vi',
  });

  assert.ok(html.includes('@page { size: A4;'));
  assert.ok(html.includes('4 người ăn'));
  assert.ok(html.includes('Thứ Hai'));
  assert.ok(html.includes('Chủ Nhật'));
  assert.ok(html.includes('1.200.000 đ'));
  const english = buildWeeklyMenuPrintHtml(week, { language: 'en', weeklyBudgetVnd: 1_200_000 });
  assert.ok(english.includes('1,200,000 VND'));
  assert.doesNotMatch(english, /\d+k? đ/);
});
