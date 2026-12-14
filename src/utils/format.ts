import type { OrderStatus } from '../../services/orders-service/orderRules';
import type { UserRole } from '../../services/auth-service/types';

export function formatCurrency(cents: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

export function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getOrderStatusMeta(status: OrderStatus): { label: string; textClass: string } {
  switch (status) {
    case 'delivered':
      return { label: 'Delivered', textClass: 'text-emerald-700 font-medium' };
    case 'shipped':
      return { label: 'Shipped', textClass: 'text-blue-700 font-medium' };
    case 'processing':
      return { label: 'Processing', textClass: 'text-amber-700 font-medium' };
    case 'pending':
      return { label: 'Pending', textClass: 'text-slate-700 font-medium' };
    case 'cancelled':
      return { label: 'Cancelled', textClass: 'text-red-700 font-medium' };
  }
}

export function getRoleLabel(role: UserRole): string {
  if (role === 'admin') return 'Administrator';
  if (role === 'operator') return 'Operator';
  return 'Customer';
}
