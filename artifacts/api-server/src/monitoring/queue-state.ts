/**
 * In-memory monitoring queue tracker.
 *
 * Both the periodic sweep and the on-demand "Run Check on All Sites" route
 * push their pending sites into this queue so the operator UI can render a
 * "Monitoring Queue / صف بررسی مانیتورینگ" panel showing exactly what's
 * waiting, what's being checked right now, and what just finished.
 *
 * After a sweep completes the queue stays visible (all items completed/failed)
 * until the next sweep begins — so operators can always see what happened
 * in the last cycle. Resets on server restart (intentional — live operational state).
 */

export type QueueItemState = "waiting" | "checking" | "completed" | "failed" | "skipped";
export type QueueItemSource = "auto" | "manual";

export interface QueueItem {
  siteId: number;
  siteName: string;
  host: string;
  url: string;
  position: number;
  state: QueueItemState;
  source: QueueItemSource;
  enqueuedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  errorMessage: string | null;
}

export interface QueueSnapshot {
  label: string | null;
  startedAt: string | null;
  completedAt: string | null;
  isCompleted: boolean;
  totalCount: number;
  waitingCount: number;
  checkingCount: number;
  completedCount: number;
  failedCount: number;
  items: QueueItem[];
}

interface QueueSite {
  id: number;
  name: string;
  host: string;
  url: string;
}

let _label: string | null = null;
let _startedAt: Date | null = null;
let _completedAt: Date | null = null;
let _isCompleted = false;
let _items: QueueItem[] = [];

function nowIso(): string {
  return new Date().toISOString();
}

export function setQueue(label: string, sites: QueueSite[]): void {
  _label = label;
  _startedAt = new Date();
  _completedAt = null;
  _isCompleted = false;
  const ts = _startedAt.toISOString();
  _items = sites.map((site, idx) => ({
    siteId: site.id,
    siteName: site.name,
    host: site.host,
    url: site.url,
    position: idx + 1,
    state: "waiting",
    source: "auto",
    enqueuedAt: ts,
    startedAt: null,
    finishedAt: null,
    errorMessage: null,
  }));
}

/**
 * Manually enqueue a single site. Returns true if added, false if already present.
 * If no active queue exists, creates one labelled "manual".
 */
export function addManualSite(site: QueueSite): { added: boolean; reason?: string } {
  const existing = _items.find((it) => it.siteId === site.id);
  if (existing) {
    return { added: false, reason: "already_in_queue" };
  }
  if (!_label || _isCompleted) {
    _label = "manual";
    _startedAt = new Date();
    _completedAt = null;
    _isCompleted = false;
    if (_isCompleted) _items = [];
  }
  const maxPos = _items.reduce((m, it) => Math.max(m, it.position), 0);
  _items.push({
    siteId: site.id,
    siteName: site.name,
    host: site.host,
    url: site.url,
    position: maxPos + 1,
    state: "waiting",
    source: "manual",
    enqueuedAt: new Date().toISOString(),
    startedAt: null,
    finishedAt: null,
    errorMessage: null,
  });
  return { added: true };
}

export function markChecking(siteId: number): void {
  const item = _items.find((it) => it.siteId === siteId);
  if (!item) return;
  item.state = "checking";
  item.startedAt = nowIso();
}

export function markCompleted(siteId: number): void {
  const item = _items.find((it) => it.siteId === siteId);
  if (!item) return;
  item.state = "completed";
  item.finishedAt = nowIso();
}

export function markFailed(siteId: number, errorMessage: string): void {
  const item = _items.find((it) => it.siteId === siteId);
  if (!item) return;
  item.state = "failed";
  item.finishedAt = nowIso();
  item.errorMessage = errorMessage;
}

/** Mark the current cycle as finished — queue stays visible until next sweep. */
export function markQueueCompleted(): void {
  _isCompleted = true;
  _completedAt = new Date();
}

/** Full reset — only used on server startup or explicit admin action. */
export function clearQueue(): void {
  _label = null;
  _startedAt = null;
  _completedAt = null;
  _isCompleted = false;
  _items = [];
}

export function getQueueSnapshot(): QueueSnapshot {
  let waiting = 0;
  let checking = 0;
  let completed = 0;
  let failed = 0;
  for (const it of _items) {
    if (it.state === "waiting") waiting++;
    else if (it.state === "checking") checking++;
    else if (it.state === "completed") completed++;
    else if (it.state === "failed") failed++;
  }
  return {
    label: _label,
    startedAt: _startedAt?.toISOString() ?? null,
    completedAt: _completedAt?.toISOString() ?? null,
    isCompleted: _isCompleted,
    totalCount: _items.length,
    waitingCount: waiting,
    checkingCount: checking,
    completedCount: completed,
    failedCount: failed,
    // Return a shallow copy so consumers can't mutate internal state.
    items: _items.map((it) => ({ ...it })),
  };
}
