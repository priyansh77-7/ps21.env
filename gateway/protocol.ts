export type GraftCallDirection = 'FE-BE' | 'BE-BE';

export interface GraftInvocationHeaders {
  Authorization?: string;
  'X-Graft-Caller'?: string;
  'X-Graft-Parent-Call-Id'?: string;
  'X-Graft-Direction'?: GraftCallDirection;
  [key: string]: string | undefined;
}

export interface GraftRpcRequest {
  id: string;
  service: string;
  method: string;
  args: unknown[];
  headers?: GraftInvocationHeaders;
}

export interface GraftRpcError {
  code: string;
  message: string;
}

export interface GraftRpcResponse {
  id: string;
  ok: boolean;
  result?: unknown;
  error?: GraftRpcError;
  durationMs: number;
  callId: string;
}

export interface GraftCallTraceEntry {
  callId: string;
  parentCallId: string | null;
  direction: GraftCallDirection;
  caller: string;
  targetService: string;
  method: string;
  argsSummary: string;
  ok: boolean;
  durationMs: number;
  timestamp: string;
  errorMessage?: string;
}

export interface GraftMethodDescriptor {
  name: string;
  signature: string;
  description: string;
  triggersBeBe?: string[];
}

export interface GraftServiceDescriptor {
  serviceName: string;
  packageName: string;
  language: string;
  description: string;
  methods: GraftMethodDescriptor[];
}

const FORBIDDEN_METHODS = new Set([
  'constructor',
  '__proto__',
  'prototype',
  '__defineGetter__',
  '__defineSetter__',
  '__lookupGetter__',
  '__lookupSetter__',
  'toString',
  'valueOf',
  'hasOwnProperty',
]);

export function validateMethodInvocation(
  serviceName: string,
  methodName: string,
  allowedMethods: ReadonlySet<string>,
): { valid: boolean; reason?: string } {
  if (!serviceName || typeof serviceName !== 'string') {
    return { valid: false, reason: 'Service name must be a non-empty string.' };
  }
  if (!methodName || typeof methodName !== 'string') {
    return { valid: false, reason: 'Method name must be a non-empty string.' };
  }
  if (methodName.startsWith('_') || FORBIDDEN_METHODS.has(methodName)) {
    return { valid: false, reason: `Invocation of restricted method "${methodName}" is not permitted.` };
  }
  if (!allowedMethods.has(methodName)) {
    return { valid: false, reason: `Public method "${serviceName}.${methodName}" is not exposed on Graftcode Gateway.` };
  }
  return { valid: true };
}

export function sanitizeArgsSummary(args: unknown[]): string {
  if (!Array.isArray(args) || args.length === 0) {
    return '()';
  }
  const redact = (value: unknown, depth = 0): unknown => {
    if (depth > 2) return '[…]';
    if (value === null || value === undefined) return value;
    if (typeof value === 'string') {
      return value.length > 48 ? `${value.slice(0, 45)}...` : value;
    }
    if (Array.isArray(value)) {
      return value.slice(0, 4).map((item) => redact(item, depth + 1));
    }
    if (typeof value === 'object') {
      const out: Record<string, unknown> = {};
      for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
        if (/password|secret|token|key/i.test(key)) {
          out[key] = '[redacted]';
        } else {
          out[key] = redact(val, depth + 1);
        }
      }
      return out;
    }
    return value;
  };

  try {
    const serialized = JSON.stringify(args.map((arg) => redact(arg)));
    return serialized.length > 140 ? `${serialized.slice(0, 137)}...` : serialized;
  } catch {
    return '[unserializable args]';
  }
}

export function parseGraftRequest(raw: string): { request?: GraftRpcRequest; error?: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { error: 'Malformed JSON payload.' };
  }
  if (!parsed || typeof parsed !== 'object') {
    return { error: 'Request payload must be a JSON object.' };
  }
  const candidate = parsed as Record<string, unknown>;
  if (
    typeof candidate.id !== 'string' ||
    typeof candidate.service !== 'string' ||
    typeof candidate.method !== 'string' ||
    !Array.isArray(candidate.args)
  ) {
    return { error: 'Request must include string id, service, method, and array args.' };
  }
  return {
    request: {
      id: candidate.id,
      service: candidate.service,
      method: candidate.method,
      args: candidate.args,
      headers:
        candidate.headers && typeof candidate.headers === 'object'
          ? (candidate.headers as GraftInvocationHeaders)
          : undefined,
    },
  };
}
