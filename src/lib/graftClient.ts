import { GraftConfig } from '../../packages/grafts/config';
import { AuthService } from '../../packages/grafts/auth-service';
import { OrdersService } from '../../packages/grafts/orders-service';
import { AnalyticsService } from '../../packages/grafts/analytics-service';

const configuredUrl = import.meta.env.VITE_GRAFT_GATEWAY_URL as string | undefined;

if (configuredUrl && configuredUrl.trim().length > 0) {
  GraftConfig.host = configuredUrl.trim();
} else if (typeof window !== 'undefined') {
  const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
  GraftConfig.host = `${protocol}://${window.location.host}/graft-gateway`;
}

export { GraftConfig, AuthService, OrdersService, AnalyticsService };
