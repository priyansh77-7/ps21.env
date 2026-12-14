import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { GraftConfig } from './packages/grafts/config';
import { NodeWebSocketBeBeTransport } from './gateway/nodeBeBeTransport';
import { createConfiguredGateway } from './services/registry';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const port = Number(process.env.PORT || 3000);
  const app = express();
  const httpServer = http.createServer(app);

  // Boot the three independent microservices on the Graftcode Gateway WebSocket endpoint
  const { gateway } = createConfiguredGateway();
  gateway.attachToServer(httpServer, '/graft-gateway');

  // Configure backend-to-backend (BE-BE) Graft transport to route over the Gateway WebSocket
  const localGatewayUrl = `ws://127.0.0.1:${port}/graft-gateway`;
  GraftConfig.host = process.env.GRAFT_GATEWAY_URL || localGatewayUrl;
  const bebeTransport = new NodeWebSocketBeBeTransport(localGatewayUrl);
  GraftConfig.setTransport(bebeTransport);

  // Health probe only — zero manual REST API routes for business logic (all FE-BE and BE-BE calls use Graftcode)
  app.get('/healthz', (_req, res) => {
    res.json({ ok: true, services: gateway.getServiceDescriptors().map((s) => s.serviceName) });
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (isProd) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`GraftMesh server running on http://0.0.0.0:${port}`);
    console.log(`Graftcode Gateway WebSocket listening on ws://0.0.0.0:${port}/graft-gateway`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start GraftMesh server:', err);
  process.exit(1);
});
