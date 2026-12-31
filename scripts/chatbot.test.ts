import assert from 'node:assert/strict';
import { APP_GUIDES } from '../src/data/chatbotKnowledge';
import { parseSettingRequest } from '../src/services/assistantSettings';
import { INITIAL_RECIPES } from '../src/data/recipes';
import { generateChatbotReply } from '../src/services/chatbotEngine';
import {
  createCustomKnowledgeEntry,
  deleteCustomKnowledgeEntry,
  updateCustomKnowledgeEntry,
} from '../src/services/chatbotCustomKnowledge';
import { addDaysToIsoDate, evaluateRecipePantryMatch } from '../src/utils/pantry';
import type { PantryItem } from '../src/types';

const ctx = { language: 'vi' as const, recipes: INITIAL_RECIPES, userName: 'Minh' };

// 1. Greeting
{
  const reply = generateChatbotReply('Xin chào', ctx);
  assert.equal(reply.matchedId, 'greeting');
  assert.ok(reply.text.includes('Minh'));
}

// 2. System overview & settings knowledge
{
  const overview = generateChatbotReply('Bếp Việt có những tính năng nào?', ctx);
  assert.equal(overview.matchedId, 'sys-overview');
  assert.equal(overview.action?.type, 'navigate');

  const account = generateChatbotReply('Đổi tên và số điện thoại ở đâu?', ctx);
  assert.equal(account.matchedId, 'sys-account-profile');
  assert.equal(account.action?.type, 'settings');

  const water = generateChatbotReply('Bật nhắc uống nước mỗi 2 giờ như thế nào?', ctx);
  assert.equal(water.matchedId, 'sys-water-reminder');
}

// 3. Live calorie lookup from LOCAL_FOODS
{
  const reply = generateChatbotReply('Phở bò bao nhiêu calo?', ctx);
  assert.equal(reply.matchedId, 'food:local-pho-bo');
  assert.ok(reply.text.includes('kcal'));
}

// 4. Live recipe lookup (exact & natural short phrase like "Cách nấu phở bò")
{
  const first = INITIAL_RECIPES[0];
  const reply = generateChatbotReply(`Cách nấu ${first.title}`, ctx);
  assert.equal(reply.matchedId, `recipe:${first.id}`);
  assert.equal(reply.action?.type, 'open_recipe');

  const phoRecipe = generateChatbotReply('Cách nấu phở bò', ctx);
  assert.equal(phoRecipe.action?.type, 'open_recipe');
  assert.ok(phoRecipe.text.toLowerCase().includes('phở bò'));
}

// 5. Extensible extraKnowledge for future training
{
  const reply = generateChatbotReply('Giờ mở cửa hỗ trợ là khi nào?', {
    ...ctx,
    extraKnowledge: [
      {
        id: 'custom-hours',
        topic: 'overview',
        keywords: ['gio mo cua ho tro'],
        answerVi: 'Đội ngũ hỗ trợ trực từ 8h đến 21h mỗi ngày.',
        answerEn: 'Support is available 8am-9pm daily.',
      },
    ],
  });
  assert.equal(reply.matchedId, 'custom-hours');
}

// 6. Custom Knowledge CRUD helper + priority over built-in answers
{
  const entry = createCustomKnowledgeEntry({
    keywordsText: 'bí quyết kho thịt mềm, kho thịt sao cho ngon',
    answer: 'Kho lửa liu riu 2 lần với nước dừa tươi để thịt mềm rục mà không nát.',
    actionTarget: 'discover',
  });
  assert.ok(entry);
  const reply = generateChatbotReply('Kho thịt sao cho ngon?', {
    ...ctx,
    extraKnowledge: [entry],
  });
  assert.equal(reply.matchedId, entry.id);
  assert.ok(reply.text.includes('nước dừa tươi'));
  assert.equal(reply.action?.type, 'navigate');

  const updated = updateCustomKnowledgeEntry([entry], entry.id, {
    keywordsText: 'bí quyết kho thịt mềm',
    answer: 'Đã cập nhật bí quyết mới.',
    actionTarget: 'none',
  });
  assert.equal(updated[0].answerVi, 'Đã cập nhật bí quyết mới.');
  assert.equal(deleteCustomKnowledgeEntry(updated, entry.id).length, 0);
}

// 7. Context-aware active recipe substitutions & missing fridge items
{
  const thitKho = INITIAL_RECIPES.find((r) => r.id === 'thit-kho-tau')!;
  const subReply = generateChatbotReply('Món này không có nước dừa tươi thay bằng gì?', {
    ...ctx,
    activeRecipe: thitKho,
  });
  assert.equal(subReply.matchedId, 'ctx-sub:thit-kho-tau');
  assert.ok(subReply.text.includes('đường phèn'));
}

// 8. Context-aware Virtual Fridge rescue recommendation
{
  const pantry: PantryItem[] = [
    {
      id: 'p-1',
      name: 'Thịt ba chỉ',
      quantity: '500 g',
      aisle: 'meat',
      zone: 'fridge',
      expiresAt: addDaysToIsoDate(1),
      addedAt: new Date().toISOString(),
    },
    {
      id: 'p-2',
      name: 'Trứng vịt',
      quantity: '4 quả',
      aisle: 'meat',
      zone: 'fridge',
      expiresAt: addDaysToIsoDate(2),
      addedAt: new Date().toISOString(),
    },
  ];
  const matchMap = new Map(
    INITIAL_RECIPES.map((r) => [r.id, evaluateRecipePantryMatch(r, pantry, { assumeBasicStaples: true })])
  );
  const fridgeReply = generateChatbotReply('Tủ lạnh nhà mình tối nay nấu gì?', {
    ...ctx,
    pantryItems: pantry,
    pantryMatchMap: matchMap,
  });
  assert.equal(fridgeReply.matchedId, 'ctx-fridge-rescue');
  assert.equal(fridgeReply.action?.type, 'open_recipe');
}



for (const guide of APP_GUIDES) {
  for (const keyword of guide.keywords) {
    const reply = generateChatbotReply(keyword, ctx);
    assert.equal(reply.matchedId, guide.id, keyword);
    assert.ok(['navigate', 'settings'].includes(reply.action!.type));
  }
}
assert.equal(parseSettingRequest('Bật nhắc uống nước mỗi 2 giờ như thế nào?'), null);
assert.equal(parseSettingRequest('Bắt đầu học lập trình'), null);
assert.equal(parseSettingRequest('Tắt nhắc uống nước mỗi 3 giờ'), 'unsupported');
assert.equal(generateChatbotReply('Cách lập trình Python?', ctx).matchedId, 'fallback');
console.log('OK - chatbot engine and app guides passed.');
