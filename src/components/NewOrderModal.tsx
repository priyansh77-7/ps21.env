import { useEffect, useState, type FormEvent } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import {
  computeOrderTotals,
  type CatalogItem,
  type OrderRecord,
} from '../../services/orders-service/orderRules';
import { OrdersService } from '../lib/graftClient';
import { formatCurrency } from '../utils/format';

interface NewOrderModalProps {
  open: boolean;
  catalog: CatalogItem[];
  onClose: () => void;
  onOrderCreated: (order: OrderRecord) => Promise<void> | void;
}

export function NewOrderModal({ open, catalog, onClose, onOrderCreated }: NewOrderModalProps) {
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [shippingDestination, setShippingDestination] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (open && catalog.length > 0) {
      setQuantities((prev) => {
        const hasAny = Object.values(prev).some((q) => q > 0);
        if (hasAny) return prev;
        return { [catalog[0].sku]: 1 };
      });
      setErrorMessage(null);
    }
  }, [open, catalog]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const selectedItems = Object.entries(quantities)
    .filter(([, qty]) => qty > 0)
    .map(([sku, quantity]) => ({ sku, quantity }));

  const catalogMap = new Map(catalog.map((item) => [item.sku, item]));
  const totals = computeOrderTotals(selectedItems, catalogMap);

  const adjustQty = (sku: string, delta: number) => {
    setQuantities((prev) => {
      const nextVal = Math.max(0, Math.min(50, (prev[sku] ?? 0) + delta));
      return { ...prev, [sku]: nextVal };
    });
    setErrorMessage(null);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);

    const trimmedDest = shippingDestination.trim();
    if (trimmedDest.length < 4) {
      setErrorMessage('Enter a shipping destination of at least 4 characters (e.g., Tokyo Colocation DC-2).');
      return;
    }
    if (selectedItems.length === 0) {
      setErrorMessage('Select at least one hardware item before submitting your order.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await OrdersService.createOrder({
        items: selectedItems,
        shippingDestination: trimmedDest,
      });
      setShippingDestination('');
      setQuantities(catalog[0] ? { [catalog[0].sku]: 1 } : {});
      await onOrderCreated(created);
      onClose();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to create order.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-order-title"
    >
      <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 id="new-order-title" className="text-lg font-semibold text-slate-900">
              Create Hardware Order
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Calls OrdersService.createOrder() → AuthService.verifySession() → AnalyticsService.recordOrderEvent()
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close new order dialog"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {errorMessage && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {errorMessage}
            </div>
          )}

          <div>
            <label htmlFor="order-shipping-destination" className="block text-sm font-medium text-slate-800">
              Shipping Destination
            </label>
            <input
              id="order-shipping-destination"
              type="text"
              value={shippingDestination}
              onChange={(e) => {
                setShippingDestination(e.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              placeholder="e.g., Frankfurt Edge Hub, Rack B14"
              className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div>
            <p className="text-sm font-medium text-slate-800 mb-2">Catalog Line Items</p>
            <div className="divide-y divide-slate-200 rounded-lg border border-slate-200">
              {catalog.map((item) => {
                const qty = quantities[item.sku] ?? 0;
                return (
                  <div
                    key={item.sku}
                    className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900">{item.name}</p>
                      <p className="text-xs text-slate-500 font-mono">
                        {item.sku} · {item.category} · {formatCurrency(item.unitPriceCents)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => adjustQty(item.sku, -1)}
                        aria-label={`Decrease quantity for ${item.name}`}
                        disabled={qty === 0}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span
                        className="w-8 text-center font-mono text-sm font-medium text-slate-900 tabular-nums"
                        aria-label={`Quantity for ${item.name}`}
                      >
                        {qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => adjustQty(item.sku, 1)}
                        aria-label={`Increase quantity for ${item.name}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 space-y-1.5 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal ({selectedItems.reduce((sum, i) => sum + i.quantity, 0)} items)</span>
              <span className="font-mono tabular-nums">{formatCurrency(totals.subtotalCents)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Estimated Tax (8%)</span>
              <span className="font-mono tabular-nums">{formatCurrency(totals.taxCents)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Freight Shipping</span>
              <span className="font-mono tabular-nums">
                {totals.shippingCents === 0 ? 'Free ($1,500+)' : formatCurrency(totals.shippingCents)}
              </span>
            </div>
            <div className="pt-2 mt-2 border-t border-slate-200 flex justify-between font-semibold text-slate-900">
              <span>Order Total</span>
              <span className="font-mono tabular-nums">{formatCurrency(totals.totalCents)}</span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              {submitting ? 'Submitting Order...' : 'Submit Order'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
