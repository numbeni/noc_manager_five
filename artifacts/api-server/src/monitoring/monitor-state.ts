/**
 * In-memory monitoring engine state.
 *  - Pause / resume flag
 *  - Live "what is the engine doing right now" snapshot
 * No DB required — resets on server restart (intentional).
 */

let _paused = false;
let _pausedAt: Date | null = null;
let _resumedAt: Date | null = null;

let _currentSiteId: number | null = null;
let _currentSiteName: string | null = null;
let _currentStep: string | null = null;
let _currentStartedAt: Date | null = null;

let _lastSweepStartedAt: Date | null = null;
let _lastSweepCompletedAt: Date | null = null;
let _lastSweepDurationMs: number | null = null;
let _lastSweepCheckedCount = 0;

export function isMonitoringPaused(): boolean {
  return _paused;
}

export function pauseMonitoring(): void {
  _paused = true;
  _pausedAt = new Date();
}

export function resumeMonitoring(): void {
  _paused = false;
  _resumedAt = new Date();
}

export function markSweepStarted(): void {
  _lastSweepStartedAt = new Date();
  _lastSweepCompletedAt = null;
  _lastSweepDurationMs = null;
  _lastSweepCheckedCount = 0;
}

export function markSweepCompleted(checkedCount: number): void {
  _lastSweepCompletedAt = new Date();
  _lastSweepCheckedCount = checkedCount;
  _lastSweepDurationMs = _lastSweepStartedAt
    ? _lastSweepCompletedAt.getTime() - _lastSweepStartedAt.getTime()
    : null;
  _currentSiteId = null;
  _currentSiteName = null;
  _currentStep = null;
  _currentStartedAt = null;
}

export function setCurrentTarget(siteId: number, siteName: string, step: string): void {
  _currentSiteId = siteId;
  _currentSiteName = siteName;
  _currentStep = step;
  _currentStartedAt = new Date();
}

export function clearCurrentTarget(): void {
  _currentSiteId = null;
  _currentSiteName = null;
  _currentStep = null;
  _currentStartedAt = null;
}

export interface LiveMonitorState {
  paused: boolean;
  running: boolean;
  pausedAt: string | null;
  resumedAt: string | null;
  currentSiteId: number | null;
  currentSiteName: string | null;
  currentStep: string | null;
  currentStartedAt: string | null;
  lastSweepStartedAt: string | null;
  lastSweepCompletedAt: string | null;
  lastSweepDurationMs: number | null;
  lastSweepCheckedCount: number;
}

export function getMonitoringState(): LiveMonitorState {
  return {
    paused: _paused,
    running: !_paused,
    pausedAt: _pausedAt?.toISOString() ?? null,
    resumedAt: _resumedAt?.toISOString() ?? null,
    currentSiteId: _currentSiteId,
    currentSiteName: _currentSiteName,
    currentStep: _currentStep,
    currentStartedAt: _currentStartedAt?.toISOString() ?? null,
    lastSweepStartedAt: _lastSweepStartedAt?.toISOString() ?? null,
    lastSweepCompletedAt: _lastSweepCompletedAt?.toISOString() ?? null,
    lastSweepDurationMs: _lastSweepDurationMs,
    lastSweepCheckedCount: _lastSweepCheckedCount,
  };
}
