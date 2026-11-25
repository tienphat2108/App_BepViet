import { Recipe, User } from '../types';

export const ADMIN_AUTHOR_NAME = 'Ban Quản Trị Bếp Việt';

/** Món tự tạo của đúng tài khoản đang đăng nhập: sổ tay và trang cá nhân dùng chung một luật. */
export function isRecipeOwnedBy(recipe: Recipe, user: User): boolean {
  if (!recipe.isCustom) return false;
  const author = recipe.author;
  if (!author) return false;
  if (author.name === ADMIN_AUTHOR_NAME) {
    return user.role === 'super_admin' || user.role === 'admin';
  }
  if (author.email && user.email) {
    return author.email.toLowerCase() === user.email.toLowerCase();
  }
  if (author.id && author.id === user.id) return true;
  return Boolean(author.name) && author.name === user.name;
}