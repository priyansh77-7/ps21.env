import type { GraftGateway } from '../../gateway/GraftGateway';
import type { GraftCallTraceEntry, GraftServiceDescriptor } from '../../gateway/protocol';
import { AuthService } from '../../packages/grafts/auth-service';
import { OrdersService } from '../../packages/grafts/orders-service';
import type { OrderRecord, OrderStatus } from '../orders-service/orderRules';
import {
  computeExecutiveSummary,
  computeRevenueByCategory,
  computeTopCustomers,
  type CategoryRevenueRow,
  type CustomerSpendRow,
  type ExecutiveSummaryMetrics,
} from './analyticsRules';

interface AnalyticsEvent {
  type: 'order_created' | 'status_changed';
  orderId: string;
  timestamp: string;
  detail: string;
}

/**
 * Independent Analytics & Telemetry Aggregation Microservice.
 * Demonstrates BE-BE fan-out via Graftcode: calls OrdersService and AuthService
 * through their strongly-typed Graft packages without shared databases or manual HTTP clients.
 */
export class AnalyticsServiceImpl {
  private events: AnalyticsEvent[] = [];
  private gateway: GraftGateway;

  constructor(gateway: GraftGateway) {
    this.gateway = gateway;
  }

  public async recordOrderEvent(order: OrderRecord): Promise<{ recorded: boolean; totalEvents: number }> {
    this.events.unshift({
      type: 'order_created',
      orderId: order.id,
      timestamp: new Date().toISOString(),
      detail: `Recorded order ${order.id} for ${order.customerName} ($${(order.totalCents / 100).toFixed(2)})`,
    });
    return { recorded: true, totalEvents: this.events.length };
  }

  public async recordStatusTransition(
    orderId: string,
    previousStatus: OrderStatus,
    nextStatus: OrderStatus,
  ): Promise<{ recorded: boolean; totalEvents: number }> {
    this.events.unshift({
      type: 'status_changed',
      orderId,
      timestamp: new Date().toISOString(),
      detail: `Order ${orderId} transitioned ${previousStatus} -> ${nextStatus}`,
    });
    return { recorded: true, totalEvents: this.events.length };
  }

  public async getExecutiveSummary(): Promise<ExecutiveSummaryMetrics> {
    // BE-BE fan-out over Graftcode Gateway to OrdersService and AuthService
    const [orders, users] = await Promise.all([
      OrdersService.listOrders('all'),
      AuthService.listUsers(),
    ]);

    return computeExecutiveSummary(orders, users.length, this.gateway.getBeBeCallCount());
  }

  public async getRevenueByCategory(): Promise<CategoryRevenueRow[]> {
    const orders = await OrdersService.listOrders('all');
    return computeRevenueByCategory(orders);
  }

  public async getTopCustomers(): Promise<CustomerSpendRow[]> {
    const orders = await OrdersService.listOrders('all');
    return computeTopCustomers(orders);
  }

  public async getServiceCallTrace(limit = 40): Promise<GraftCallTraceEntry[]> {
    return this.gateway.getCallTrace(limit);
  }

  public async getServiceCatalog(): Promise<GraftServiceDescriptor[]> {
    return this.gateway.getServiceDescriptors();
  }
}
