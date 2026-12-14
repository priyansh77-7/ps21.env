import { useCallback, useEffect, useState } from 'react';
import { Menu, Plus } from 'lucide-react';
import type { GraftCallTraceEntry, GraftServiceDescriptor } from '../gateway/protocol';
import type { AuthSessionResult, PublicUser } from '../services/auth-service/types';
import type { CatalogItem, OrderRecord } from '../services/orders-service/orderRules';
import type {
  CategoryRevenueRow,
  CustomerSpendRow,
  ExecutiveSummaryMetrics,
} from '../services/analytics-service/analyticsRules';
import { AnalyticsService, AuthService, GraftConfig, OrdersService } from './lib/graftClient';
import { SidebarNav, type WorkspaceSection } from './components/SidebarNav';
import { OverviewView } from './components/OverviewView';
import { OrdersView } from './components/OrdersView';
import { UsersAuthView } from './components/UsersAuthView';
import { GraftExplorerView } from './components/GraftExplorerView';
import { NewOrderModal } from './components/NewOrderModal';

const SECTION_BREADCRUMBS: Record<WorkspaceSection, string> = {
  overview: 'Overview & Analytics',
  orders: 'Orders Service',
  users: 'Users & Identity',
  explorer: 'Graft Explorer',
};

export default function App() {
  const [activeSection, setActiveSection] = useState<WorkspaceSection>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [newOrderOpen, setNewOrderOpen] = useState(false);

  // Auth session token stays strictly in React memory & GraftConfig headers (never localStorage)
  const [currentUser, setCurrentUser] = useState<PublicUser | null>(null);
  const [hasActiveToken, setHasActiveToken] = useState(false);

  // Domain state loaded exclusively via strongly-typed Graft method calls
  const [summary, setSummary] = useState<ExecutiveSummaryMetrics | null>(null);
  const [categories, setCategories] = useState<CategoryRevenueRow[]>([]);
  const [topCustomers, setTopCustomers] = useState<CustomerSpendRow[]>([]);
  const [traces, setTraces] = useState<GraftCallTraceEntry[]>([]);
  const [descriptors, setDescriptors] = useState<GraftServiceDescriptor[]>([]);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [users, setUsers] = useState<PublicUser[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const applySession = useCallback((session: AuthSessionResult | null) => {
    if (session) {
      GraftConfig.setHeaders({ Authorization: `Bearer ${session.token}` });
      setCurrentUser(session.user);
      setHasActiveToken(true);
    } else {
      GraftConfig.clearHeader('Authorization');
      setCurrentUser(null);
      setHasActiveToken(false);
    }
  }, []);

  const refreshWorkspaceData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [
        summaryRes,
        categoriesRes,
        customersRes,
        ordersRes,
        catalogRes,
        usersRes,
        catalogDescriptors,
      ] = await Promise.all([
        AnalyticsService.getExecutiveSummary(),
        AnalyticsService.getRevenueByCategory(),
        AnalyticsService.getTopCustomers(),
        OrdersService.listOrders('all'),
        OrdersService.listCatalog(),
        AuthService.listUsers(),
        AnalyticsService.getServiceCatalog(),
      ]);

      const traceRes = await AnalyticsService.getServiceCallTrace(50);

      setSummary(summaryRes);
      setCategories(categoriesRes);
      setTopCustomers(customersRes);
      setOrders(ordersRes);
      setCatalog(catalogRes);
      setUsers(usersRes);
      setDescriptors(catalogDescriptors);
      setTraces(traceRes);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to reach Graftcode Gateway services.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      try {
        const session = await AuthService.getWorkspaceSession();
        if (!active) return;
        applySession(session);
        await refreshWorkspaceData();
      } catch (err) {
        if (!active) return;
        setLoadError(
          err instanceof Error ? err.message : 'Failed to connect to Graftcode Gateway.',
        );
        setLoading(false);
      }
    }
    bootstrap();
    return () => {
      active = false;
    };
  }, [applySession, refreshWorkspaceData]);

  const handleSessionChanged = async (session: AuthSessionResult | null) => {
    applySession(session);
    const traceRes = await AnalyticsService.getServiceCallTrace(50).catch(() => null);
    if (traceRes) setTraces(traceRes);
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <SidebarNav
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        currentUser={currentUser}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* SaaS Top Bar Contract: Contextual Breadcrumb Left — Single Primary CTA Right */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 sm:gap-8 border-b border-slate-200 bg-white/95 backdrop-blur px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline font-medium text-slate-500 whitespace-nowrap shrink-0">
                GraftMesh
              </span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 truncate">
                {SECTION_BREADCRUMBS[activeSection]}
              </span>
            </nav>
          </div>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setNewOrderOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              New Order
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 max-w-[1400px] w-full mx-auto">
          {loadError && (
            <div
              role="alert"
              className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-800"
            >
              <span>{loadError}</span>
              <button
                type="button"
                onClick={refreshWorkspaceData}
                className="self-start sm:self-auto rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap shrink-0"
              >
                Retry Connection
              </button>
            </div>
          )}

          {activeSection === 'overview' && (
            <OverviewView
              summary={summary}
              categories={categories}
              topCustomers={topCustomers}
              traces={traces}
              loading={loading}
              onRefresh={refreshWorkspaceData}
              onOpenNewOrder={() => setNewOrderOpen(true)}
              onNavigateOrders={() => setActiveSection('orders')}
            />
          )}

          {activeSection === 'orders' && (
            <OrdersView
              orders={orders}
              loading={loading}
              onOpenNewOrder={() => setNewOrderOpen(true)}
              onOrdersMutated={refreshWorkspaceData}
            />
          )}

          {activeSection === 'users' && (
            <UsersAuthView
              currentUser={currentUser}
              hasActiveToken={hasActiveToken}
              users={users}
              onSessionChanged={handleSessionChanged}
              onUsersMutated={refreshWorkspaceData}
            />
          )}

          {activeSection === 'explorer' && (
            <GraftExplorerView
              descriptors={descriptors}
              onInvocationComplete={refreshWorkspaceData}
            />
          )}
        </main>
      </div>

      <NewOrderModal
        open={newOrderOpen}
        catalog={catalog}
        onClose={() => setNewOrderOpen(false)}
        onOrderCreated={async () => {
          await refreshWorkspaceData();
        }}
      />
    </div>
  );
}
