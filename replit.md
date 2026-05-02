# NOC Monitor

## Overview
The NOC Monitor is a comprehensive website monitoring and incident detection system designed for hosting companies. It provides NOC-grade surveillance, classifying website statuses, detecting incidents, and offering diagnostic tools. The system aims to ensure high availability and performance of monitored websites, providing real-time alerts and detailed insights into site health. Its key capabilities include status classification (up, slow, degraded, blocked, not_stable, down, unknown), evidence-based blocked detection, and advanced DNS resolution. The project's vision is to deliver a robust, scalable, and user-friendly monitoring solution that minimizes downtime and improves incident response for hosting providers.

## User Preferences
- Strings shown to the user MUST go through `t("…")`. Tech terms stay English in both locales.
- After modifying `lib/api-spec/openapi.yaml` or any `lib/db/src/schema/*`: run `pnpm --filter @workspace/db run push --force` and `pnpm --filter @workspace/api-spec run codegen`.
- Restart the affected workflow after backend changes.

## System Architecture
The project is structured as a pnpm monorepo.

**Backend:**
- Node.js + Express + TypeScript API server (`artifacts/api-server`) running on port `8080`.
- Implements a monitoring engine with configurable sweep intervals and a staggered queue for checks.
- Provides diagnostic tools like Curl-style HTTP probe and product/category page checks.
- Features evidence-based blocked detection using HTTP-layer evidence.
- Utilizes multiple DNS resolvers (Cloudflare, Google, Quad9) for robust DNS resolution.
- Includes an `app_settings` service for system-wide configurations like thresholds, timeouts, and alert settings.
- Manages incidents with threshold-based opening and auto-resolution.
- Emits console events for real-time monitoring of various activities.
- Exposes API endpoints for live monitoring state, console events, and queue status.
- Implements a Nextcloud Talk alert service for critical notifications with deduplication.

**Frontend:**
- React + Vite + TypeScript + Tailwind + shadcn/ui application (`artifacts/noc-monitor`).
- Internationalization (i18n) with English and Farsi translations, defaulting to Farsi.
- Provides a bulk site import feature supporting various input formats and file uploads.
- Dashboard with bulk operations (run checks, delete sites, multi-select delete).
- Features a ThemeProvider and ThemeBridge for syncing server and local theme preferences, supporting light and dark modes.
- Settings page for configuring monitoring, alerts, and display preferences.
- Live Console page for streaming real-time events with filtering and auto-scroll.
- Dashboard enhancements including live target chip, activity feed, and different view modes (list/grid).
- Charts & Status tab for latency trends, status distribution, and response time buckets.
- Collapsible sidebar for navigation, persisting its state.
- SSL health overview card for quick assessment of certificate statuses.
- Monitoring queue component with live countdown and status updates.

**Database:**
- PostgreSQL via Drizzle ORM (`lib/db`).
- Stores site data, check results, incident details, alert fingerprints, users, and sessions.
- `users` table: id, firstName, lastName, displayName, email, username, passwordHash, role, status, lastLoginAt, createdAt, updatedAt.
- `sessions` table: id, userId (FK→users), tokenHash (SHA-256), expiresAt, createdAt. Session TTL = 7 days.

**API Contract:**
- OpenAPI 3.1 specification in `lib/api-spec/openapi.yaml`.
- Generates a React Query client (`@workspace/api-client-react`) and Zod schemas (`@workspace/api-zod`) using Orval.

**UI/UX Design:**
- Default theme set to Light Mode.
- Top bar includes theme quick-toggle and fullscreen toggle.
- Dashboard layout updated to include Recent Activities.
- Grid view for sites with status-colored cards and hover animations.
- Context menus for site actions.
- Collapsible sidebar with tooltips for navigation items.

## External Dependencies
- **PostgreSQL**: Primary database for data persistence.
- **Nextcloud Talk**: Used for sending important company-level alerts via its OCS API.
- **Cloudflare (1.1.1.1)**: DNS resolver.
- **Google (8.8.8.8)**: DNS resolver.
- **Quad9 (9.9.9.9)**: DNS resolver.
- **Tailwind CSS**: Utility-first CSS framework for styling.
- **shadcn/ui**: UI component library.
- **Orval**: API client generator from OpenAPI specifications.
- **React Query**: Data fetching and caching library for React.
- **Vite**: Frontend build tool.
- **Express**: Web framework for Node.js.
- **TypeScript**: Superset of JavaScript for type-safe development.
- **Zod**: TypeScript-first schema declaration and validation library.