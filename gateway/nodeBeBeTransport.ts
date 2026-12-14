import WebSocket from 'ws';
import type { GraftTransport } from '../packages/grafts/config';
import { getActiveInvocationContext, type GraftGateway } from './GraftGateway';
import type { GraftInvocationHeaders, GraftRpcRequest, GraftRpcResponse } from './protocol';

/**
 * Node.js WebSocket BE-BE Transport.
 * Routes backend-to-backend Graft calls over the real Graftcode Gateway WebSocket endpoint,
 * automatically propagating caller identity, Authorization headers, and parent call correlation IDs.
 */
export class NodeWebSocketBeBeTransport implements GraftTransport {
  private endpoint: string;
  private socket: WebSocket | null = null;
  private connectPromise: Promise<WebSocket> | null = null;
  private pending = new Map<
    string,
    { resolve: (value: unknown) => void; reject: (err: Error) => void; timer: ReturnType<typeof setTimeout> }
  >();
  private counter = 0;

  constructor(endpoint: string) {
    this.endpoint = endpoint;
  }

  getConnectionStatus(): 'connected' | 'connecting' | 'disconnected' {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) return 'connected';
    if (this.connectPromise) return 'connecting';
    return 'disconnected';
  }

  private ensureSocket(): Promise<WebSocket> {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      return Promise.resolve(this.socket);
    }
    if (this.connectPromise) {
      return this.connectPromise;
    }

    this.connectPromise = new Promise<WebSocket>((resolve, reject) => {
      const ws = new WebSocket(this.endpoint);

      ws.on('open', () => {
        this.socket = ws;
        this.connectPromise = null;
        resolve(ws);
      });

      ws.on('message', (data) => {
        try {
          const response = JSON.parse(data.toString('utf8')) as GraftRpcResponse;
          const entry = this.pending.get(response.id);
          if (!entry) return;
          clearTimeout(entry.timer);
          this.pending.delete(response.id);
          if (response.ok) {
            entry.resolve(response.result);
          } else {
            entry.reject(new Error(response.error?.message || 'BE-BE Graft call failed.'));
          }
        } catch {
          // Ignore malformed frame
        }
      });

      ws.on('error', (err) => {
        if (this.connectPromise) {
          this.connectPromise = null;
          reject(err);
        }
      });

      ws.on('close', () => {
        this.socket = null;
        this.connectPromise = null;
        for (const [id, entry] of this.pending.entries()) {
          clearTimeout(entry.timer);
          entry.reject(new Error('BE-BE Gateway WebSocket closed unexpectedly.'));
          this.pending.delete(id);
        }
      });
    });

    return this.connectPromise;
  }

  async invoke<T>(
    service: string,
    method: string,
    args: unknown[],
    headers?: GraftInvocationHeaders,
  ): Promise<T> {
    const ws = await this.ensureSocket();
    const activeCtx = getActiveInvocationContext();
    this.counter += 1;
    const id = `bebe_${Date.now()}_${this.counter}`;

    const mergedHeaders: GraftInvocationHeaders = {
      ...(activeCtx?.headers?.Authorization ? { Authorization: activeCtx.headers.Authorization } : {}),
      'X-Graft-Caller': activeCtx?.targetService || 'BackendService',
      'X-Graft-Direction': 'BE-BE',
      ...(activeCtx?.callId ? { 'X-Graft-Parent-Call-Id': activeCtx.callId } : {}),
      ...headers,
    };

    const payload: GraftRpcRequest = {
      id,
      service,
      method,
      args,
      headers: mergedHeaders,
    };

    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`BE-BE Graft call ${service}.${method} timed out.`));
      }, 10000);

      this.pending.set(id, {
        resolve: resolve as (value: unknown) => void,
        reject,
        timer,
      });

      ws.send(JSON.stringify(payload));
    });
  }

  close(): void {
    this.socket?.close();
    this.socket = null;
  }
}

/**
 * Direct in-process Gateway transport for deterministic unit testing without opening TCP ports.
 */
export class InProcessGatewayTransport implements GraftTransport {
  private gateway: GraftGateway;
  private defaultHeaders: GraftInvocationHeaders;
  private counter = 0;

  constructor(gateway: GraftGateway, defaultHeaders: GraftInvocationHeaders = {}) {
    this.gateway = gateway;
    this.defaultHeaders = defaultHeaders;
  }

  setDefaultHeaders(headers: GraftInvocationHeaders): void {
    this.defaultHeaders = { ...headers };
  }

  getConnectionStatus(): 'connected' | 'connecting' | 'disconnected' {
    return 'connected';
  }

  async invoke<T>(
    service: string,
    method: string,
    args: unknown[],
    headers?: GraftInvocationHeaders,
  ): Promise<T> {
    const activeCtx = getActiveInvocationContext();
    this.counter += 1;

    const mergedHeaders: GraftInvocationHeaders = activeCtx
      ? {
          ...(activeCtx.headers.Authorization ? { Authorization: activeCtx.headers.Authorization } : {}),
          'X-Graft-Caller': activeCtx.targetService,
          'X-Graft-Direction': 'BE-BE',
          'X-Graft-Parent-Call-Id': activeCtx.callId,
          ...headers,
        }
      : {
          ...this.defaultHeaders,
          'X-Graft-Caller': 'TestClient',
          'X-Graft-Direction': 'FE-BE',
          ...headers,
        };

    const response = await this.gateway.executeRequest({
      id: `local_${this.counter}`,
      service,
      method,
      args,
      headers: mergedHeaders,
    });

    if (!response.ok) {
      throw new Error(response.error?.message || 'Graft call failed.');
    }

    return response.result as T;
  }
}
