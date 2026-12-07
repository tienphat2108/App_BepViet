import type { UserRole } from '../types';

/**
 * Hệ thống chỉ còn đúng 2 vai trò: 'admin' và 'user'.
 * Mọi dữ liệu cũ mang nhãn 'super_admin' được tự động chuẩn hóa về 'admin'.
 */
export function normalizeUserRole(value: unknown): UserRole {
  if (value === 'admin' || value === 'super_admin') return 'admin';
  return 'user';
}

export function isAdminRole(role: unknown): boolean {
  return role === 'admin' || role === 'super_admin';
}
