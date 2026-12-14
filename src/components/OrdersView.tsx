import { useState } from 'react';
import { Search } from 'lucide-react';
import {
  getNextWorkflowStatus,
  type OrderRecord,
  type OrderStatus,
} from '../../services/orders-service/orderRules';
import { OrdersService } from '../lib/graftClient';
import { formatCurrency, formatShortDate, getOrderStatusMeta } from '../utils/format';

interface OrdersViewProps {
  orders: OrderRecord[];
  loading: boolean;
  onOpenNewOrder: () => void;
  onOrdersMutated: () => Promise<void> | void;
}

const STATUS_FILTERS: Array<{ id: OrderStatus | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'processing', label: 'Processing' },
  { id: 'shipped', label: 'Shipped' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'cancelled', label: 'Cancelled' },
];

export function OrdersView({
  orders,
  loading,
  onOpenNewOrder,
  onOrdersMutated,
}: OrdersViewProps) {
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredOrders = orders.filter((order) => {
    if (statusFilter !== 'all' && order.status !== statusFilter) {
      return false;
    }
    if (!normalizedQuery) return true;
    return (
      order.id.toLowerCase().includes(normalizedQuery) ||
      order.customerName.toLowerCase().includes(normalizedQuery) ||
      order.customerEmail.toLowerCase().includes(normalizedQuery) ||
      order.shippingDestination.toLowerCase().includes(normalizedQuery) ||
      order.items.some(
        (item) =>
          item.sku.toLowerCase().includes(normalizedQuery) ||
          item.name.toLowerCase().includes(normalizedQuery),
      )
    );
  });

  const handleAdvanceStatus = async (order: OrderRecord) => {
    const nextStatus = getNextWorkflowStatus(order.status);
    if (!nextStatus) return;
    setActionError(null);
    setBusyOrderId(order.id);
    try {
      await OrdersService.updateOrderStatus(order.id, nextStatus);
      await onOrdersMutated();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update order status.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    setActionError(null);
    setBusyOrderId(orderId);
    try {
      await OrdersService.cancelOrder(orderId);
      await onOrdersMutated();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to cancel order.');
    } finally {
      setBusyOrderId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Orders & Fulfillment
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Managed directly via @graft/orders-service. Status mutations verify caller identity via AuthService and emit events to AnalyticsService.
          </p>
        </div>
      </div>

      {actionError && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {actionError}
        </div>
      )}

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search orders by ID, customer, destination, or SKU"
            placeholder="Search order ID, account, destination, SKU..."
            className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>

        <div
          className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
          role="tablist"
          aria-label="Filter orders by fulfillment status"
        >
          {STATUS_FILTERS.map((filter) => (
            <button
              key={filter.id}
              type="button"
              role="tab"
              aria-selected={statusFilter === filter.id}
              onClick={() => setStatusFilter(filter.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === filter.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {filter.label}
            </button>
          ))}
        </div>
      </div>

      {/* High-density Orders Table */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="px-6 py-3.5">Order</th>
                <th className="px-4 py-3.5">Account & Destination</th>
                <th className="px-4 py-3.5">Items</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5 text-right">Total</th>
                <th className="px-6 py-3.5 text-right">Workflow Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {loading && orders.length === 0 ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan={6} className="px-6 py-4">
                      <div className="h-5 w-full rounded bg-slate-100" />
                    </td>
                  </tr>
                ))
              ) : filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center">
                    <p className="text-sm font-medium text-slate-800">No matching orders found</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Adjust your search query or status filter, or submit a new hardware order.
                    </p>
                    <div className="mt-4 flex items-center justify-center gap-3">
                      {(statusFilter !== 'all' || searchQuery) && (
                        <button
                          type="button"
                          onClick={() => {
                            setStatusFilter('all');
                            setSearchQuery('');
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Reset Filters
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={onOpenNewOrder}
                        className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                      >
                        Create Order
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order) => {
                  const statusMeta = getOrderStatusMeta(order.status);
                  const nextStatus = getNextWorkflowStatus(order.status);
                  const canCancel = order.status === 'pending' || order.status === 'processing';
                  const isBusy = busyOrderId === order.id;

                  return (
                    <tr key={order.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-6 py-4 align-top whitespace-nowrap">
                        <p className="font-mono text-sm font-semibold text-slate-900">{order.id}</p>
                        <p className="mt-0.5 text-xs text-slate-500">{formatShortDate(order.createdAt)}</p>
                      </td>
                      <td className="px-4 py-4 align-top">
                        <p className="font-medium text-slate-900">{order.customerName}</p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {order.shippingDestination}
                        </p>
                      </td>
                      <td className="px-4 py-4 align-top">
                        <ul className="space-y-0.5 text-xs text-slate-700">
                          {order.items.map((item) => (
                            <li key={item.sku}>
                              <span className="font-mono text-slate-500 tabular-nums">{item.quantity}×</span>{' '}
                              {item.name}
                            </li>
                          ))}
                        </ul>
                      </td>
                      <td className="px-4 py-4 align-top whitespace-nowrap">
                        <span className={`text-sm ${statusMeta.textClass}`}>{statusMeta.label}</span>
                      </td>
                      <td className="px-4 py-4 align-top text-right whitespace-nowrap">
                        <p className="font-mono font-semibold text-slate-900 tabular-nums">
                          {formatCurrency(order.totalCents)}
                        </p>
                        <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
                          Tax {formatCurrency(order.taxCents)}
                        </p>
                      </td>
                      <td className="px-6 py-4 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          {nextStatus && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleAdvanceStatus(order)}
                              aria-label={`Advance order ${order.id} to ${nextStatus}`}
                              className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-50 transition-colors"
                            >
                              {isBusy ? 'Updating...' : `Mark ${nextStatus.charAt(0).toUpperCase()}${nextStatus.slice(1)}`}
                            </button>
                          )}
                          {canCancel && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleCancelOrder(order.id)}
                              aria-label={`Cancel order ${order.id}`}
                              className="rounded-md border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 transition-colors"
                            >
                              Cancel
                            </button>
                          )}
                          {!nextStatus && !canCancel && (
                            <span className="text-xs text-slate-400">Finalized</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
