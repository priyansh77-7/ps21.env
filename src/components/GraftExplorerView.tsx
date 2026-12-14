import { useMemo, useState } from 'react';
import { Play } from 'lucide-react';
import type { GraftServiceDescriptor } from '../../gateway/protocol';
import { invokeGraftMethod } from '../../packages/grafts/config';
import { GraftConfig } from '../lib/graftClient';

interface GraftExplorerViewProps {
  descriptors: GraftServiceDescriptor[];
  onInvocationComplete: () => Promise<void> | void;
}

const DEFAULT_ARGS_BY_METHOD: Record<string, string> = {
  'AuthService.listUsers': '[]',
  'AuthService.getUserProfile': '["usr_1001"]',
  'AuthService.getWorkspaceSession': '[]',
  'OrdersService.listCatalog': '[]',
  'OrdersService.listOrders': '["all"]',
  'OrdersService.getOrderById': '["ORD-4001"]',
  'AnalyticsService.getExecutiveSummary': '[]',
  'AnalyticsService.getRevenueByCategory': '[]',
  'AnalyticsService.getTopCustomers': '[]',
  'AnalyticsService.getServiceCatalog': '[]',
};

export function GraftExplorerView({
  descriptors,
  onInvocationComplete,
}: GraftExplorerViewProps) {
  const [selectedService, setSelectedService] = useState<string>('AnalyticsService');
  const [selectedMethod, setSelectedMethod] = useState<string>('getExecutiveSummary');
  const [argsJson, setArgsJson] = useState<string>('[]');
  const [running, setRunning] = useState(false);
  const [outputJson, setOutputJson] = useState<string | null>(null);
  const [lastDurationMs, setLastDurationMs] = useState<number | null>(null);
  const [runError, setRunError] = useState<string | null>(null);

  const activeServiceDescriptor = useMemo(
    () => descriptors.find((d) => d.serviceName === selectedService) ?? descriptors[0],
    [descriptors, selectedService],
  );

  const activeMethodDescriptor = useMemo(
    () =>
      activeServiceDescriptor?.methods.find((m) => m.name === selectedMethod) ??
      activeServiceDescriptor?.methods[0],
    [activeServiceDescriptor, selectedMethod],
  );

  const handleSelectService = (serviceName: string) => {
    setSelectedService(serviceName);
    const svc = descriptors.find((d) => d.serviceName === serviceName);
    const firstMethod = svc?.methods[0]?.name ?? '';
    setSelectedMethod(firstMethod);
    setArgsJson(DEFAULT_ARGS_BY_METHOD[`${serviceName}.${firstMethod}`] ?? '[]');
    setOutputJson(null);
    setRunError(null);
  };

  const handleSelectMethod = (methodName: string) => {
    setSelectedMethod(methodName);
    setArgsJson(DEFAULT_ARGS_BY_METHOD[`${selectedService}.${methodName}`] ?? '[]');
    setOutputJson(null);
    setRunError(null);
  };

  const handleRunMethod = async () => {
    if (!activeServiceDescriptor || !activeMethodDescriptor) return;
    setRunError(null);

    let parsedArgs: unknown[];
    try {
      const parsed = JSON.parse(argsJson);
      if (!Array.isArray(parsed)) {
        setRunError('Arguments must be a valid JSON array (for example, [] or ["ORD-4001"]).');
        return;
      }
      parsedArgs = parsed;
    } catch {
      setRunError('Arguments must be valid JSON syntax.');
      return;
    }

    setRunning(true);
    const t0 = performance.now();
    try {
      const result = await invokeGraftMethod<unknown>(
        activeServiceDescriptor.serviceName,
        activeMethodDescriptor.name,
        parsedArgs,
      );
      setLastDurationMs(Math.round((performance.now() - t0) * 10) / 10);
      setOutputJson(JSON.stringify(result, null, 2));
      await onInvocationComplete();
    } catch (err) {
      setRunError(err instanceof Error ? err.message : 'Method invocation failed.');
    } finally {
      setRunning(false);
    }
  };

  const codeSnippet = activeServiceDescriptor && activeMethodDescriptor
    ? `import {\n  GraftConfig,\n  ${activeServiceDescriptor.serviceName},\n} from '${activeServiceDescriptor.packageName}';\n\nGraftConfig.host = '${GraftConfig.host}';\n\nconst result = await ${activeServiceDescriptor.serviceName}.${activeMethodDescriptor.name}(${
        argsJson === '[]' ? '' : argsJson.slice(1, -1)
      });`
    : '';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Graftcode Topology & Method Explorer
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Inspect how React calls backend services (FE-BE) and how backend classes invoke one another (BE-BE) over Graftcode Gateway with zero REST endpoints.
        </p>
      </div>

      {/* Custom SVG Architecture Topology Diagram */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between mb-5">
          <h2 className="text-base font-semibold text-slate-900">Multi-Service Graftcode Architecture</h2>
          <span className="font-mono text-xs text-slate-500 break-all">{GraftConfig.host}</span>
        </div>

        <div className="overflow-x-auto">
          <svg
            viewBox="0 0 920 270"
            className="w-full min-w-[680px] h-auto"
            role="img"
            aria-label="Diagram showing React Frontend connecting via Graftcode Gateway WebSocket to AuthService, OrdersService, and AnalyticsService with BE-BE calls between backend services"
          >
            <defs>
              <marker id="arrow-blue" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#2563EB" />
              </marker>
              <marker id="arrow-slate" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#475569" />
              </marker>
            </defs>

            {/* React Frontend Node */}
            <rect x="20" y="90" width="190" height="90" rx="10" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.5" />
            <text x="38" y="120" fill="#0F172A" fontSize="14" fontWeight="600" fontFamily="Plus Jakarta Sans, sans-serif">
              React Frontend
            </text>
            <text x="38" y="142" fill="#475569" fontSize="11.5" fontFamily="JetBrains Mono, monospace">
              GraftConfig.host
            </text>
            <text x="38" y="160" fill="#64748B" fontSize="11" fontFamily="Public Sans, sans-serif">
              Zero fetch() / axios
            </text>

            {/* FE-BE Connector */}
            <line x1="210" y1="135" x2="310" y2="135" stroke="#2563EB" strokeWidth="2" markerEnd="url(#arrow-blue)" />
            <text x="260" y="123" textAnchor="middle" fill="#2563EB" fontSize="11" fontWeight="600" fontFamily="JetBrains Mono, monospace">
              FE-BE WS
            </text>

            {/* Graftcode Gateway Node */}
            <rect x="318" y="68" width="210" height="134" rx="10" fill="#EFF6FF" stroke="#93C5FD" strokeWidth="1.5" />
            <text x="338" y="102" fill="#1E3A8A" fontSize="14" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">
              Graftcode Gateway (gg)
            </text>
            <text x="338" y="124" fill="#1D4ED8" fontSize="11.5" fontFamily="JetBrains Mono, monospace">
              /graft-gateway
            </text>
            <text x="338" y="148" fill="#334155" fontSize="11.5" fontFamily="Public Sans, sans-serif">
              Exposes public class methods
            </text>
            <text x="338" y="168" fill="#334155" fontSize="11.5" fontFamily="Public Sans, sans-serif">
              Routes FE-BE &amp; BE-BE hops
            </text>
            <text x="338" y="188" fill="#475569" fontSize="11" fontFamily="JetBrains Mono, monospace">
              Trace &amp; Header Propagation
            </text>

            {/* Gateway -> 3 Microservices */}
            <path d="M 528 100 L 622 50" fill="none" stroke="#475569" strokeWidth="1.5" markerEnd="url(#arrow-slate)" />
            <line x1="528" y1="135" x2="622" y2="135" stroke="#475569" strokeWidth="1.5" markerEnd="url(#arrow-slate)" />
            <path d="M 528 170 L 622 220" fill="none" stroke="#475569" strokeWidth="1.5" markerEnd="url(#arrow-slate)" />

            {/* AuthService */}
            <rect x="630" y="16" width="220" height="66" rx="10" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
            <text x="648" y="42" fill="#0F172A" fontSize="13.5" fontWeight="600" fontFamily="Plus Jakarta Sans, sans-serif">
              AuthService
            </text>
            <text x="648" y="62" fill="#64748B" fontSize="11" fontFamily="JetBrains Mono, monospace">
              @graft/auth-service
            </text>

            {/* OrdersService */}
            <rect x="630" y="102" width="220" height="66" rx="10" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
            <text x="648" y="128" fill="#0F172A" fontSize="13.5" fontWeight="600" fontFamily="Plus Jakarta Sans, sans-serif">
              OrdersService
            </text>
            <text x="648" y="148" fill="#64748B" fontSize="11" fontFamily="JetBrains Mono, monospace">
              @graft/orders-service
            </text>

            {/* AnalyticsService */}
            <rect x="630" y="188" width="220" height="66" rx="10" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
            <text x="648" y="214" fill="#0F172A" fontSize="13.5" fontWeight="600" fontFamily="Plus Jakarta Sans, sans-serif">
              AnalyticsService
            </text>
            <text x="648" y="234" fill="#64748B" fontSize="11" fontFamily="JetBrains Mono, monospace">
              @graft/analytics-service
            </text>

            {/* BE-BE Curved Return Paths */}
            <path
              d="M 850 125 C 892 115, 892 60, 854 50"
              fill="none"
              stroke="#2563EB"
              strokeWidth="1.75"
              strokeDasharray="4 3"
              markerEnd="url(#arrow-blue)"
            />
            <path
              d="M 850 148 C 892 162, 892 212, 854 218"
              fill="none"
              stroke="#2563EB"
              strokeWidth="1.75"
              strokeDasharray="4 3"
              markerEnd="url(#arrow-blue)"
            />
            <text x="896" y="138" textAnchor="middle" fill="#2563EB" fontSize="10.5" fontWeight="600" fontFamily="JetBrains Mono, monospace">
              BE-BE
            </text>
          </svg>
        </div>
      </section>

      {/* Interactive Typed Method Runner */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-6 space-y-5 xl:col-span-7">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Live Typed Graft Method Runner</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Select any public service method exposed on the Gateway and invoke it over WebSocket
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="explorer-service" className="block text-sm font-medium text-slate-800">
                Target Service
              </label>
              <select
                id="explorer-service"
                value={activeServiceDescriptor?.serviceName ?? ''}
                onChange={(e) => handleSelectService(e.target.value)}
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                {descriptors.map((svc) => (
                  <option key={svc.serviceName} value={svc.serviceName}>
                    {svc.serviceName} ({svc.packageName})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="explorer-method" className="block text-sm font-medium text-slate-800">
                Public Method
              </label>
              <select
                id="explorer-method"
                value={activeMethodDescriptor?.name ?? ''}
                onChange={(e) => handleSelectMethod(e.target.value)}
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                {(activeServiceDescriptor?.methods ?? []).map((method) => (
                  <option key={method.name} value={method.name}>
                    {method.name}()
                  </option>
                ))}
              </select>
            </div>
          </div>

          {activeMethodDescriptor && (
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 space-y-2 text-xs">
              <p className="font-mono font-medium text-slate-900">{activeMethodDescriptor.signature}</p>
              <p className="text-slate-600">{activeMethodDescriptor.description}</p>
              {activeMethodDescriptor.triggersBeBe && activeMethodDescriptor.triggersBeBe.length > 0 && (
                <p className="text-blue-700 font-mono">
                  Triggers BE-BE hops: {activeMethodDescriptor.triggersBeBe.join(' · ')}
                </p>
              )}
            </div>
          )}

          <div>
            <label htmlFor="explorer-args" className="block text-sm font-medium text-slate-800">
              Method Arguments (JSON Array)
            </label>
            <textarea
              id="explorer-args"
              rows={2}
              value={argsJson}
              onChange={(e) => setArgsJson(e.target.value)}
              className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <button
              type="button"
              disabled={running}
              onClick={handleRunMethod}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              {running ? 'Invoking...' : 'Invoke Method'}
            </button>
            {lastDurationMs !== null && (
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                Completed in {lastDurationMs.toFixed(1)} ms
              </span>
            )}
          </div>

          {runError && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
              {runError}
            </div>
          )}

          {outputJson && (
            <div>
              <p className="text-xs font-medium text-slate-700 mb-1.5">Typed Return Value</p>
              <pre className="max-h-72 overflow-auto rounded-lg bg-slate-900 p-4 font-mono text-xs text-slate-100 leading-relaxed">
                {outputJson}
              </pre>
            </div>
          )}
        </section>

        {/* Right Column: Generated Graft Usage + PS21 Gateway Setup Steps */}
        <div className="min-w-0 space-y-6 xl:col-span-5">
          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
            <h2 className="text-base font-semibold text-slate-900">Generated Client Usage</h2>
            <p className="text-xs text-slate-500">
              Remote calls read like standard local TypeScript imports with full autocomplete.
            </p>
            <pre className="whitespace-pre-wrap break-words rounded-lg bg-slate-900 p-4 font-mono text-xs text-slate-100 leading-relaxed">
              {codeSnippet}
            </pre>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
            <h2 className="text-base font-semibold text-slate-900">Graftcode Gateway (gg) Deployment</h2>
            <ol className="space-y-2.5 text-sm text-slate-600 list-decimal list-inside">
              <li>
                Generate Project Keys in the Graftcode Portal and save <span className="font-mono text-xs text-slate-800">GRAFT_PROJECT_KEY</span> in <span className="font-mono text-xs text-slate-800">.env</span>.
              </li>
              <li>
                Host <span className="font-mono text-xs text-slate-800">AuthService</span>, <span className="font-mono text-xs text-slate-800">OrdersService</span>, and <span className="font-mono text-xs text-slate-800">AnalyticsService</span> on Graftcode Gateway (<span className="font-mono text-xs text-slate-800">gg</span>).
              </li>
              <li>
                Install auto-generated packages (<span className="font-mono text-xs text-slate-800">@graft/auth-service</span>, <span className="font-mono text-xs text-slate-800">@graft/orders-service</span>, <span className="font-mono text-xs text-slate-800">@graft/analytics-service</span>) into the frontend and calling services.
              </li>
              <li>
                Set <span className="font-mono text-xs text-slate-800">VITE_GRAFT_GATEWAY_URL</span> to point <span className="font-mono text-xs text-slate-800">GraftConfig.host</span> to your remote Gateway WebSocket endpoint.
              </li>
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}
