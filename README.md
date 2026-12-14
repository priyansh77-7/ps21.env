# GraftMesh Commerce — Multi-Service Graftcode Application (Track 2 · PS21)

**GraftMesh Commerce** is a multi-service distributed operations platform connecting a React + TypeScript frontend to three independent backend microservices (**AuthService**, **OrdersService**, and **AnalyticsService**) through **Graftcode Gateway**—with **zero manual REST routes, GraphQL schemas, DTO mappers, or hand-written `fetch`/`axios` clients**.

---

## Architecture Overview

```text
React Frontend (@graft/* typed imports)
        │
        │  FE-BE WebSocket (GraftConfig.host)
        ▼
┌──────────────────────────────────────────┐
│        Graftcode Gateway (gg)            │
│      ws://<host>/graft-gateway           │
└───┬────────────────┬─────────────────┬───┘
    │                │                 │
    ▼                ▼                 ▼
AuthService    OrdersService    AnalyticsService
(scrypt auth,  (catalog, order  (cross-service KPIs,
 HMAC tokens,   lifecycle)       category revenue,
 RBAC roles)                     call lineage)
```

### How Graftcode Connects Services

1. **FE-BE (Frontend to Backend):**
   - The React app configures `GraftConfig.host` once in `src/lib/graftClient.ts` and sets `GraftConfig.setHeaders({ Authorization: 'Bearer ...' })` in memory on login.
   - Components invoke backend methods directly as typed TypeScript functions:
     ```ts
     import { OrdersService } from '@/packages/grafts/orders-service';
     const order = await OrdersService.createOrder({
       items: [{ sku: 'EDG-GW40', quantity: 2 }],
       shippingDestination: 'Frankfurt Edge Hub',
     });
     ```

2. **BE-BE (Backend to Backend):**
   - **`OrdersService -> AuthService`:** `OrdersService.createOrder()` and `OrdersService.updateOrderStatus()` verify the caller's session token and enrich verified buyer details by calling `AuthService.verifySession()` and `AuthService.getUserProfile()` over the Gateway WebSocket.
   - **`OrdersService -> AnalyticsService`:** After persisting an order or status transition, `OrdersService` notifies `AnalyticsService.recordOrderEvent()` and `AnalyticsService.recordStatusTransition()` via `@graft/analytics-service`.
   - **`AnalyticsService -> OrdersService & AuthService`:** `AnalyticsService.getExecutiveSummary()` fans out in parallel to `OrdersService.listOrders('all')` and `AuthService.listUsers()` with zero shared databases or manual HTTP plumbing.

---

## Project Structure

- `services/auth-service/` — Independent Auth & Identity service class (`AuthServiceImpl`) with salted `scrypt` password hashing, HMAC-SHA256 tokens, and role-based access checks.
- `services/orders-service/` — Independent Orders & Fulfillment service class (`OrdersServiceImpl`) + pure pricing/validation rules (`orderRules.ts`).
- `services/analytics-service/` — Independent Analytics service class (`AnalyticsServiceImpl`) + pure aggregation functions (`analyticsRules.ts`).
- `packages/grafts/` — Strongly-typed Graft client packages (`auth-service`, `orders-service`, `analytics-service`) and universal `GraftConfig` runtime.
- `gateway/` — WebSocket Graftcode Gateway runtime (`GraftGateway.ts`), wire protocol validator (`protocol.ts`), and Node.js BE-BE WebSocket transport (`nodeBeBeTransport.ts`).
- `src/` — React + TypeScript + Tailwind CSS dashboard (`Overview`, `Orders`, `Users & Auth`, and `Graft Explorer`).
- `tests/microservices.test.ts` — Unit and multi-service integration tests using `node:test`.

---

## Step-by-Step Setup

### 1. Local Development (Built-In Graftcode Gateway)

```bash
npm install
cp .env.example .env
npm run dev
```

Open `http://localhost:3000`. The Express + WebSocket server boots all three backend services on `ws://localhost:3000/graft-gateway` and serves the React dashboard.

### 2. Hosting Services on Graftcode Gateway (`gg`) & Portal

1. **Create Project Keys:** Register at the [Graftcode Portal](https://portal.graftcode.com), create a project, and store your key in `.env` (never commit `.env` to git):
   ```env
   GRAFT_PROJECT_KEY=your_project_key_here
   GRAFT_GATEWAY_URL=wss://your-project.graftcode.com
   VITE_GRAFT_GATEWAY_URL=wss://your-project.graftcode.com
   ```
2. **Host Backend Services on `gg`:** Run `AuthService`, `OrdersService`, and `AnalyticsService` on Graftcode Gateway (`gg`) to expose their public class methods automatically.
3. **Install Generated Grafts:** Install the auto-generated typed packages from your Gateway registry into both the React frontend and calling backend services:
   ```bash
   npm install --registry <your-graft-registry-url> \
     @graft/auth-service \
     @graft/orders-service \
     @graft/analytics-service
   ```
4. **Point `GraftConfig.host`:** Update `VITE_GRAFT_GATEWAY_URL` (for FE-BE) and `GRAFT_GATEWAY_URL` (for BE-BE) to your Gateway WebSocket endpoint.

---

## Verification & Tests

Run the unit and multi-service FE-BE / BE-BE test suite:

```bash
npx tsx --test tests/microservices.test.ts
```

Run type-checking and production build:

```bash
npm run lint
npm run build
```
