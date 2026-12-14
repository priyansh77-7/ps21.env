import { GraftConfig, invokeGraftMethod } from '../config';
import type {
  CatalogItem,
  CreateOrderInput,
  OrderLineItem,
  OrderRecord,
  OrderStatus,
} from '../../../services/orders-service/orderRules';

export { GraftConfig };
export type { CatalogItem, CreateOrderInput, OrderLineItem, OrderRecord, OrderStatus };

/**
 * Strongly-typed Graft proxy for OrdersService.
 * Generated from services/orders-service/OrdersService.ts — zero manual REST clients or DTO mappers.
 */
export class OrdersService {
  static listCatalog(): Promise<CatalogItem[]> {
    return invokeGraftMethod<CatalogItem[]>('OrdersService', 'listCatalog', []);
  }

  static listOrders(statusFilter?: OrderStatus | 'all'): Promise<OrderRecord[]> {
    return invokeGraftMethod<OrderRecord[]>('OrdersService', 'listOrders', [statusFilter ?? 'all']);
  }

  static getOrderById(orderId: string): Promise<OrderRecord | null> {
    return invokeGraftMethod<OrderRecord | null>('OrdersService', 'getOrderById', [orderId]);
  }

  static createOrder(input: CreateOrderInput): Promise<OrderRecord> {
    return invokeGraftMethod<OrderRecord>('OrdersService', 'createOrder', [input]);
  }

  static updateOrderStatus(orderId: string, nextStatus: OrderStatus): Promise<OrderRecord> {
    return invokeGraftMethod<OrderRecord>('OrdersService', 'updateOrderStatus', [orderId, nextStatus]);
  }

  static cancelOrder(orderId: string): Promise<OrderRecord> {
    return invokeGraftMethod<OrderRecord>('OrdersService', 'cancelOrder', [orderId]);
  }
}
