import type { RecipeCollection, RecipeComment } from '../types';
import { normalizeIngredientName } from './shopping';
import { canvasToCompactDataUrl } from './storageQuota';

export const COOKSNAP_REWARD_XP = 25;

export const SUGGESTED_COLLECTION_NAMES: { vi: string; en: string }[] = [
  { vi: 'Mâm cơm đãi khách', en: 'Guest Dinners' },
  { vi: 'Món cuối tuần', en: 'Weekend Specials' },
  { vi: 'Ăn dặm cho bé', en: 'Kids & Toddlers' },
  { vi: 'Nấu nhanh 15 phút', en: '15-Min Quick Meals' },
];

export function createRecipeCollection(
  collections: RecipeCollection[],
  rawName: string,
  initialRecipeId?: string
): { collections: RecipeCollection[]; created: RecipeCollection | null } {
  const name = rawName.trim().slice(0, 48);
  if (!name) return { collections, created: null };

  const norm = normalizeIngredientName(name);
  const existing = collections.find((col) => normalizeIngredientName(col.name) === norm);
  if (existing) {
    if (initialRecipeId && !existing.recipeIds.includes(initialRecipeId)) {
      const updated = collections.map((col) =>
        col.id === existing.id
          ? { ...col, recipeIds: [...col.recipeIds, initialRecipeId] }
          : col
      );
      return {
        collections: updated,
        created: updated.find((col) => col.id === existing.id) ?? existing,
      };
    }
    return { collections, created: existing };
  }

  const created: RecipeCollection = {
    id: `col-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    recipeIds: initialRecipeId ? [initialRecipeId] : [],
    createdAt: new Date().toISOString(),
  };

  return {
    collections: [...collections, created],
    created,
  };
}

export function deleteRecipeCollection(
  collections: RecipeCollection[],
  collectionId: string
): RecipeCollection[] {
  return collections.filter((col) => col.id !== collectionId);
}

export function toggleRecipeInCollection(
  collections: RecipeCollection[],
  collectionId: string,
  recipeId: string
): RecipeCollection[] {
  return collections.map((col) => {
    if (col.id !== collectionId) return col;
    const exists = col.recipeIds.includes(recipeId);
    return {
      ...col,
      recipeIds: exists
        ? col.recipeIds.filter((id) => id !== recipeId)
        : [...col.recipeIds, recipeId],
    };
  });
}

export function getCollectionsForRecipe(
  collections: RecipeCollection[],
  recipeId: string
): RecipeCollection[] {
  return collections.filter((col) => col.recipeIds.includes(recipeId));
}

export function isRewardableCooksnap(comment: RecipeComment): boolean {
  return Boolean(comment.isCooksnap && comment.cooksnapPhotoUrl && comment.cooksnapPhotoUrl.trim().length > 0);
}

/**
 * Nén ảnh Cooksnap bằng canvas tối đa 720px để hiển thị sắc nét mà không làm đầy bộ nhớ cục bộ.
 */
export function compressCooksnapImage(file: File, maxDimension = 720): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không đọc được tệp ảnh.'));
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        reject(new Error('Dữ liệu ảnh trống.'));
        return;
      }
      const img = new Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        try {
          resolve(canvasToCompactDataUrl(canvas, 0.78));
        } catch {
          resolve(dataUrl);
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function removeRecipeFromCollections(collections: RecipeCollection[], id: string) {
  return collections.map(c => c.recipeIds.includes(id)
    ? { ...c, recipeIds: c.recipeIds.filter(recipeId => recipeId !== id) }
    : c);
}

export function countAvailableRecipes(collection: RecipeCollection, availableIds: Set<string>) {
  return new Set(collection.recipeIds.filter(id => availableIds.has(id))).size;
}
