import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import type { IncomingMessage, Server as HttpServer } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import {
  parseGraftRequest,
  sanitizeArgsSummary,
  validateMethodInvocation,
  type GraftCallDirection,
  type GraftCallTraceEntry,
  type GraftInvocationHeaders,
  type GraftRpcRequest,
  type GraftRpcResponse,
  type GraftServiceDescriptor,
} from './protocol';

export interface ActiveInvocationContext {
  callId: string;
  parentCallId: string | null;
  caller: string;
  targetService: string;
  headers: GraftInvocationHeaders;
}

export const invocationContextStore = new AsyncLocalStorage<ActiveInvocationContext>();

export function getActiveInvocationContext(): ActiveInvocationContext | undefined {
  return invocationContextStore.getStore();
}

export function extractBearerToken(headers?: GraftInvocationHeaders): string | null {
  const auth = headers?.Authorization ?? headers?.authorization;
  if (!auth || typeof auth !== 'string') return null;
  const match = /^Bearer\s+(.+)$/i.exec(auth.trim());
  return match ? match[1].trim() : null;
}

interface RegisteredService {
  instance: object;
  allowedMethods: Set<string>;
  descriptor: GraftServiceDescriptor;
}

export class GraftGateway {
  private services = new Map<string, RegisteredService>();
  private traceLog: GraftCallTraceEntry[] = [];
  private wss: WebSocketServer | null = null;
  private maxTraceEntries = 200;

  registerService(
    serviceName: string,
    instance: object,
    descriptor: GraftServiceDescriptor,
  ): void {
    const allowedMethods = new Set(descriptor.methods.map((m) => m.name));
    this.services.set(serviceName, {
      instance,
      allowedMethods,
      descriptor,
    });
  }

  getServiceDescriptors(): GraftServiceDescriptor[] {
    return Array.from(this.services.values()).map((entry) => entry.descriptor);
  }

  getCallTrace(limit = 40): GraftCallTraceEntry[] {
    const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
    return this.traceLog.slice(0, safeLimit);
  }

  getBeBeCallCount(): number {
    return this.traceLog.filter((entry) => entry.direction === 'BE-BE').length;
  }

  async executeRequest(request: GraftRpcRequest): Promise<GraftRpcResponse> {
    const startedAt = performance.now();
    const callId = `gc_${randomUUID().slice(0, 8)}`;
    const headers: GraftInvocationHeaders = request.headers ?? {};
    const direction: GraftCallDirection = headers['X-Graft-Direction'] === 'BE-BE' ? 'BE-BE' : 'FE-BE';
    const caller = headers['X-Graft-Caller'] || (direction === 'BE-BE' ? 'BackendService' : 'ReactFrontend');
    const parentCallId = headers['X-Graft-Parent-Call-Id'] || null;

    const recordTrace = (ok: boolean, durationMs: number, errorMessage?: string) => {
      // Avoid noisy trace recursion when reading the trace log itself from the dashboard
      if (request.service === 'AnalyticsService' && request.method === 'getServiceCallTrace') {
        return;
      }
      this.traceLog.unshift({
        callId,
        parentCallId,
        direction,
        caller,
        targetService: request.service,
        method: request.method,
        argsSummary: sanitizeArgsSummary(request.args),
        ok,
        durationMs,
        timestamp: new Date().toISOString(),
        errorMessage,
      });
      if (this.traceLog.length > this.maxTraceEntries) {
        this.traceLog.length = this.maxTraceEntries;
      }
    };

    const registered = this.services.get(request.service);
    if (!registered) {
      const durationMs = Math.max(0.1, Math.round((performance.now() - startedAt) * 10) / 10);
      const message = `Service "${request.service}" is not registered on Graftcode Gateway.`;
      recordTrace(false, durationMs, message);
      return {
        id: request.id,
        ok: false,
        error: { code: 'SERVICE_NOT_FOUND', message },
        durationMs,
        callId,
      };
    }

    const validation = validateMethodInvocation(request.service, request.method, registered.allowedMethods);
    if (!validation.valid) {
      const durationMs = Math.max(0.1, Math.round((performance.now() - startedAt) * 10) / 10);
      recordTrace(false, durationMs, validation.reason);
      return {
        id: request.id,
        ok: false,
        error: { code: 'METHOD_FORBIDDEN', message: validation.reason || 'Method not permitted.' },
        durationMs,
        callId,
      };
    }

    const methodFn = (registered.instance as Record<string, unknown>)[request.method];
    if (typeof methodFn !== 'function') {
      const durationMs = Math.max(0.1, Math.round((performance.now() - startedAt) * 10) / 10);
      const message = `Method "${request.service}.${request.method}" is not callable.`;
      recordTrace(false, durationMs, message);
      return {
        id: request.id,
        ok: false,
        error: { code: 'METHOD_NOT_CALLABLE', message },
        durationMs,
        callId,
      };
    }

    const context: ActiveInvocationContext = {
      callId,
      parentCallId,
      caller,
      targetService: request.service,
      headers,
    };

    try {
      const result = await invocationContextStore.run(context, async () => {
        return await (methodFn as (...args: unknown[]) => unknown).apply(registered.instance, request.args);
      });
      const durationMs = Math.max(0.1, Math.round((performance.now() - startedAt) * 10) / 10);
      recordTrace(true, durationMs);
      return {
        id: request.id,
        ok: true,
        result,
        durationMs,
        callId,
      };
    } catch (err) {
      const durationMs = Math.max(0.1, Math.round((performance.now() - startedAt) * 10) / 10);
      const message = err instanceof Error ? err.message : 'Service method threw an error.';
      recordTrace(false, durationMs, message);
      return {
        id: request.id,
        ok: false,
        error: { code: 'INVOCATION_ERROR', message },
        durationMs,
        callId,
      };
    }
  }

  attachToServer(httpServer: HttpServer, path = '/graft-gateway'): void {
    this.wss = new WebSocketServer({ noServer: true });

    httpServer.on('upgrade', (req: IncomingMessage, socket, head) => {
      const requestUrl = req.url || '';
      const pathname = requestUrl.split('?')[0];
      if (pathname !== path) {
        return;
      }
      this.wss?.handleUpgrade(req, socket, head, (ws) => {
        this.wss?.emit('connection', ws, req);
      });
    });

    this.wss.on('connection', (ws: WebSocket) => {
      ws.on('message', async (rawData) => {
        const parsed = parseGraftRequest(rawData.toString('utf8'));
        if (!parsed.request) {
          const errorResp: GraftRpcResponse = {
            id: 'unknown',
            ok: false,
            error: { code: 'INVALID_REQUEST', message: parsed.error || 'Invalid request' },
            durationMs: 0,
            callId: 'invalid',
          };
          ws.send(JSON.stringify(errorResp));
          return;
        }

        const response = await this.executeRequest(parsed.request);
        if (ws.readyState === ws.OPEN) {
          ws.send(JSON.stringify(response));
        }
      });
    });
  }

  close(): void {
    this.wss?.close();
    this.wss = null;
  }
}
