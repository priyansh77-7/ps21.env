import { useState } from 'react';
import { ArrowRight, RefreshCw } from 'lucide-react';
import type {
  CategoryRevenueRow,
  CustomerSpendRow,
  ExecutiveSummaryMetrics,
} from '../../services/analytics-service/analyticsRules';
import type { GraftCallTraceEntry } from '../../gateway/protocol';
import { formatCurrency, formatShortDate, formatTime } from '../utils/format';

interface OverviewViewProps {
  summary: ExecutiveSummaryMetrics | null;
  categories: CategoryRevenueRow[];
  topCustomers: CustomerSpendRow[];
  traces: GraftCallTraceEntry[];
  loading: boolean;
  onRefresh: () => void;
  onOpenNewOrder: () => void;
  onNavigateOrders: () => void;
}

export function OverviewView({
  summary,
  categories,
  topCustomers,
  traces,
  loading,
  onRefresh,
  onOpenNewOrder,
  onNavigateOrders,
}: OverviewViewProps) {
  const [traceFilter, setTraceFilter] = useState<'all' | 'FE-BE' | 'BE-BE'>('all');
  const [selectedCallId, setSelectedCallId] = useState<string | null>(null);

  const filteredTraces = traces.filter((entry) =>
    traceFilter === 'all' ? true : entry.direction === traceFilter,
  );
  const selectedTrace =
    filteredTraces.find((t) => t.callId === selectedCallId) ?? filteredTraces[0] ?? null;

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 text-balance">
            Distributed Commerce Overview
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Live metrics aggregated by AnalyticsService via typed BE-BE Graft calls to OrdersService and AuthService.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 self-start sm:self-auto rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          Refresh Metrics
        </button>
      </div>

      {/* 4-column KPI Strip */}
      <section aria-label="Key performance metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {loading && !summary ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="h-4 w-24 rounded bg-slate-100" />
              <div className="mt-3 h-8 w-32 rounded bg-slate-100" />
              <div className="mt-2 h-3.5 w-40 rounded bg-slate-100" />
            </div>
          ))
        ) : (
          <>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-sm font-medium text-slate-500">Gross Revenue</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {formatCurrency(summary?.grossRevenueCents ?? 0)}
              </p>
              <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
                Avg order {formatCurrency(summary?.averageOrderValueCents ?? 0)}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-sm font-medium text-slate-500">Active Orders</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {summary?.activeOrders ?? 0}
              </p>
              <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
                {summary?.totalOrders ?? 0} total · {summary?.deliveredOrders ?? 0} delivered
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-sm font-medium text-slate-500">Fulfillment Rate</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {(summary?.fulfillmentRatePercent ?? 0).toFixed(1)}%
              </p>
              <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
                {summary?.cancelledOrders ?? 0} cancelled orders excluded
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-sm font-medium text-slate-500">Registered Accounts</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {summary?.registeredUsers ?? 0}
              </p>
              <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
                {summary?.totalBeBeCallsRecorded ?? 0} BE-BE Graft calls recorded
              </p>
            </div>
          </>
        )}
      </section>

      {/* Main 2-Column Analytical & Call Lineage Grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        {/* Left 7 Columns: Category Revenue + Top Customers */}
        <div className="min-w-0 space-y-6 xl:col-span-7">
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-slate-900">Revenue by Hardware Category</h2>
                <p className="mt-0.5 text-xs text-slate-500 break-words">
                  Computed via AnalyticsService.getRevenueByCategory()
                </p>
              </div>
              <button
                type="button"
                onClick={onNavigateOrders}
                className="inline-flex items-center gap-1.5 self-start sm:self-auto text-sm font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap shrink-0"
              >
                View Orders
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {categories.length === 0 ? (
              <div className="mt-6 py-8 text-center">
                <p className="text-sm text-slate-500">No non-cancelled orders yet.</p>
                <button
                  type="button"
                  onClick={onOpenNewOrder}
                  className="mt-3 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
                >
                  Create First Order
                </button>
              </div>
            ) : (
              <div className="mt-6 space-y-4">
                {categories.map((row) => (
                  <div key={row.category} className="space-y-1.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
                      <span className="font-medium text-slate-800">{row.category}</span>
                      <span className="font-mono text-slate-700 tabular-nums">
                        {formatCurrency(row.revenueCents)}
                        <span className="ml-2 text-xs text-slate-500">
                          {row.sharePercent.toFixed(1)}% · {row.unitsSold} units
                        </span>
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-blue-600 transition-all duration-300"
                        style={{ width: `${Math.max(4, Math.min(100, row.sharePercent))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-6 py-5 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">Top Accounts by Spend</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Cross-referenced from verified AuthService buyers on OrdersService records
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="px-6 py-3">Account</th>
                    <th className="px-4 py-3 text-right">Orders</th>
                    <th className="px-4 py-3">Last Order</th>
                    <th className="px-6 py-3 text-right">Total Spend</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {topCustomers.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-6 py-8 text-center text-slate-500">
                        No customer spend recorded yet.
                      </td>
                    </tr>
                  ) : (
                    topCustomers.map((customer) => (
                      <tr key={customer.customerId} className="hover:bg-slate-50 transition-colors">
                        <td className="px-6 py-3.5">
                          <p className="font-medium text-slate-900">{customer.customerName}</p>
                          <p className="text-xs text-slate-500">{customer.customerEmail}</p>
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-slate-700 tabular-nums">
                          {customer.orderCount}
                        </td>
                        <td className="px-4 py-3.5 text-slate-600 whitespace-nowrap">
                          {formatShortDate(customer.lastOrderAt)}
                        </td>
                        <td className="px-6 py-3.5 text-right font-mono font-medium text-slate-900 tabular-nums">
                          {formatCurrency(customer.totalSpendCents)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* Right 5 Columns: Live Observed FE-BE & BE-BE Graft Call Trace */}
        <section className="min-w-0 rounded-xl border border-slate-200 bg-white xl:col-span-5 overflow-hidden">
          <div className="px-6 py-5 border-b border-slate-200 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Gateway Call Lineage</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Real WebSocket invocations routed through Graftcode Gateway
                </p>
              </div>
            </div>

            <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1" role="tablist" aria-label="Filter gateway traces by call direction">
              {(['all', 'FE-BE', 'BE-BE'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={traceFilter === tab}
                  onClick={() => setTraceFilter(tab)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    traceFilter === tab
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab === 'all' ? 'All Hops' : tab}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-200 max-h-[380px] overflow-y-auto">
            {filteredTraces.length === 0 ? (
              <p className="px-6 py-8 text-sm text-slate-500 text-center">
                No {traceFilter === 'all' ? '' : `${traceFilter} `}calls observed yet.
              </p>
            ) : (
              filteredTraces.slice(0, 14).map((trace) => {
                const isSelected = selectedTrace?.callId === trace.callId;
                return (
                  <button
                    key={trace.callId}
                    type="button"
                    onClick={() => setSelectedCallId(trace.callId)}
                    className={`w-full px-6 py-3 text-left transition-colors ${
                      isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-medium text-slate-900 truncate">
                        {trace.targetService}.{trace.method}()
                      </span>
                      <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
                        {trace.durationMs.toFixed(1)} ms
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="truncate">
                        <span className={trace.direction === 'BE-BE' ? 'font-medium text-blue-700' : 'font-medium text-slate-700'}>
                          {trace.direction}
                        </span>
                        <span aria-hidden="true"> · </span>
                        {trace.caller}
                      </span>
                      <span className={trace.ok ? 'text-emerald-700' : 'text-red-700'}>
                        {trace.ok ? 'OK' : 'Error'}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {selectedTrace && (
            <div className="border-t border-slate-200 bg-slate-50/80 px-6 py-4 space-y-2 text-xs">
              <div className="flex items-center justify-between text-slate-500">
                <span className="font-medium text-slate-700">Selected Call Details</span>
                <span className="font-mono tabular-nums">{formatTime(selectedTrace.timestamp)}</span>
              </div>
              <p className="font-mono text-slate-800 break-all">
                {selectedTrace.caller} → {selectedTrace.targetService}.{selectedTrace.method}
              </p>
              <p className="text-slate-600 font-mono break-all">
                Args: {selectedTrace.argsSummary}
              </p>
              <p className="text-slate-500 font-mono">
                Call ID: {selectedTrace.callId}
                {selectedTrace.parentCallId ? ` · Parent: ${selectedTrace.parentCallId}` : ' · Root FE-BE call'}
              </p>
              {selectedTrace.errorMessage && (
                <p className="text-red-700 font-medium">{selectedTrace.errorMessage}</p>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
