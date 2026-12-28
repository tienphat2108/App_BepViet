import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_RECIPES } from '../src/data/recipes';
import { buildMultiDishTimeline } from '../src/utils/mealTimeline';

test('lịch 3-5 hộp giữ thứ tự, thời gian hẹn và mốc hoàn tất từng món', () => {
  for (const boxCount of [3, 4, 5] as const) {
    for (let seed = 1; seed <= 10; seed++) {
      const plan = buildBatchPrepPlan(INITIAL_RECIPES, { boxCount, seed, servingsPerBox: 1 });
      const dishes = plan.boxes.map(b => b.recipe);
      const { phases, totalParallelMinutes, totalSequentialMinutes } = buildMultiDishTimeline(dishes);
      for (const dish of dishes) {
        const items = phases.filter(p => p.recipeId === dish.id);
        assert.deepEqual(items.map(p => p.instructionVi), dish.steps.map(s => s.instruction));
        items.forEach((p, i) => {
          assert.ok(p.durationMinutes * 60 >= (dish.steps[i].timerSeconds || 0));
          if (i) assert.ok(p.minuteMark >= items[i - 1].minuteMark + items[i - 1].durationMinutes);
        });
      }
      assert.equal(totalParallelMinutes, Math.max(...phases.map(p => p.minuteMark + p.durationMinutes)));
      assert.equal(plan.sundayPrepMinutes, totalParallelMinutes);
      assert.equal(plan.savedMinutes, totalSequentialMinutes - totalParallelMinutes);
    }
  }
});

test('đợi đủ cả khi thiếu hẹn giờ, có khoảng thời gian hoặc hẹn lẻ giây', () => {
  const dish = { ...INITIAL_RECIPES[0], prepTimeMinutes: 2, cookTimeMinutes: 5,
    steps: ['Để yên 15 phút.', 'Vắt ráo.', 'Ninh 20 phút.', 'Tắt bếp.', 'Chiên 3-5 phút rồi nấu thêm 2 phút.']
      .map((instruction, i) => ({ instruction, instructionEn: '', stepNumber: i + 1, timerSeconds: i === 1 ? 91 : undefined })) };
  const { phases, totalParallelMinutes } = buildMultiDishTimeline([dish]);
  assert.ok(phases[1].minuteMark >= 15);
  assert.ok(phases[2].minuteMark >= phases[1].minuteMark + 2);
  assert.ok(phases[3].minuteMark >= phases[2].minuteMark + 20);
  assert.ok(totalParallelMinutes >= phases[4].minuteMark + 7);
});
import {
  buildBatchPrepPlan,
  buildBatchPrepShoppingItems,
} from '../src/utils/batchPrep';

test('buildBatchPrepPlan creates 5 unique workday boxes with fridge/freezer split and grocery list', () => {
  const plan = buildBatchPrepPlan(INITIAL_RECIPES, {
    boxCount: 5,
    servingsPerBox: 2,
    seed: 2,
  });

  assert.equal(plan.boxes.length, 5);
  assert.equal(new Set(plan.boxes.map((b) => b.recipe.id)).size, 5);
  assert.equal(plan.boxes[0].storageZone, 'fridge');
  assert.equal(plan.boxes[1].storageZone, 'freezer');
  assert.equal(plan.boxes[2].storageZone, 'freezer');
  assert.ok(plan.sundayPrepMinutes > 0);
  assert.ok(plan.costPerBoxVnd > 0);

  const items = buildBatchPrepShoppingItems(plan, { assumeBasicStaples: true });
  assert.ok(items.length > 0);
  const expired = { name: items[0].name, expiresAt: "2000-01-01" };
  assert.deepEqual(buildBatchPrepShoppingItems(plan, { assumeBasicStaples: true, pantryItems: [expired] }).map(i => i.name), items.map(i => i.name));
});
