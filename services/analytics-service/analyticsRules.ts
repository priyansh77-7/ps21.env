import type { OrderRecord } from '../orders-service/orderRules';

export interface CategoryRevenueRow {
  category: string;
  revenueCents: number;
  unitsSold: number;
  sharePercent: number;
}

export interface CustomerSpendRow {
  customerId: string;
  customerName: string;
  customerEmail: string;
  orderCount: number;
  totalSpendCents: number;
  lastOrderAt: string;
}

export interface ExecutiveSummaryMetrics {
  grossRevenueCents: number;
  totalOrders: number;
  activeOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  averageOrderValueCents: number;
  fulfillmentRatePercent: number;
  registeredUsers: number;
  totalBeBeCallsRecorded: number;
}

export function computeExecutiveSummary(
  orders: OrderRecord[],
  registeredUsers: number,
  totalBeBeCallsRecorded: number,
): ExecutiveSummaryMetrics {
  const nonCancelled = orders.filter((o) => o.status !== 'cancelled');
  const grossRevenueCents = nonCancelled.reduce((sum, o) => sum + o.totalCents, 0);
  const activeOrders = orders.filter((o) => o.status === 'pending' || o.status === 'processing' || o.status === 'shipped').length;
  const deliveredOrders = orders.filter((o) => o.status === 'delivered').length;
  const cancelledOrders = orders.filter((o) => o.status === 'cancelled').length;

  const averageOrderValueCents =
    nonCancelled.length > 0 ? Math.round(grossRevenueCents / nonCancelled.length) : 0;

  const fulfillmentRatePercent =
    nonCancelled.length > 0 ? Math.round((deliveredOrders / nonCancelled.length) * 1000) / 10 : 0;

  return {
    grossRevenueCents,
    totalOrders: orders.length,
    activeOrders,
    deliveredOrders,
    cancelledOrders,
    averageOrderValueCents,
    fulfillmentRatePercent,
    registeredUsers,
    totalBeBeCallsRecorded,
  };
}

export function computeRevenueByCategory(orders: OrderRecord[]): CategoryRevenueRow[] {
  const buckets = new Map<string, { revenueCents: number; unitsSold: number }>();

  for (const order of orders) {
    if (order.status === 'cancelled') continue;
    for (const item of order.items) {
      const current = buckets.get(item.category) ?? { revenueCents: 0, unitsSold: 0 };
      current.revenueCents += item.lineTotalCents;
      current.unitsSold += item.quantity;
      buckets.set(item.category, current);
    }
  }

  const grandTotal = Array.from(buckets.values()).reduce((sum, b) => sum + b.revenueCents, 0);

  return Array.from(buckets.entries())
    .map(([category, stats]) => ({
      category,
      revenueCents: stats.revenueCents,
      unitsSold: stats.unitsSold,
      sharePercent: grandTotal > 0 ? Math.round((stats.revenueCents / grandTotal) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.revenueCents - a.revenueCents);
}

export function computeTopCustomers(orders: OrderRecord[]): CustomerSpendRow[] {
  const byCustomer = new Map<string, CustomerSpendRow>();

  for (const order of orders) {
    if (order.status === 'cancelled') continue;
    const existing = byCustomer.get(order.customerId);
    if (!existing) {
      byCustomer.set(order.customerId, {
        customerId: order.customerId,
        customerName: order.customerName,
        customerEmail: order.customerEmail,
        orderCount: 1,
        totalSpendCents: order.totalCents,
        lastOrderAt: order.createdAt,
      });
    } else {
      existing.orderCount += 1;
      existing.totalSpendCents += order.totalCents;
      if (order.createdAt > existing.lastOrderAt) {
        existing.lastOrderAt = order.createdAt;
      }
    }
  }

  return Array.from(byCustomer.values()).sort((a, b) => b.totalSpendCents - a.totalSpendCents);
}
