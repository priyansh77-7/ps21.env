import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canTransitionOrderStatus,
  computeOrderTotals,
  validateCreateOrderInput,
  type CatalogItem,
  type OrderRecord,
} from '../services/orders-service/orderRules';
import {
  computeExecutiveSummary,
  computeRevenueByCategory,
  computeTopCustomers,
} from '../services/analytics-service/analyticsRules';
import {
  parseGraftRequest,
  sanitizeArgsSummary,
  validateMethodInvocation,
} from '../gateway/protocol';
import { GraftConfig } from '../packages/grafts/config';
import { AuthService } from '../packages/grafts/auth-service';
import { OrdersService } from '../packages/grafts/orders-service';
import { AnalyticsService } from '../packages/grafts/analytics-service';
import { InProcessGatewayTransport } from '../gateway/nodeBeBeTransport';
import { createConfiguredGateway } from '../services/registry';

const SAMPLE_CATALOG = new Map<string, CatalogItem>([
  [
    'CMP-NX800',
    {
      sku: 'CMP-NX800',
      name: 'NX-800 Bare-Metal Compute Blade',
      category: 'Compute Nodes',
      unitPriceCents: 245000,
      inStock: 10,
    },
  ],
  [
    'SEN-TH12',
    {
      sku: 'SEN-TH12',
      name: 'TH-12 Thermal Sensor Kit',
      category: 'Telemetry Sensors',
      unitPriceCents: 32000,
      inStock: 50,
    },
  ],
]);

test('orderRules computes totals with free shipping above threshold and standard shipping below', () => {
  const smallOrder = computeOrderTotals([{ sku: 'SEN-TH12', quantity: 2 }], SAMPLE_CATALOG);
  assert.equal(smallOrder.subtotalCents, 64000);
  assert.equal(smallOrder.taxCents, 5120);
  assert.equal(smallOrder.shippingCents, 4500);
  assert.equal(smallOrder.totalCents, 73620);

  const largeOrder = computeOrderTotals([{ sku: 'CMP-NX800', quantity: 1 }], SAMPLE_CATALOG);
  assert.equal(largeOrder.subtotalCents, 245000);
  assert.equal(largeOrder.shippingCents, 0);
  assert.equal(largeOrder.totalCents, 245000 + Math.round(245000 * 0.08));
});

test('orderRules validates input and rejects invalid status transitions', () => {
  const emptyRes = validateCreateOrderInput({ items: [], shippingDestination: 'NY' }, SAMPLE_CATALOG);
  assert.equal(emptyRes.valid, false);
  assert.ok(emptyRes.errors.length >= 2);

  assert.equal(canTransitionOrderStatus('pending', 'processing'), true);
  assert.equal(canTransitionOrderStatus('pending', 'cancelled'), true);
  assert.equal(canTransitionOrderStatus('pending', 'delivered'), false);
  assert.equal(canTransitionOrderStatus('delivered', 'cancelled'), false);
});

test('analyticsRules aggregates gross revenue, category share, and top customers excluding cancelled orders', () => {
  const orders: OrderRecord[] = [
    {
      id: 'ORD-1',
      customerId: 'u1',
      customerName: 'Alice',
      customerEmail: 'alice@example.com',
      shippingDestination: 'Austin',
      items: [
        {
          sku: 'CMP-NX800',
          name: 'Blade',
          category: 'Compute Nodes',
          quantity: 1,
          unitPriceCents: 100000,
          lineTotalCents: 100000,
        },
      ],
      subtotalCents: 100000,
      taxCents: 8000,
      shippingCents: 0,
      totalCents: 108000,
      status: 'delivered',
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    },
    {
      id: 'ORD-2',
      customerId: 'u2',
      customerName: 'Bob',
      customerEmail: 'bob@example.com',
      shippingDestination: 'Berlin',
      items: [
        {
          sku: 'SEN-TH12',
          name: 'Sensor',
          category: 'Telemetry Sensors',
          quantity: 2,
          unitPriceCents: 50000,
          lineTotalCents: 100000,
        },
      ],
      subtotalCents: 100000,
      taxCents: 8000,
      shippingCents: 0,
      totalCents: 108000,
      status: 'cancelled',
      createdAt: '2026-12-11T00:00:00.000Z',
      updatedAt: '2026-12-11T00:00:00.000Z',
    },
  ];

  const summary = computeExecutiveSummary(orders, 4, 9);
  assert.equal(summary.grossRevenueCents, 108000);
  assert.equal(summary.deliveredOrders, 1);
  assert.equal(summary.cancelledOrders, 1);
  assert.equal(summary.fulfillmentRatePercent, 100);
  assert.equal(summary.registeredUsers, 4);

  const byCat = computeRevenueByCategory(orders);
  assert.equal(byCat.length, 1);
  assert.equal(byCat[0].category, 'Compute Nodes');
  assert.equal(byCat[0].sharePercent, 100);

  const customers = computeTopCustomers(orders);
  assert.equal(customers.length, 1);
  assert.equal(customers[0].customerName, 'Alice');
});

test('protocol blocks prototype/private method calls and redacts sensitive args', () => {
  const allowed = new Set(['listOrders', 'createOrder']);
  assert.equal(validateMethodInvocation('OrdersService', '__proto__', allowed).valid, false);
  assert.equal(validateMethodInvocation('OrdersService', 'constructor', allowed).valid, false);
  assert.equal(validateMethodInvocation('OrdersService', '_secret', allowed).valid, false);
  assert.equal(validateMethodInvocation('OrdersService', 'deleteAll', allowed).valid, false);
  assert.equal(validateMethodInvocation('OrdersService', 'listOrders', allowed).valid, true);

  const redacted = sanitizeArgsSummary([{ email: 'a@b.com', password: 'super-secret-value' }]);
  assert.ok(!redacted.includes('super-secret-value'));
  assert.ok(redacted.includes('[redacted]'));

  const malformed = parseGraftRequest('not-json');
  assert.ok(malformed.error);
});

test('multi-service FE-BE and BE-BE Graft invocation flow enforces auth and records lineage', async () => {
  const { gateway } = createConfiguredGateway();
  const transport = new InProcessGatewayTransport(gateway);
  GraftConfig.setTransport(transport);

  // 1. Unauthenticated order creation must be rejected via AuthService check
  await assert.rejects(
    () =>
      OrdersService.createOrder({
        items: [{ sku: 'EDG-GW40', quantity: 1 }],
        shippingDestination: 'Zurich Edge Facility',
      }),
    /Sign in required/i,
  );

  // 2. Register a new account and verify scrypt authentication
  const registered = await AuthService.registerUser({
    name: 'Samira Patel',
    email: 'samira@gridops.io',
    organization: 'GridOps Labs',
    role: 'operator',
    password: 'StrongPassword2026!',
  });
  assert.equal(registered.user.email, 'samira@gridops.io');
  assert.ok(registered.token.includes('.'));

  await assert.rejects(
    () => AuthService.authenticate({ email: 'samira@gridops.io', password: 'WrongPassword!' }),
    /Invalid email or password/i,
  );

  const signedIn = await AuthService.authenticate({
    email: 'samira@gridops.io',
    password: 'StrongPassword2026!',
  });
  assert.equal(signedIn.user.id, registered.user.id);

  // 3. Attach Bearer token to transport headers and create an order (triggers FE-BE + 3 BE-BE hops)
  transport.setDefaultHeaders({ Authorization: `Bearer ${signedIn.token}` });
  const createdOrder = await OrdersService.createOrder({
    items: [{ sku: 'EDG-GW40', quantity: 2 }],
    shippingDestination: 'Zurich Edge Facility',
  });
  assert.equal(createdOrder.customerName, 'Samira Patel');
  assert.equal(createdOrder.status, 'pending');

  // 4. Advance order status (triggers BE-BE AuthService.verifySession + AnalyticsService.recordStatusTransition)
  const updated = await OrdersService.updateOrderStatus(createdOrder.id, 'processing');
  assert.equal(updated.status, 'processing');

  // 5. AnalyticsService.getExecutiveSummary performs BE-BE fan-out to OrdersService + AuthService
  const summary = await AnalyticsService.getExecutiveSummary();
  assert.equal(summary.registeredUsers, 5);
  assert.ok(summary.totalOrders >= 6);
  assert.ok(summary.totalBeBeCallsRecorded >= 5);

  const trace = await AnalyticsService.getServiceCallTrace(50);
  assert.ok(trace.some((t) => t.direction === 'BE-BE' && t.caller === 'OrdersService' && t.targetService === 'AuthService'));
  assert.ok(trace.some((t) => t.direction === 'BE-BE' && t.caller === 'OrdersService' && t.targetService === 'AnalyticsService'));
  assert.ok(trace.some((t) => t.direction === 'BE-BE' && t.caller === 'AnalyticsService' && t.targetService === 'OrdersService'));

  GraftConfig.setTransport(null);
});
