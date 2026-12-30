import { sanitizeExternalDishImageUrl } from '../assets/images';
import type { Recipe } from '../types';
import { isVisibleInDiscoverCatalog } from './communityPosts';

const MAX_LENGTH = 12_000;
const SAFE_ID = /^[a-zA-Z0-9:_-]{1,128}$/;
const UNSAFE_SCHEME_ID = /^(?:javascript|data|vbscript):/i;

function isSafeShareId(id: string): boolean {
  return SAFE_ID.test(id) && !UNSAFE_SCHEME_ID.test(id);
}

function text(value: string, required = false): string {
  if (typeof value !== 'string' || (required && !value.trim()) || /[<>@\u0000]|(?:javascript|data):/i.test(value)) {
    throw new Error('Invalid recipe text');
  }
  return value;
}

function image(value: string): string {
  if (typeof value !== 'string' || /[<>@]|%40|^\s*data:/i.test(value)) return '';
  return sanitizeExternalDishImageUrl(value);
}

// Chỉ chuyển các trường phục vụ nấu ăn. Áp dụng cùng danh sách ở cả hai đầu liên kết.
function recipeContent(r: Recipe) {
  if (!Array.isArray(r.ingredients) || !r.ingredients.length || !Array.isArray(r.steps) || !r.steps.length ||
      !['man', 'canh', 'xao', 'chay', 'sang', 'trang_mieng'].includes(r.category) ||
      !['bac', 'trung', 'nam', 'all'].includes(r.region) || !['easy', 'medium', 'hard'].includes(r.difficulty) ||
      !['sang', 'trua', 'toi', 'all'].includes(r.mealTime) ||
      !Number.isInteger(r.servings) || r.servings < 1 || r.servings > 50 ||
      ![r.prepTimeMinutes, r.cookTimeMinutes, r.calories, r.protein, r.carbs, r.fat]
        .every(n => Number.isFinite(n) && n >= 0 && n <= 10_000)) throw new Error('Invalid recipe');
  return {
    title: text(r.title, true), titleEn: text(r.titleEn), description: text(r.description),
    descriptionEn: text(r.descriptionEn), image: image(r.image), category: r.category,
    mealTime: r.mealTime, region: r.region, difficulty: r.difficulty, servings: r.servings,
    prepTimeMinutes: r.prepTimeMinutes, cookTimeMinutes: r.cookTimeMinutes,
    calories: r.calories, protein: r.protein, carbs: r.carbs, fat: r.fat,
    tags: r.tags.map(tag => text(tag)),
    ingredients: r.ingredients.map(({ name, nameEn, amount, unit, aisle }) => {
      if (!['vegetable', 'meat', 'seafood', 'spice', 'pantry'].includes(aisle)) throw new Error('Invalid aisle');
      return { name: text(name, true), nameEn: text(nameEn ?? ''), amount: text(amount), unit: text(unit), aisle };
    }),
    steps: r.steps.map(({ instruction, instructionEn, timerSeconds, tip, image: photo }, i) => {
      if (timerSeconds !== undefined && (!Number.isInteger(timerSeconds) || timerSeconds < 0 || timerSeconds > 86400)) {
        throw new Error('Invalid timer');
      }
      return {
        stepNumber: i + 1, instruction: text(instruction, true), instructionEn: text(instructionEn),
        timerSeconds, tip: text(tip ?? ''), image: image(photo ?? ''),
      };
    }),
  };
}

export function buildRecipeShareUrl(recipe: Recipe, baseUrl = window.location.href): string | null {
  if (!isVisibleInDiscoverCatalog(recipe)) return null;
  try {
    const url = new URL(baseUrl);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
    url.search = '';
    url.hash = '';
    if (recipe.isCustom) {
      const bytes = new TextEncoder().encode(JSON.stringify(recipeContent(recipe)));
      if (bytes.length > MAX_LENGTH) return null;
      const encoded = btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
      url.searchParams.set('sharedRecipe', encoded);
    } else {
      if (!isSafeShareId(recipe.id)) return null;
      url.searchParams.set('recipe', recipe.id);
    }
    return url.href.length <= MAX_LENGTH ? url.href : null;
  } catch {
    return null;
  }
}

export function decodeRecipeShareUrl(search: URLSearchParams, catalog: readonly Recipe[]): Recipe | null {
  const ids = search.getAll('recipe');
  const payloads = search.getAll('sharedRecipe');
  if (ids.length + payloads.length !== 1) return null;
  if (ids.length) {
    if (!isSafeShareId(ids[0])) return null;
    return catalog.find(r => r.id === ids[0] && isVisibleInDiscoverCatalog(r)) ?? null;
  }
  const raw = payloads[0];
  if (raw.length > MAX_LENGTH || !/^[A-Za-z0-9_-]+$/.test(raw)) return null;
  try {
    const bytes = Uint8Array.from(atob(raw.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
    const content = recipeContent(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
    return {
      ...content, id: 'shared-' + crypto.getRandomValues(new Uint32Array(4)).join('-'),
      author: { name: 'Công thức được chia sẻ', avatar: '' },
      isCustom: true, isPrivate: true, isCommunityShared: false, likesCount: 0, comments: [],
    };
  } catch {
    return null;
  }
}
