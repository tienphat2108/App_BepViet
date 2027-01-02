import type { ChatbotAction, ChatbotKnowledgeEntry } from '../data/chatbotKnowledge';

export const CHATBOT_CUSTOM_KB_KEY = 'bepviet_chatbot_custom_kb_v1';
export const CHATBOT_KB_PREFIX = CHATBOT_CUSTOM_KB_KEY + ':';

export type CustomChatbotActionTarget =
  | 'none'
  | 'discover'
  | 'daily-menu'
  | 'nutrition'
  | 'shopping'
  | 'settings';

export interface CustomKnowledgeInput {
  keywordsText: string;
  answer: string;
  actionTarget?: CustomChatbotActionTarget;
}

function buildActionFromTarget(target: CustomChatbotActionTarget | undefined): ChatbotAction | undefined {
  switch (target) {
    case 'discover':
      return { type: 'navigate', tab: 'discover', labelVi: 'Mở Khám phá', labelEn: 'Open Discover' };
    case 'daily-menu':
      return { type: 'navigate', tab: 'daily-menu', labelVi: 'Mở Thực đơn', labelEn: 'Open Menu' };
    case 'nutrition':
      return { type: 'navigate', tab: 'nutrition', labelVi: 'Mở Dinh dưỡng', labelEn: 'Open Nutrition' };
    case 'shopping':
      return { type: 'navigate', tab: 'shopping', labelVi: 'Mở Đi chợ & Tủ lạnh', labelEn: 'Open Grocery & Fridge' };
    case 'settings':
      return { type: 'settings', labelVi: 'Mở Cài đặt', labelEn: 'Open Settings' };
    case 'none':
    default:
      return undefined;
  }
}

export function actionToTarget(action?: ChatbotAction): CustomChatbotActionTarget {
  if (!action) return 'none';
  if (action.type === 'settings') return 'settings';
  if (action.type === 'navigate') {
    if (
      action.tab === 'discover' ||
      action.tab === 'daily-menu' ||
      action.tab === 'nutrition' ||
      action.tab === 'shopping'
    ) {
      return action.tab;
    }
  }
  return 'none';
}

export function parseKeywordsInput(raw: string): string[] {
  return raw
    .split(/[,;\n]+/)
    .map((item) => item.trim())
    .filter((item) => item.length >= 2);
}

export function createCustomKnowledgeEntry(input: CustomKnowledgeInput): ChatbotKnowledgeEntry | null {
  const keywords = parseKeywordsInput(input.keywordsText);
  const answer = input.answer.trim();
  if (keywords.length === 0 || !answer) return null;

  return {
    id: `custom-kb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    topic: 'overview',
    keywords,
    answerVi: answer,
    answerEn: answer,
    action: buildActionFromTarget(input.actionTarget),
  };
}

export function updateCustomKnowledgeEntry(
  entries: ChatbotKnowledgeEntry[],
  id: string,
  input: CustomKnowledgeInput
): ChatbotKnowledgeEntry[] {
  const keywords = parseKeywordsInput(input.keywordsText);
  const answer = input.answer.trim();
  if (keywords.length === 0 || !answer) return entries;

  return entries.map((entry) =>
    entry.id === id
      ? {
          ...entry,
          keywords,
          answerVi: answer,
          answerEn: answer,
          action: buildActionFromTarget(input.actionTarget),
        }
      : entry
  );
}

export function deleteCustomKnowledgeEntry(
  entries: ChatbotKnowledgeEntry[],
  id: string
): ChatbotKnowledgeEntry[] {
  return entries.filter((entry) => entry.id !== id);
}

export function loadCustomChatbotKnowledge(owner: string): ChatbotKnowledgeEntry[] {
  try {
    const raw = localStorage.getItem(CHATBOT_KB_PREFIX + owner.trim().toLowerCase());
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ChatbotKnowledgeEntry =>
        Boolean(item) &&
        typeof item.id === 'string' && item.id.startsWith('custom-kb-') &&
        Array.isArray(item.keywords) &&
        item.keywords.every((word: unknown) => typeof word === 'string') &&
        item.keywords.length > 0 &&
        typeof item.answerVi === 'string'
    );
  } catch {
    return [];
  }
}

export function saveCustomChatbotKnowledge(owner: string, entries: ChatbotKnowledgeEntry[]): void {
  try {
    localStorage.setItem(CHATBOT_KB_PREFIX + owner.trim().toLowerCase(), JSON.stringify(entries.slice(0, 100)));
  } catch {
    // Bỏ qua lỗi lưu bộ nhớ cục bộ.
  }
}
