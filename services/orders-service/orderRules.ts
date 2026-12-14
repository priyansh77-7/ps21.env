export type OrderStatus = 'pending' | 'processing' | 'shipped' | 'delivered' | 'cancelled';

export interface CatalogItem {
  sku: string;
  name: string;
  category: 'Compute Nodes' | 'Edge Gateways' | 'Telemetry Sensors' | 'Storage Arrays';
  unitPriceCents: number;
  inStock: number;
}

export interface OrderLineItem {
  sku: string;
  name: string;
  category: CatalogItem['category'];
  quantity: number;
  unitPriceCents: number;
  lineTotalCents: number;
}

export interface OrderRecord {
  id: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  shippingDestination: string;
  items: OrderLineItem[];
  subtotalCents: number;
  taxCents: number;
  shippingCents: number;
  totalCents: number;
  status: OrderStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CreateOrderInput {
  items: Array<{ sku: string; quantity: number }>;
  shippingDestination: string;
}

const VALID_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
};

export const TAX_RATE = 0.08;
export const FREE_SHIPPING_THRESHOLD_CENTS = 150000; // $1,500.00
export const STANDARD_SHIPPING_CENTS = 4500; // $45.00

export function canTransitionOrderStatus(current: OrderStatus, next: OrderStatus): boolean {
  return VALID_TRANSITIONS[current].includes(next);
}

export function getNextWorkflowStatus(current: OrderStatus): OrderStatus | null {
  if (current === 'pending') return 'processing';
  if (current === 'processing') return 'shipped';
  if (current === 'shipped') return 'delivered';
  return null;
}

export function validateCreateOrderInput(
  input: CreateOrderInput,
  catalogMap: Map<string, CatalogItem>,
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!input || typeof input !== 'object') {
    return { valid: false, errors: ['Order input is required.'] };
  }

  const destination = typeof input.shippingDestination === 'string' ? input.shippingDestination.trim() : '';
  if (destination.length < 4) {
    errors.push('Shipping destination must be at least 4 characters (e.g., city and facility).');
  }

  if (!Array.isArray(input.items) || input.items.length === 0) {
    errors.push('Select at least one catalog item to place an order.');
  } else {
    for (const item of input.items) {
      if (!item || typeof item.sku !== 'string' || !catalogMap.has(item.sku)) {
        errors.push(`Unknown product SKU: ${String(item?.sku ?? 'missing')}.`);
        continue;
      }
      if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 100) {
        errors.push(`Quantity for ${item.sku} must be an integer between 1 and 100.`);
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

export function computeOrderTotals(
  items: Array<{ sku: string; quantity: number }>,
  catalogMap: Map<string, CatalogItem>,
): {
  lineItems: OrderLineItem[];
  subtotalCents: number;
  taxCents: number;
  shippingCents: number;
  totalCents: number;
} {
  const lineItems: OrderLineItem[] = items.map((entry) => {
    const product = catalogMap.get(entry.sku);
    if (!product) {
      throw new Error(`Product SKU "${entry.sku}" not found in catalog.`);
    }
    const lineTotalCents = product.unitPriceCents * entry.quantity;
    return {
      sku: product.sku,
      name: product.name,
      category: product.category,
      quantity: entry.quantity,
      unitPriceCents: product.unitPriceCents,
      lineTotalCents,
    };
  });

  const subtotalCents = lineItems.reduce((sum, item) => sum + item.lineTotalCents, 0);
  const taxCents = Math.round(subtotalCents * TAX_RATE);
  const shippingCents = subtotalCents >= FREE_SHIPPING_THRESHOLD_CENTS || subtotalCents === 0 ? 0 : STANDARD_SHIPPING_CENTS;
  const totalCents = subtotalCents + taxCents + shippingCents;

  return { lineItems, subtotalCents, taxCents, shippingCents, totalCents };
}
