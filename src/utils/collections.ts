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

const ALLOWED_COOKSNAP_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_COOKSNAP_FILE_BYTES = 8 * 1024 * 1024;

/**
 * Nén ảnh Cooksnap bằng canvas tối đa 720px để hiển thị sắc nét mà không làm đầy bộ nhớ cục bộ.
 */
export function compressCooksnapImage(file: File, maxDimension = 720): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!ALLOWED_COOKSNAP_MIME.has(file.type)) {
      reject(new Error('Chỉ hỗ trợ ảnh JPG, PNG hoặc WEBP.'));
      return;
    }
    if (file.size > MAX_COOKSNAP_FILE_BYTES) {
      reject(new Error('Ảnh quá lớn (tối đa 8 MB).'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không đọc được tệp ảnh.'));
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl || !/^data:image\/(?:jpeg|png|webp);base64,/i.test(dataUrl)) {
        reject(new Error('Dữ liệu ảnh không hợp lệ.'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Không thể giải mã tệp ảnh.'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Trình duyệt không hỗ trợ xử lý ảnh.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        try {
          resolve(canvasToCompactDataUrl(canvas, 0.78));
        } catch {
          reject(new Error('Không thể nén ảnh đã chọn.'));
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
