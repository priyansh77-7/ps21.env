import { extractBearerToken, getActiveInvocationContext } from '../../gateway/GraftGateway';
import { AuthService } from '../../packages/grafts/auth-service';
import { AnalyticsService } from '../../packages/grafts/analytics-service';
import {
  canTransitionOrderStatus,
  computeOrderTotals,
  validateCreateOrderInput,
  type CatalogItem,
  type CreateOrderInput,
  type OrderRecord,
  type OrderStatus,
} from './orderRules';

const INITIAL_CATALOG: CatalogItem[] = [
  {
    sku: 'CMP-NX800',
    name: 'NX-800 Bare-Metal Compute Blade',
    category: 'Compute Nodes',
    unitPriceCents: 245000,
    inStock: 18,
  },
  {
    sku: 'EDG-GW40',
    name: 'GW-40 Industrial Graft Gateway',
    category: 'Edge Gateways',
    unitPriceCents: 89000,
    inStock: 42,
  },
  {
    sku: 'SEN-TH12',
    name: 'TH-12 Thermal & Vibration Sensor Kit',
    category: 'Telemetry Sensors',
    unitPriceCents: 32000,
    inStock: 95,
  },
  {
    sku: 'STR-NV48',
    name: 'NV-48 Redundant NVMe Storage Shelf',
    category: 'Storage Arrays',
    unitPriceCents: 318000,
    inStock: 11,
  },
  {
    sku: 'CMP-ARM64',
    name: 'ARM-64 Low-Power Rack Node',
    category: 'Compute Nodes',
    unitPriceCents: 134000,
    inStock: 27,
  },
  {
    sku: 'EDG-MESH2',
    name: 'Mesh-2 Dual-Link Fiber Bridge',
    category: 'Edge Gateways',
    unitPriceCents: 64000,
    inStock: 34,
  },
];

/**
 * Independent Orders & Fulfillment Microservice.
 * Demonstrates BE-BE Graftcode communication: calls AuthService and AnalyticsService
 * via their strongly-typed Graft client packages rather than REST/fetch or shared state.
 */
export class OrdersServiceImpl {
  private catalog = new Map<string, CatalogItem>();
  private orders = new Map<string, OrderRecord>();
  private sequence = 4010;

  constructor() {
    for (const item of INITIAL_CATALOG) {
      this.catalog.set(item.sku, { ...item });
    }
    this.seedOrders();
  }

  private seedOrders(): void {
    const makeSeededOrder = (
      id: string,
      customerId: string,
      customerName: string,
      customerEmail: string,
      shippingDestination: string,
      items: Array<{ sku: string; quantity: number }>,
      status: OrderStatus,
      createdAt: string,
    ) => {
      const totals = computeOrderTotals(items, this.catalog);
      this.orders.set(id, {
        id,
        customerId,
        customerName,
        customerEmail,
        shippingDestination,
        items: totals.lineItems,
        subtotalCents: totals.subtotalCents,
        taxCents: totals.taxCents,
        shippingCents: totals.shippingCents,
        totalCents: totals.totalCents,
        status,
        createdAt,
        updatedAt: createdAt,
      });
    };

    makeSeededOrder(
      'ORD-4001',
      'usr_1003',
      'Priya Nair',
      'priya.nair@helioscompute.dev',
      'Austin DC-4, Texas',
      [
        { sku: 'CMP-NX800', quantity: 2 },
        { sku: 'EDG-GW40', quantity: 2 },
      ],
      'delivered',
      '2026-12-08T09:12:00.000Z',
    );
    makeSeededOrder(
      'ORD-4002',
      'usr_1004',
      'David Morales',
      'dmorales@vanguardedge.net',
      'Frankfurt Edge Hub, Germany',
      [
        { sku: 'STR-NV48', quantity: 1 },
        { sku: 'SEN-TH12', quantity: 4 },
      ],
      'delivered',
      '2026-12-09T15:30:00.000Z',
    );
    makeSeededOrder(
      'ORD-4003',
      'usr_1002',
      'Marcus Chen',
      'm.chen@pacificfab.com',
      'Singapore Tuas Depot',
      [
        { sku: 'EDG-GW40', quantity: 3 },
        { sku: 'EDG-MESH2', quantity: 2 },
      ],
      'shipped',
      '2026-12-11T06:45:00.000Z',
    );
    makeSeededOrder(
      'ORD-4004',
      'usr_1001',
      'Elena Rostova',
      'elena.rostova@nordicgrid.io',
      'Stockholm North Cluster, Sweden',
      [
        { sku: 'CMP-ARM64', quantity: 3 },
        { sku: 'SEN-TH12', quantity: 2 },
      ],
      'processing',
      '2026-12-12T13:20:00.000Z',
    );
    makeSeededOrder(
      'ORD-4005',
      'usr_1003',
      'Priya Nair',
      'priya.nair@helioscompute.dev',
      'Seattle Colocation Bay 9',
      [{ sku: 'STR-NV48', quantity: 1 }],
      'pending',
      '2026-12-13T19:05:00.000Z',
    );
  }

  private async verifyCallerOrThrow() {
    const ctx = getActiveInvocationContext();
    const token = extractBearerToken(ctx?.headers);
    if (!token) {
      throw new Error('Sign in required: missing Authorization token on GraftConfig headers.');
    }
    // BE-BE Graft invocation over Graftcode Gateway -> AuthService
    const verification = await AuthService.verifySession(token);
    if (!verification.valid || !verification.user) {
      throw new Error(verification.reason || 'Session verification failed.');
    }
    return verification.user;
  }

  public async listCatalog(): Promise<CatalogItem[]> {
    return Array.from(this.catalog.values());
  }

  public async listOrders(statusFilter: OrderStatus | 'all' = 'all'): Promise<OrderRecord[]> {
    const all = Array.from(this.orders.values()).sort((a, b) =>
      a.createdAt < b.createdAt ? 1 : -1,
    );
    if (!statusFilter || statusFilter === 'all') {
      return all;
    }
    return all.filter((order) => order.status === statusFilter);
  }

  public async getOrderById(orderId: string): Promise<OrderRecord | null> {
    return this.orders.get(orderId) ?? null;
  }

  public async createOrder(input: CreateOrderInput): Promise<OrderRecord> {
    // 1. Validate caller session via BE-BE Graft call to AuthService
    const caller = await this.verifyCallerOrThrow();

    // 2. Validate payload strictly against catalog rules
    const validation = validateCreateOrderInput(input, this.catalog);
    if (!validation.valid) {
      throw new Error(validation.errors.join(' '));
    }

    // 3. Enrich verified buyer profile via BE-BE Graft call to AuthService
    const verifiedProfile = (await AuthService.getUserProfile(caller.id)) ?? caller;

    // 4. Compute deterministic totals and persist order
    const totals = computeOrderTotals(input.items, this.catalog);
    this.sequence += 1;
    const now = new Date().toISOString();
    const order: OrderRecord = {
      id: `ORD-${this.sequence}`,
      customerId: verifiedProfile.id,
      customerName: verifiedProfile.name,
      customerEmail: verifiedProfile.email,
      shippingDestination: input.shippingDestination.trim(),
      items: totals.lineItems,
      subtotalCents: totals.subtotalCents,
      taxCents: totals.taxCents,
      shippingCents: totals.shippingCents,
      totalCents: totals.totalCents,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };

    this.orders.set(order.id, order);

    // 5. Notify AnalyticsService via BE-BE Graft call
    await AnalyticsService.recordOrderEvent(order);

    return order;
  }

  public async updateOrderStatus(orderId: string, nextStatus: OrderStatus): Promise<OrderRecord> {
    const caller = await this.verifyCallerOrThrow();
    const order = this.orders.get(orderId);
    if (!order) {
      throw new Error(`Order "${orderId}" not found.`);
    }

    const isOwnerCancelling = nextStatus === 'cancelled' && order.customerId === caller.id;
    const isStaff = caller.role === 'admin' || caller.role === 'operator';
    if (!isStaff && !isOwnerCancelling) {
      throw new Error('Only operators or administrators can advance fulfillment status.');
    }

    if (!canTransitionOrderStatus(order.status, nextStatus)) {
      throw new Error(`Cannot transition order ${orderId} from "${order.status}" to "${nextStatus}".`);
    }

    const previousStatus = order.status;
    order.status = nextStatus;
    order.updatedAt = new Date().toISOString();

    // Notify AnalyticsService via BE-BE Graft call
    await AnalyticsService.recordStatusTransition(order.id, previousStatus, nextStatus);

    return { ...order };
  }

  public async cancelOrder(orderId: string): Promise<OrderRecord> {
    return this.updateOrderStatus(orderId, 'cancelled');
  }
}
