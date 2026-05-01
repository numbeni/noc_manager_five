# NOC Monitor

NOC-grade website monitoring & incident detection for a hosting company.

## Stack

- **Monorepo**: pnpm workspaces (`artifacts/*`, `lib/*`)
- **Backend** (`artifacts/api-server`): Node.js + Express + TypeScript, port `8080`
- **Frontend** (`artifacts/noc-monitor`): React + Vite + TypeScript + Tailwind + shadcn/ui
- **DB**: PostgreSQL via Drizzle ORM (`lib/db`)
- **API contract**: OpenAPI 3.1 in `lib/api-spec/openapi.yaml` → orval-generated React Query client (`@workspace/api-client-react`) + Zod schemas (`@workspace/api-zod`)

## Key behaviours

### Status classification

`overallStatus` returned by the API for a site is one of:
`up | slow | degraded | blocked | not_stable | down | unknown`.

**Important**: `degraded` is NOT a failure. Only `down` increments `consecutiveFailures` and counts as an incident-trigger.
- `artifacts/api-server/src/monitoring/incidents.ts → isFailure` returns `true` only for `down`.
- `artifacts/api-server/src/routes/sites.ts → deriveDisplayStatus` only converts a raw `down` outcome into a display state. `degraded`, `slow`, `blocked`, `up` pass through unchanged.

The "Down vs Not Stable" decision (only when raw status is `down`):

- A site that has **never** been successfully reached (`sites.hasEverBeenUp = false`) → `down` on failure.
- A site that **was** reachable but is failing intermittently:
  - 1–2 consecutive failures → `not_stable`
  - 3+ consecutive failures → `down`

`hasEverBeenUp` and `lastSuccessAt` are persisted by the monitoring engine on every successful check.

### Monitoring engine pacing

`artifacts/api-server/src/monitoring/engine.ts`:

- Sweep concurrency: 4 sites in parallel.
- Sweep interval: configurable via env. `MONITOR_INTERVAL_MS` (preferred, default `60000`) or legacy `MONITOR_INTERVAL_SECONDS`. Minimum enforced 15s. Resolved value is logged at startup (`Monitor interval resolved`).

### Staggered queue helper

`artifacts/api-server/src/monitoring/check-queue.ts → runStaggered(items, fn, opts)` — generic worker pool with random inter-task delay. Used by:

- Bulk import initial checks (`concurrency: 1`, 2-5s delay) — avoids thundering-herd against newly-imported domains.
- `POST /api/sites/run-check-all` (`concurrency: 2`, 1.5-4s delay) — manual sweep button.

### Curl-style HTTP probe (diagnostic only)

`artifacts/api-server/src/monitoring/curl-check.ts → runCurlCheck(url)` returns `CurlCheckResult` (status code, redirect count, content-type, server, response time). Triggered by `POST /api/sites/:id/run-curl-check`. Result is persisted on `sites.latestCurlDiagnostic` (jsonb-shaped text) + `sites.latestCurlDiagnosticAt`. Surfaced in the diagnostics endpoint and the site-detail Diagnostics tab. **Never** affects `overallStatus`.

### Product/category page check (diagnostic only)

`artifacts/api-server/src/monitoring/product-check.ts → runProductCheck(url)` (rewritten):

1. Fetches the homepage and extracts links matching `/product`, `/category`, `/shop`, `/store`, etc.
2. If no links found, falls back to `sitemap.xml` discovery.
3. Samples 3-5 candidate URLs and considers the check successful if any returned `200/301/302`.

Returns `ProductCheckResult { enabled, status (ok|warning|failed|unknown|error|skipped), productPagesFound, source (homepage|sitemap|none), checkedUrls, workingUrls, message, responseTimeMs, errorMessage, generatedAt }`. **Never** affects `overallStatus`.

### Evidence-based blocked detection

`artifacts/api-server/src/monitoring/blocked.ts → detectBlockedStatus`.

Only HTTP-layer evidence qualifies a check as `blocked`:
- HTTP `403` or `451`
- Block-related headers (`cf-mitigated`, `x-sucuri-block`, `x-firewall-block`)
- Block phrases in body sample (Cloudflare challenge, Sucuri firewall, "access denied", "your IP has been blocked", etc.)

DNS failures, timeouts, network errors, SSL errors and 5xx responses are **never** classified as blocked. Region/geo metadata is never used.

### DNS resolution

Every regular check resolves DNS via `quickDnsCheck`. Resolver order: Cloudflare (`1.1.1.1`) → Google (`8.8.8.8`) → Quad9 (`9.9.9.9`) → custom resolvers. The first successful resolver wins; the resolved IP(s) and resolver name are stored on the check row and surfaced in the dashboard table, the per-site DNS tab, and the recent-checks table.

## Frontend i18n

- `artifacts/noc-monitor/src/i18n/translations.ts` — flat key/value dicts for `en` and `fa`. Tech terms (DNS, HTTP, SSL, IP, TCP, WAF, NOC, Resolver) are intentionally kept in English in both locales because that's how engineers actually write them.
- `artifacts/noc-monitor/src/i18n/LanguageProvider.tsx` — React context with `lang`, `setLang`, `t`, `dir`. Persists to `localStorage["noc-monitor:lang"]`. Defaults to `fa`. Effect sets `document.documentElement.lang` and `dir`.
- `artifacts/noc-monitor/src/components/language-toggle.tsx` — sidebar toggle.
- `artifacts/noc-monitor/src/components/status-badge.tsx` — shared, locale-aware status badge.
- Numeric and ISO-formatted values inside Persian pages use `dir="ltr"` to render correctly RTL-context.

## Bulk site import

`POST /api/sites/bulk` accepts `{ text: string }`. Each non-empty, non-`#` line is parsed as one entry. Supported per-line formats:

- `domain.com`
- `https://example.com`
- `Friendly Name | url`
- `Friendly Name, url`

Returns `{ totalProcessed, addedCount, duplicateCount, invalidCount, added, duplicates, invalid }`. Each accepted site is enqueued via `runStaggered` (concurrency 1, 2-5s random delay) so the initial checks don't all fire at once.

UI: `artifacts/noc-monitor/src/pages/add-site.tsx` exposes a Tabs component with **Single** and **Bulk** modes. Bulk supports textarea entry plus `.txt` file upload, and renders a structured summary report with collapsible duplicate/invalid sections.

## Dashboard bulk operations

`artifacts/noc-monitor/src/pages/dashboard.tsx`:

- **Run Check on All Sites** button (top-right) → `POST /api/sites/run-check-all`. Fire-and-forget; results appear in the dashboard as the staggered queue completes.
- **Open-incidents badge** (top-right + makes the Open Incidents stat card red+clickable) → links to `/incidents?status=open`. The Incidents page reads `?status=` from the URL on first render.
- **Per-row actions menu** (`MoreHorizontal` dropdown) → "Delete site" with confirmation dialog → `DELETE /api/sites/:id`.
- **Multi-select checkboxes** (header + per row) → `POST /api/sites/bulk-delete` with `{ ids: number[] }`.

## Nextcloud Talk alert service

`artifacts/api-server/src/services/important-alerts.ts` — sends important company-level alerts to Nextcloud Talk using the OCS API.

### API call

```
POST {NEXTCLOUD_TALK_URL}/ocs/v2.php/apps/spreed/api/v1/chat/{room}
Authorization: Basic base64(user:password)
OCS-APIRequest: true
Content-Type: application/json
Body: { "message": "..." }
```

### Environment variables

| Variable | Notes |
|---|---|
| `NEXTCLOUD_TALK_URL` | Base URL, e.g. `https://next.vibrence.shop` |
| `NEXTCLOUD_TALK_USER` | Bot username |
| `NEXTCLOUD_TALK_PASSWORD` | Bot password |
| `NEXTCLOUD_TALK_ROOMS` | Comma-separated room tokens (preferred) |
| `NEXTCLOUD_TALK_ROOM` | Single room token (fallback) |

### What gets sent

Only serious state transitions:

- Site goes `down` (transition only)
- Site recovers (`down`/`degraded` → `up`)
- SSL expires within 14 days (critical if ≤3 days)
- HTTP 5xx on transition into error
- Both TCP/80 + TCP/443 closed
- Critical incident opened / resolved

### Deduplication

Fingerprint: `siteId:alertType:rootCause:severity`. Default cooldown: **30 minutes**. Stored in `important_alerts` DB table.

### API endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/admin/nextcloud-talk-status` | Safe config status (no secrets) |
| `POST` | `/api/admin/test-nextcloud-talk` | Send test bilingual message |

## Workflows

| Name                                              | Command                                            |
| ------------------------------------------------- | -------------------------------------------------- |
| `artifacts/api-server: API Server`                | `pnpm --filter @workspace/api-server run dev`      |
| `artifacts/noc-monitor: web`                      | `pnpm --filter @workspace/noc-monitor run dev`     |
| `artifacts/mockup-sandbox: Component Preview …`   | `pnpm --filter @workspace/mockup-sandbox run dev`  |

## May 2026 — UI/UX Improvements

### Environment setup
- Database provisioned with Replit PostgreSQL; schema pushed via `pnpm --filter @workspace/db run push --force`.
- API Server workflow configured with `PORT=8080 pnpm --filter @workspace/api-server run dev`.

### Changes implemented
1. **Default theme changed to Light Mode** — `ThemeProvider.readInitialTheme()` now defaults to `"light"`. API settings service `defaultsFromEnv()` also defaults `themeMode` to `"light"`. The `ThemeBridge` syncs these on load.
2. **Theme quick-toggle in top bar** — `layout.tsx` now renders a slim `h-10` top bar above page content with Sun/Moon icon button that calls `toggleTheme()`. Synced with the Settings page theme selector (both use `useTheme()`).
3. **Fullscreen toggle in top bar** — Maximize/Minimize icon button calls `document.documentElement.requestFullscreen()` / `exitFullscreen()`. State tracked via `fullscreenchange` event. Works cleanly in all browsers.
4. **Recent Activities on Dashboard** — Added `useGetRecentActivity` hook to Dashboard. The "Monitoring Queue" section now uses a `lg:grid-cols-5` layout: Queue (3 cols) + Recent Activities (2 cols). Both are scrollable cards aligned at equal height.
5. **Delete in Grid view right-click** — Grid view `ContextMenuContent` now includes a separator + "Delete site" destructive `ContextMenuItem` that opens the same `pendingSingleDelete` confirmation dialog already used in List view.
6. **Footer credit updated** — `footer.poweredBy` translation key changed to `"Powered by Unixee • Developed by Behnia Masoumi"` in both EN and FA.
7. **Default Dashboard View — functional with description** — Settings page now shows a `text-xs text-muted-foreground` description below the label. On change it also immediately writes `noc.sites.viewMode` to localStorage so the dashboard reflects the preference on next render without requiring a reload.
8. **New translation keys** — `layout.switchDark`, `layout.switchLight`, `layout.enterFullscreen`, `layout.exitFullscreen` added to both EN and FA dictionaries.

## April 2026 — Operator-experience overhaul

Significant Persian-NOC improvements:

### Backend
- `app_settings` extended with: `failureThreshold`, `recoveryThreshold`,
  `requestTimeoutMs`, `slowResponseMs`, `alertCooldownSec`, `alertSeverities`
  (json), `themeMode`, `autoRefreshSec`, `dateFormat`, `defaultDashboardView`.
- `monitoring/incidents.ts`: threshold-based opening/auto-resolution with
  per-site consecutive fail/success counters.
- `monitoring/console-events.ts`: in-memory ring buffer (500 entries) with
  emitters for cycle / site / dns / http / ssl / tcp / incident / alert /
  system events.
- `monitoring/monitor-state.ts`: live engine state — `currentSiteName`,
  `currentStep`, `lastSweepStartedAt`, `lastSweepCompletedAt`,
  `lastSweepDurationMs`, `lastSweepSiteCount`.
- `monitoring/important-alerts.ts`: cooldown + severity gating with console
  emission for both sent and suppressed alerts.

### API
- `GET /api/monitor/live-state` — current target + last sweep timing.
- `GET /api/monitor/console-events?since&limit&types` — polling stream.
- `GET /api/monitoring/queue` — live snapshot of the in-progress sweep
  (per-site state: `waiting | checking | completed | failed`, `position`,
  `enqueuedAt`, `startedAt`, `finishedAt`). Backed by
  `monitoring/queue-state.ts` and updated from the engine + the
  `run-check-all` route.
- `POST /api/sites/run-check-all` returns **HTTP 409** with body
  `{ error: "monitoring_stopped", message }` when the engine is paused.
  The frontend disables the button and surfaces a translated toast.
- `PUT /api/settings` accepts every new field with clamp validation.

### Frontend
- `ThemeProvider` + `ThemeBridge` sync server `themeMode` ↔ local theme;
  light theme CSS variables added under `:root.light`.
- Settings page rebuilt with Theme / Monitoring / Alerts / Display sections,
  per-row save, numeric clamp helpers.
- Live Console page (`/console`) rebuilt as terminal-style stream with type
  filters, pause/resume, clear, auto-scroll toggle.
- Dashboard: live target chip ("checking: X · step") next to monitoring badge,
  section headings (Overview / Status & Trends / Sites), `staleTime` on every
  query for snappier remounts, skeleton loaders throughout.
- `i18n/translations.ts`: comprehensive EN+FA keys for every new surface;
  `LanguageProvider.t()` falls back to English then humanised key suffix
  (no more raw `dash.*` ever shown). EN+FA dictionaries kept in lock-step
  for every key used in the UI (`queue.*`, `charts.*`, `dash.runCheckAllPaused*`,
  `nav.chartsStatus`).
- **Charts & Status tab** (`/charts-status`, `pages/charts-status.tsx`,
  nav icon `BarChart3`): hosts the latency-trend area chart, recent-activity
  feed, status-distribution donut, and response-time buckets that used to
  live on the dashboard. Dashboard now stays focused on operational state
  (overview cards → monitoring queue → sites table).
- **Monitoring Queue** (`components/monitoring-queue.tsx`): polls
  `/api/monitoring/queue` every 1.5s, sorts checking → waiting → failed →
  completed, shows live position / host / state / start-time / running
  duration. Surfaced on the dashboard under the "Monitoring Queue / صف بررسی
  مانیتورینگ" heading.
- **Run Check All paused guard**: button is disabled when
  `monitorStatus.paused`, `title` shows the localized "resume monitoring
  first" hint, and the click handler short-circuits with a translated
  destructive toast. Any 409 `monitoring_stopped` response from the API is
  also caught and surfaces the same toast (defence in depth).
- **Collapsible sidebar** (`components/layout.tsx`): toggle button in the
  header switches between `w-64` (full nav with labels) and `w-16`
  (icon-only). Collapsed state is persisted under
  `localStorage["noc.sidebar.collapsed"]`. In collapsed mode every nav
  item, the language toggle and the add-site button are wrapped in
  Radix tooltips that open on the side opposite the sidebar (taking RTL
  into account), so the user always knows what an icon does. The main
  content area expands automatically.
- **Charts & Status redesign**: top row pairs the Latency Trend chart with
  the Recent Activity card at equal `h-[420px]`, with activity scrolling
  internally (`overflow-y-auto` on `min-h-0` flex content). Empty state
  shows the localized "No recent activity / فعالیت اخیری وجود ندارد".
  Second row is a 2-column grid for Status Distribution + Response Time
  Buckets at equal `h-[360px]`. All cards collapse to a single column on
  small screens.
- **Latency Trend range selector**: shadcn `Select` above the chart with
  options `30m | 1h | 12h | 24h | 7d` (Persian: ۳۰ دقیقه / ۱ ساعت /
  ۱۲ ساعت / ۲۴ ساعت / ۷ روز). Selection persists in
  `localStorage["noc.charts.latencyRange"]` and feeds
  `useGetLatencyTrend({ range })`. X-axis tick formatter switches to
  `MMM d` for the 7-day view.
- **Grid view for monitored sites** (`pages/dashboard.tsx`): List/Grid
  toggle buttons in the "Monitored Sites" card header. Choice persists in
  `localStorage["noc.sites.viewMode"]`. Grid renders each site as a rounded
  card colored by status (green=up, red=down, yellow=slow, orange=degraded,
  purple=not_stable, slate=blocked, gray=unknown) using the same color
  palette as `StatusBadge`. Hover animates `scale(1.03)`. Shows: status
  badge, site name, host, and response time.
- **SSL health overview always visible** (`pages/dashboard.tsx`): An SSL
  health card appears whenever at least one site is configured. It reads
  `sslStatus` from the `useListSites` response (persisted DB data) so SSL
  stats are visible even when monitoring is paused. Card border: green for
  all-healthy, yellow for expiring, red for expired/invalid. Counts shown
  in colored dots. Expiring-soon detail list appears beneath.
- **Monitoring queue countdown** (`components/monitoring-queue.tsx`): The
  queue component now fetches `useGetMonitorLiveState` and `useGetAppSettings`
  internally. A `setInterval(tick, 1000)` countdown computes
  `lastSweepCompletedAt + monitorIntervalMs − now`. The countdown is shown
  in the card header at all times:
  - Active sweep: "Actively checking sites"
  - Paused: "Monitoring is paused"
  - Idle with countdown: "Next cycle in Xm XXs"
  - Imminent: "Starting soon…"
  The empty-state also shows the live countdown below the icon. The table
  is capped at `max-h-[340px] overflow-y-auto` so layout never jumps.
  The currently-checking row gets a left-border highlight `border-l-primary`.
- **Live Console light mode** (`pages/console.tsx`): Terminal area changed
  from hardcoded `bg-black` to `bg-zinc-50 dark:bg-zinc-950`. All text
  colors now use `text-{color}-600|700 dark:text-{color}-300|400` pairs.
  Type badge classes use `bg-{color}-100 text-{color}-700 border-{color}-300
  dark:bg-{color}-500/15 dark:text-{color}-300 dark:border-{color}-500/30`.
  Status badge in card header also adapted for light mode.

## Conventions

- After modifying `lib/api-spec/openapi.yaml` or any `lib/db/src/schema/*`: run
  ```
  pnpm --filter @workspace/db run push --force
  pnpm --filter @workspace/api-spec run codegen
  ```
- Restart the affected workflow after backend changes.
- Strings shown to the user MUST go through `t("…")`. Tech terms stay English in both locales.
