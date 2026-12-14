import type { GraftInvocationHeaders, GraftRpcRequest, GraftRpcResponse } from '../../gateway/protocol';

export interface GraftTransport {
  invoke<T>(
    service: string,
    method: string,
    args: unknown[],
    headers?: GraftInvocationHeaders,
  ): Promise<T>;
  getConnectionStatus(): 'connected' | 'connecting' | 'disconnected';
  subscribeStatus?(listener: (status: 'connected' | 'connecting' | 'disconnected') => void): () => void;
}

class BrowserWebSocketTransport implements GraftTransport {
  private socket: WebSocket | null = null;
  private connectPromise: Promise<WebSocket> | null = null;
  private pending = new Map<
    string,
    { resolve: (value: unknown) => void; reject: (err: Error) => void; timer: ReturnType<typeof setTimeout> }
  >();
  private status: 'connected' | 'connecting' | 'disconnected' = 'disconnected';
  private listeners = new Set<(status: 'connected' | 'connecting' | 'disconnected') => void>();
  private counter = 0;

  private setStatus(next: 'connected' | 'connecting' | 'disconnected') {
    if (this.status !== next) {
      this.status = next;
      for (const listener of this.listeners) {
        listener(next);
      }
    }
  }

  getConnectionStatus(): 'connected' | 'connecting' | 'disconnected' {
    return this.status;
  }

  subscribeStatus(listener: (status: 'connected' | 'connecting' | 'disconnected') => void): () => void {
    this.listeners.add(listener);
    listener(this.status);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private ensureSocket(): Promise<WebSocket> {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      return Promise.resolve(this.socket);
    }
    if (this.connectPromise) {
      return this.connectPromise;
    }

    const endpoint = GraftConfig.host;
    if (!endpoint) {
      return Promise.reject(new Error('GraftConfig.host is not configured.'));
    }

    this.setStatus('connecting');

    this.connectPromise = new Promise<WebSocket>((resolve, reject) => {
      const ws = new WebSocket(endpoint);

      ws.onopen = () => {
        this.socket = ws;
        this.connectPromise = null;
        this.setStatus('connected');
        resolve(ws);
      };

      ws.onmessage = (event) => {
        try {
          const response = JSON.parse(String(event.data)) as GraftRpcResponse;
          const entry = this.pending.get(response.id);
          if (!entry) return;
          clearTimeout(entry.timer);
          this.pending.delete(response.id);
          if (response.ok) {
            entry.resolve(response.result);
          } else {
            entry.reject(new Error(response.error?.message || 'Remote Graft invocation failed.'));
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onerror = () => {
        if (this.connectPromise) {
          this.connectPromise = null;
          this.setStatus('disconnected');
          reject(new Error(`Unable to connect to Graftcode Gateway at ${endpoint}`));
        }
      };

      ws.onclose = () => {
        this.socket = null;
        this.connectPromise = null;
        this.setStatus('disconnected');
        for (const [id, entry] of this.pending.entries()) {
          clearTimeout(entry.timer);
          entry.reject(new Error('Graftcode Gateway connection closed before response arrived.'));
          this.pending.delete(id);
        }
      };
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
    this.counter += 1;
    const id = `fe_${Date.now()}_${this.counter}`;

    const mergedHeaders: GraftInvocationHeaders = {
      ...GraftConfig.getHeaders(),
      'X-Graft-Caller': 'ReactFrontend',
      'X-Graft-Direction': 'FE-BE',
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
        reject(new Error(`Graft call ${service}.${method} timed out after 15s.`));
      }, 15000);

      this.pending.set(id, {
        resolve: resolve as (value: unknown) => void,
        reject,
        timer,
      });

      ws.send(JSON.stringify(payload));
    });
  }
}

export class GraftConfig {
  static host: string =
    typeof window !== 'undefined'
      ? `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/graft-gateway`
      : 'ws://127.0.0.1:3000/graft-gateway';

  private static headers: GraftInvocationHeaders = {};
  private static customTransport: GraftTransport | null = null;
  private static defaultBrowserTransport: BrowserWebSocketTransport | null = null;

  static setHeaders(next: GraftInvocationHeaders): void {
    GraftConfig.headers = { ...next };
  }

  static updateHeaders(partial: GraftInvocationHeaders): void {
    GraftConfig.headers = { ...GraftConfig.headers, ...partial };
  }

  static clearHeader(key: string): void {
    const next = { ...GraftConfig.headers };
    delete next[key];
    GraftConfig.headers = next;
  }

  static getHeaders(): GraftInvocationHeaders {
    return { ...GraftConfig.headers };
  }

  static setTransport(transport: GraftTransport | null): void {
    GraftConfig.customTransport = transport;
  }

  static getTransport(): GraftTransport {
    if (GraftConfig.customTransport) {
      return GraftConfig.customTransport;
    }
    if (typeof window !== 'undefined') {
      if (!GraftConfig.defaultBrowserTransport) {
        GraftConfig.defaultBrowserTransport = new BrowserWebSocketTransport();
      }
      return GraftConfig.defaultBrowserTransport;
    }
    throw new Error('No GraftTransport configured for Node runtime. Call GraftConfig.setTransport(...) on server startup.');
  }
}

export async function invokeGraftMethod<T>(
  service: string,
  method: string,
  args: unknown[],
  headers?: GraftInvocationHeaders,
): Promise<T> {
  return GraftConfig.getTransport().invoke<T>(service, method, args, headers);
}
