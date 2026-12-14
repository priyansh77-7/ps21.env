import { GraftConfig, invokeGraftMethod } from '../config';
import type {
  CategoryRevenueRow,
  CustomerSpendRow,
  ExecutiveSummaryMetrics,
} from '../../../services/analytics-service/analyticsRules';
import type { GraftCallTraceEntry, GraftServiceDescriptor } from '../../../gateway/protocol';
import type { OrderRecord, OrderStatus } from '../../../services/orders-service/orderRules';

export { GraftConfig };
export type {
  CategoryRevenueRow,
  CustomerSpendRow,
  ExecutiveSummaryMetrics,
  GraftCallTraceEntry,
  GraftServiceDescriptor,
};

/**
 * Strongly-typed Graft proxy for AnalyticsService.
 * Generated from services/analytics-service/AnalyticsService.ts — zero manual REST clients or DTO mappers.
 */
export class AnalyticsService {
  static recordOrderEvent(order: OrderRecord): Promise<{ recorded: boolean; totalEvents: number }> {
    return invokeGraftMethod<{ recorded: boolean; totalEvents: number }>(
      'AnalyticsService',
      'recordOrderEvent',
      [order],
    );
  }

  static recordStatusTransition(
    orderId: string,
    previousStatus: OrderStatus,
    nextStatus: OrderStatus,
  ): Promise<{ recorded: boolean; totalEvents: number }> {
    return invokeGraftMethod<{ recorded: boolean; totalEvents: number }>(
      'AnalyticsService',
      'recordStatusTransition',
      [orderId, previousStatus, nextStatus],
    );
  }

  static getExecutiveSummary(): Promise<ExecutiveSummaryMetrics> {
    return invokeGraftMethod<ExecutiveSummaryMetrics>('AnalyticsService', 'getExecutiveSummary', []);
  }

  static getRevenueByCategory(): Promise<CategoryRevenueRow[]> {
    return invokeGraftMethod<CategoryRevenueRow[]>('AnalyticsService', 'getRevenueByCategory', []);
  }

  static getTopCustomers(): Promise<CustomerSpendRow[]> {
    return invokeGraftMethod<CustomerSpendRow[]>('AnalyticsService', 'getTopCustomers', []);
  }

  static getServiceCallTrace(limit?: number): Promise<GraftCallTraceEntry[]> {
    return invokeGraftMethod<GraftCallTraceEntry[]>('AnalyticsService', 'getServiceCallTrace', [limit ?? 40]);
  }

  static getServiceCatalog(): Promise<GraftServiceDescriptor[]> {
    return invokeGraftMethod<GraftServiceDescriptor[]>('AnalyticsService', 'getServiceCatalog', []);
  }
}
