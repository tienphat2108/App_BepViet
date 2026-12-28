import test from 'node:test';
import assert from 'node:assert/strict';
import { paths } from '../src/data/cookingAcademy';
import { INITIAL_RECIPES } from '../src/data/recipes';
import { level, loadProgress, percent, saveAnswer } from '../src/services/academyProgress';

test('academy lessons link to real recipes and completion is per learner', () => {
  assert.equal(percent([], {}), 0);
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    value: { getItem: (key: string) => store.get(key) ?? null, setItem: store.set.bind(store) },
    configurable: true,
  });
  const lessons = paths.flatMap(p => p.lessons);
  assert.equal(lessons.length, 12);
  assert.equal(new Set(lessons.map(l => l.id)).size, lessons.length);
  const first = lessons[0];
  store.set('academy:old', JSON.stringify({ cut: 0, taste: 1, prep: 0 }));
  assert.deepEqual(loadProgress('old'), { cut: 2, taste: 3 });
  assert.equal(percent(lessons, saveAnswer(undefined, first, (first.answer + 1) % first.options.length)!), 0);
  for (const choice of [-1, 1.5, 3, 4, '2']) {
    store.set('academy:v2:invalid', JSON.stringify({ cut: choice }));
    assert.equal(loadProgress('invalid'), null);
  }
  for (const l of lessons) {
    assert.ok([3, 4].includes(l.options.length));
    assert.ok(['basic', 'intermediate', 'practical'].includes(l.difficulty));
    for (const lang of ['vi', 'en'] as const) {
      for (const field of [l.scenario, l.question, l.explanation, ...l.options]) assert.ok(field[lang].trim());
      assert.equal(new Set(l.options.map(o => o[lang])).size, l.options.length);
    }
    assert.equal(saveAnswer(undefined, l, l.options.length), null);
    for (let i = 2; i < l.options.length; i++) {
      assert.ok(saveAnswer(undefined, l, i));
      assert.equal(loadProgress()?.[l.id], i);
    }
    assert.ok(l.recipeIds.some(id => INITIAL_RECIPES.some(r => r.id === id)));
    assert.ok(saveAnswer(undefined, l, l.answer));
  }
  assert.equal(level(loadProgress('guest')!), paths.length+1);
  assert.equal(level(loadProgress('other')!), 1);
});
