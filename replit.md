# NOC Monitor

## Overview
The NOC Monitor is a comprehensive website monitoring and incident detection system designed for hosting companies. It provides NOC-grade surveillance, classifying website statuses, detecting incidents, and offering diagnostic tools. The system ensures high availability and performance of monitored websites, providing real-time alerts and detailed insights into site health. Key capabilities include status classification (up, slow, degraded, blocked, not_stable, down, unknown), evidence-based blocked detection, and advanced DNS resolution.

## User Preferences
- Strings shown to the user MUST go through `t("…")`. Tech terms stay English in both locales.
- After modifying `lib/api-spec/openapi.yaml` or any `lib/db/src/schema/*`: run `pnpm --filter @workspace/db run push --force` and `pnpm --filter @workspace/api-spec run codegen`.
- Restart the affected workflow after backend changes.
- Frontend production build requires `BASE_PATH=/ PORT=5000 pnpm --filter @workspace/noc-monitor run build` (the "Start application" workflow sets this).

## System Architecture
The project is structured as a pnpm monorepo.

**Backend:**
- Node.js + Express + TypeScript API server (`artifacts/api-server`) running on port `5000`.
- Monitoring engine with configurable sweep intervals, staggered queue, cancel-flag mechanism, and two-layer queue (current cycle + next cycle).
- Pause/Resume: `pauseMonitoring()` sets a cancel flag that stops in-progress sweeps. Bulk import, single-site add, and run-check-all all respect the paused state.
- Auth system: Bearer token (localStorage `noc_auth_token`) + httpOnly cookie. SHA-256 hash stored in `sessionsTable`. 7-day TTL. `requireAuth` and `requireRole` middleware protect all sensitive routes.
- Diagnostic tools: Curl-style HTTP probe and product/category page checks.
- Evidence-based blocked detection using HTTP-layer evidence.
- Multiple DNS resolvers (Cloudflare, Google, Quad9).
- `app_settings` service for system-wide configurations.
- Incident management with threshold-based opening and auto-resolution.
- Console event emitter for real-time monitoring.
- Nextcloud Talk alert service for critical notifications with deduplication.

**Frontend:**
- React + Vite + TypeScript + Tailwind + shadcn/ui (`artifacts/noc-monitor`).
- Internationalization (i18n) with English and Farsi translations, defaulting to Farsi.
- Auth flow: login page, `AuthProvider` context, `ProtectedRoute` wrapper, user menu in layout with profile and logout.
- Profile page for updating display name and password.
- Users management page (admin-only) for creating, editing, deactivating users.
- Two-layer monitoring queue UI: "Current Cycle" table (active/waiting/completed/failed/cancelled/skipped) + "Next Cycle" chip list with expand/collapse. Paused banner when monitoring is paused.
- Countdown timer showing time until next sweep, shown in both queue header and next-cycle section.
- Bulk site import with `monitoringPaused` warning toast when checks are skipped due to pause.
- Dashboard with bulk operations (run checks, delete sites, multi-select delete).
- ThemeProvider and ThemeBridge for syncing light/dark mode.
- Settings page for monitoring, alerts, and display preferences.
- Live Console page for streaming real-time events with filtering and auto-scroll.
- Charts & Status tab for latency trends, status distribution, and response time buckets.
- Collapsible sidebar, SSL health overview, grid/list view modes.

**Database:**
- PostgreSQL via Drizzle ORM (`lib/db`).
- Stores site data, check results, incident details, alert fingerprints, users, and sessions.
- `users` table: id, firstName, lastName, displayName, email, username, passwordHash, role, status, lastLoginAt, createdAt, updatedAt.
- `sessions` table: id, userId (FK→users), tokenHash (SHA-256), expiresAt, createdAt. Session TTL = 7 days.

**API Contract:**
- OpenAPI 3.1 specification in `lib/api-spec/openapi.yaml`.
- Generates React Query client (`@workspace/api-client-react`) and Zod schemas (`@workspace/api-zod`) via Orval.
- `MonitoringQueueSnapshot` includes: `items`, `totalCount`, `checkingCount`, `waitingCount`, `completedCount`, `failedCount`, `skippedCount`, `cancelledCount`, `isCompleted`, `completedAt`, `nextCycleItems`, `label`.
- `MonitoringNextCycleItem`: `siteId`, `siteName`, `url`.
- `BulkAddSitesResult` includes `monitoringPaused` boolean.

## Key Files
- `artifacts/api-server/src/monitoring/monitor-state.ts` — cancel flag (requestSweepCancel / clearSweepCancel / isSweepCancelRequested / pauseMonitoring)
- `artifacts/api-server/src/monitoring/queue-state.ts` — two-layer queue with nextCycleItems, cancelled/skipped states
- `artifacts/api-server/src/monitoring/engine.ts` — cancel-aware sweep, populates next cycle queue in finally block
- `artifacts/api-server/src/routes/sites.ts` — bulk import + single-site add + run-check-all all respect pause state
- `artifacts/api-server/src/services/auth.ts` — bcrypt password verification, session creation/validation
- `artifacts/api-server/src/middlewares/auth.ts` — requireAuth, requireRole middleware
- `artifacts/api-server/src/routes/auth.ts` — login, logout, profile, setup-status endpoints
- `artifacts/api-server/src/routes/users.ts` — CRUD for users (admin-only)
- `artifacts/noc-monitor/src/components/monitoring-queue.tsx` — two-layer queue UI component
- `artifacts/noc-monitor/src/i18n/translations.ts` — EN + FA translations
- `lib/api-spec/openapi.yaml` — OpenAPI spec (source of truth for API client generation)

## External Dependencies
- **PostgreSQL**: Primary database.
- **Nextcloud Talk**: Company-level alerts via OCS API.
- **Cloudflare / Google / Quad9**: DNS resolvers.
- **Tailwind CSS + shadcn/ui**: Styling and UI components.
- **Orval**: API client codegen from OpenAPI.
- **React Query**: Data fetching/caching.
- **Vite**: Frontend build tool.
- **Express + TypeScript**: Backend framework.
- **Drizzle ORM**: Database ORM.
- **bcrypt**: Password hashing.
- **Zod**: Schema validation.
