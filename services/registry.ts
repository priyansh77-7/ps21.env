import { GraftGateway } from '../gateway/GraftGateway';
import { AuthServiceImpl } from './auth-service/AuthService';
import { OrdersServiceImpl } from './orders-service/OrdersService';
import { AnalyticsServiceImpl } from './analytics-service/AnalyticsService';

export function createConfiguredGateway(): {
  gateway: GraftGateway;
  authService: AuthServiceImpl;
  ordersService: OrdersServiceImpl;
  analyticsService: AnalyticsServiceImpl;
} {
  const gateway = new GraftGateway();
  const authService = new AuthServiceImpl();
  const ordersService = new OrdersServiceImpl();
  const analyticsService = new AnalyticsServiceImpl(gateway);

  gateway.registerService('AuthService', authService, {
    serviceName: 'AuthService',
    packageName: '@graft/auth-service',
    language: 'TypeScript / Node.js',
    description: 'Handles user registration, scrypt credential verification, signed session tokens, and role management.',
    methods: [
      {
        name: 'getWorkspaceSession',
        signature: 'getWorkspaceSession(): Promise<AuthSessionResult>',
        description: 'Issues a signed workspace operator session token for initial interactive exploration.',
      },
      {
        name: 'registerUser',
        signature: 'registerUser(input: RegisterUserInput): Promise<AuthSessionResult>',
        description: 'Creates a new user account with salted scrypt password hashing and returns a signed session.',
      },
      {
        name: 'authenticate',
        signature: 'authenticate(input: AuthenticateInput): Promise<AuthSessionResult>',
        description: 'Verifies email and password credentials and returns a signed Bearer session token.',
      },
      {
        name: 'verifySession',
        signature: 'verifySession(token: string): Promise<SessionVerificationResult>',
        description: 'Validates a Bearer session signature and expiry; called BE-BE by OrdersService.',
      },
      {
        name: 'getUserProfile',
        signature: 'getUserProfile(userId: string): Promise<PublicUser | null>',
        description: 'Returns public profile fields for a user ID without exposing credentials.',
      },
      {
        name: 'listUsers',
        signature: 'listUsers(): Promise<PublicUser[]>',
        description: 'Lists all registered accounts sorted by creation date; called BE-BE by AnalyticsService.',
      },
      {
        name: 'updateUserRole',
        signature: 'updateUserRole(userId: string, role: UserRole): Promise<PublicUser>',
        description: 'Updates a user role (requires authenticated admin Bearer token).',
      },
    ],
  });

  gateway.registerService('OrdersService', ordersService, {
    serviceName: 'OrdersService',
    packageName: '@graft/orders-service',
    language: 'TypeScript / Node.js',
    description: 'Manages hardware catalog pricing, order lifecycle state transitions, and fulfillment workflows.',
    methods: [
      {
        name: 'listCatalog',
        signature: 'listCatalog(): Promise<CatalogItem[]>',
        description: 'Returns available SKUs, categories, pricing, and stock counts.',
      },
      {
        name: 'listOrders',
        signature: 'listOrders(statusFilter?: OrderStatus | "all"): Promise<OrderRecord[]>',
        description: 'Lists customer orders with optional status filtering; also called BE-BE by AnalyticsService.',
      },
      {
        name: 'getOrderById',
        signature: 'getOrderById(orderId: string): Promise<OrderRecord | null>',
        description: 'Fetches a single order record by its identifier.',
      },
      {
        name: 'createOrder',
        signature: 'createOrder(input: CreateOrderInput): Promise<OrderRecord>',
        description: 'Creates a verified order, checking caller session via AuthService and emitting events to AnalyticsService.',
        triggersBeBe: ['AuthService.verifySession', 'AuthService.getUserProfile', 'AnalyticsService.recordOrderEvent'],
      },
      {
        name: 'updateOrderStatus',
        signature: 'updateOrderStatus(orderId: string, nextStatus: OrderStatus): Promise<OrderRecord>',
        description: 'Advances order workflow status after verifying permissions via AuthService and notifying AnalyticsService.',
        triggersBeBe: ['AuthService.verifySession', 'AnalyticsService.recordStatusTransition'],
      },
      {
        name: 'cancelOrder',
        signature: 'cancelOrder(orderId: string): Promise<OrderRecord>',
        description: 'Cancels a pending or processing order and updates analytics.',
        triggersBeBe: ['AuthService.verifySession', 'AnalyticsService.recordStatusTransition'],
      },
    ],
  });

  gateway.registerService('AnalyticsService', analyticsService, {
    serviceName: 'AnalyticsService',
    packageName: '@graft/analytics-service',
    language: 'TypeScript / Node.js',
    description: 'Computes live revenue, category distribution, customer spend, and gateway call lineage across services.',
    methods: [
      {
        name: 'recordOrderEvent',
        signature: 'recordOrderEvent(order: OrderRecord): Promise<{ recorded: boolean; totalEvents: number }>',
        description: 'Ingests newly created order notifications sent BE-BE from OrdersService.',
      },
      {
        name: 'recordStatusTransition',
        signature: 'recordStatusTransition(orderId: string, previousStatus: OrderStatus, nextStatus: OrderStatus): Promise<{ recorded: boolean; totalEvents: number }>',
        description: 'Ingests order lifecycle transition events sent BE-BE from OrdersService.',
      },
      {
        name: 'getExecutiveSummary',
        signature: 'getExecutiveSummary(): Promise<ExecutiveSummaryMetrics>',
        description: 'Aggregates cross-service KPIs via parallel BE-BE calls to OrdersService and AuthService.',
        triggersBeBe: ['OrdersService.listOrders', 'AuthService.listUsers'],
      },
      {
        name: 'getRevenueByCategory',
        signature: 'getRevenueByCategory(): Promise<CategoryRevenueRow[]>',
        description: 'Groups non-cancelled order revenue by product category via BE-BE call to OrdersService.',
        triggersBeBe: ['OrdersService.listOrders'],
      },
      {
        name: 'getTopCustomers',
        signature: 'getTopCustomers(): Promise<CustomerSpendRow[]>',
        description: 'Ranks accounts by cumulative spend via BE-BE call to OrdersService.',
        triggersBeBe: ['OrdersService.listOrders'],
      },
      {
        name: 'getServiceCallTrace',
        signature: 'getServiceCallTrace(limit?: number): Promise<GraftCallTraceEntry[]>',
        description: 'Returns recent FE-BE and BE-BE invocations observed by Graftcode Gateway.',
      },
      {
        name: 'getServiceCatalog',
        signature: 'getServiceCatalog(): Promise<GraftServiceDescriptor[]>',
        description: 'Returns registered services, package names, and exposed public method signatures.',
      },
    ],
  });

  return { gateway, authService, ordersService, analyticsService };
}
