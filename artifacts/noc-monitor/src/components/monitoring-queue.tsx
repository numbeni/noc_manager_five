import { useEffect, useMemo, useRef, useState } from "react";
import {
  useGetMonitoringQueue,
  getGetMonitoringQueueUrl,
  useGetMonitorLiveState,
  getGetMonitorLiveStateQueryKey,
  useGetMonitorStatus,
  getGetMonitorStatusQueryKey,
  useGetAppSettings,
  getGetAppSettingsQueryKey,
  type MonitoringQueueItem,
} from "@workspace/api-client-react";
import {
  CheckCircle2,
  Loader2,
  Hourglass,
  XCircle,
  ListChecks,
  Clock,
  UserCheck,
  Bot,
} from "lucide-react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { useT } from "@/i18n/LanguageProvider";
import { cn } from "@/lib/utils";

function fmt(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) =>
    Object.prototype.hasOwnProperty.call(vars, k) ? String(vars[k]) : `{${k}}`,
  );
}

function formatCountdown(ms: number): string {
  const totalSec = Math.ceil(ms / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  if (min > 0) return `${min}m ${String(sec).padStart(2, "0")}s`;
  return `${sec}s`;
}

function StateBadge({ state }: { state: MonitoringQueueItem["state"] }) {
  const { t } = useT();
  switch (state) {
    case "checking":
      return (
        <Badge className="gap-1 bg-primary/15 text-primary border border-primary/30 hover:bg-primary/15">
          <Loader2 className="h-3 w-3 animate-spin" />
          {t("queue.state.checking")}
        </Badge>
      );
    case "completed":
      return (
        <Badge variant="outline" className="gap-1 text-success border-success/40">
          <CheckCircle2 className="h-3 w-3" />
          {t("queue.state.completed")}
        </Badge>
      );
    case "failed":
      return (
        <Badge variant="outline" className="gap-1 text-destructive border-destructive/40">
          <XCircle className="h-3 w-3" />
          {t("queue.state.failed")}
        </Badge>
      );
    case "skipped":
      return (
        <Badge variant="outline" className="gap-1 text-muted-foreground border-muted-foreground/30">
          <XCircle className="h-3 w-3" />
          {t("queue.state.skipped") || "Skipped"}
        </Badge>
      );
    case "waiting":
    default:
      return (
        <Badge variant="outline" className="gap-1 text-muted-foreground">
          <Hourglass className="h-3 w-3" />
          {t("queue.state.waiting")}
        </Badge>
      );
  }
}

function SourceBadge({ source }: { source: MonitoringQueueItem["source"] }) {
  const { t } = useT();
  if (source === "manual") {
    return (
      <Badge
        variant="outline"
        className="gap-1 text-xs text-violet-600 dark:text-violet-400 border-violet-300 dark:border-violet-600/50 bg-violet-50 dark:bg-violet-900/20 hover:bg-violet-100"
      >
        <UserCheck className="h-2.5 w-2.5" />
        {t("queue.source.manual") || "Manual"}
      </Badge>
    );
  }
  return (
    <Badge
      variant="outline"
      className="gap-1 text-xs text-muted-foreground border-border/50"
    >
      <Bot className="h-2.5 w-2.5" />
      {t("queue.source.auto") || "Auto"}
    </Badge>
  );
}

function durationMs(item: MonitoringQueueItem): number | null {
  if (!item.startedAt) return null;
  const start = new Date(item.startedAt).getTime();
  const end = item.finishedAt ? new Date(item.finishedAt).getTime() : Date.now();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  return Math.max(0, end - start);
}

function formatTime(value: string | null): string {
  if (!value) return "—";
  const d = new Date(value);
  if (!Number.isFinite(d.getTime())) return "—";
  return d.toLocaleTimeString();
}

function labelFor(label: string | null, t: (k: string) => string): string {
  if (label === "scheduled-sweep") return t("queue.label.scheduledSweep");
  if (label === "run-check-all") return t("queue.label.runCheckAll");
  if (label === "manual") return t("queue.label.manual") || "Manual";
  return t("queue.label.unknown");
}

export function MonitoringQueue() {
  const { t } = useT();

  const { data: queue } = useGetMonitoringQueue({
    query: {
      queryKey: [getGetMonitoringQueueUrl()],
      refetchInterval: 1500,
      staleTime: 1000,
      refetchOnWindowFocus: false,
    },
  });

  const { data: monitorStatus } = useGetMonitorStatus({
    query: {
      queryKey: getGetMonitorStatusQueryKey(),
      refetchInterval: 5000,
      staleTime: 3000,
    },
  });

  const { data: liveState } = useGetMonitorLiveState({
    query: {
      queryKey: getGetMonitorLiveStateQueryKey(),
      refetchInterval: 2000,
      staleTime: 1500,
    },
  });

  const { data: appSettings } = useGetAppSettings({
    query: {
      queryKey: getGetAppSettingsQueryKey(),
      refetchInterval: 30000,
      staleTime: 15000,
    },
  });

  const nextSweepAt = useMemo(() => {
    if (!liveState?.lastSweepCompletedAt || !appSettings?.monitorIntervalMs) return null;
    return new Date(liveState.lastSweepCompletedAt).getTime() + appSettings.monitorIntervalMs;
  }, [liveState?.lastSweepCompletedAt, appSettings?.monitorIntervalMs]);

  const [countdownMs, setCountdownMs] = useState<number | null>(null);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (tickRef.current) clearInterval(tickRef.current);
    if (!nextSweepAt) {
      setCountdownMs(null);
      return;
    }
    const tick = () => setCountdownMs(Math.max(0, nextSweepAt - Date.now()));
    tick();
    tickRef.current = setInterval(tick, 1000);
    return () => {
      if (tickRef.current) clearInterval(tickRef.current);
    };
  }, [nextSweepAt]);

  const sortedItems = useMemo(() => {
    if (!queue?.items) return [];
    const order: Record<MonitoringQueueItem["state"], number> = {
      checking: 0,
      waiting: 1,
      failed: 2,
      skipped: 3,
      completed: 4,
    };
    return [...queue.items].sort((a, b) => {
      const diff = order[a.state] - order[b.state];
      if (diff !== 0) return diff;
      return a.position - b.position;
    });
  }, [queue]);

  const isActivelyChecking = Boolean(liveState?.currentSiteId);
  const isPaused = Boolean(monitorStatus?.paused);
  const isQueueEmpty = !queue || queue.totalCount === 0;

  const countdownText = useMemo(() => {
    if (isPaused) return t("queue.monitorPaused");
    if (isActivelyChecking) return t("queue.activelySweeping");
    if (countdownMs === null) return t("queue.waitingFirst");
    if (countdownMs <= 0) return t("queue.startingSoon");
    return `${t("queue.nextCycleIn")} ${formatCountdown(countdownMs)}`;
  }, [isPaused, isActivelyChecking, countdownMs, t]);

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-2">
        <div>
          <CardTitle className="flex items-center gap-2">
            <ListChecks className="h-5 w-5 text-primary" />
            {t("queue.title")}
          </CardTitle>
          <CardDescription>{t("queue.subtitle")}</CardDescription>
        </div>

        <div className="flex flex-col items-end gap-1 text-xs text-muted-foreground shrink-0">
          {!isQueueEmpty && queue && (
            <>
              <span className="font-medium text-foreground">{labelFor(queue.label, t)}</span>
              <span dir="ltr">
                {fmt(t("queue.totals"), {
                  checking: queue.checkingCount,
                  waiting: queue.waitingCount,
                  completed: queue.completedCount,
                  failed: queue.failedCount,
                })}
              </span>
            </>
          )}
          <div
            className={cn(
              "flex items-center gap-1.5 mt-0.5 text-xs font-medium tabular-nums",
              isActivelyChecking
                ? "text-primary"
                : isPaused
                  ? "text-muted-foreground"
                  : countdownMs !== null && countdownMs <= 10000
                    ? "text-warning"
                    : "text-muted-foreground",
            )}
            dir="ltr"
          >
            <Clock className="h-3 w-3 shrink-0" />
            {countdownText}
          </div>
        </div>
      </CardHeader>

      <CardContent>
        {isQueueEmpty ? (
          <div className="flex flex-col items-center py-8 gap-2 text-muted-foreground text-sm">
            <ListChecks className="h-8 w-8 text-muted-foreground/30" />
            <span>{t("queue.empty")}</span>
            {!isPaused && countdownMs !== null && (
              <span
                className={cn(
                  "text-xs font-mono tabular-nums",
                  countdownMs <= 10000 ? "text-warning" : "text-muted-foreground/70",
                )}
                dir="ltr"
              >
                {countdownMs <= 0 ? t("queue.startingSoon") : formatCountdown(countdownMs)}
              </span>
            )}
          </div>
        ) : (
          <div className="max-h-[320px] overflow-y-auto rounded-md border border-border">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-background/95 backdrop-blur-sm">
                <TableRow>
                  <TableHead className="w-10 text-center">#</TableHead>
                  <TableHead>{t("queue.col.site")}</TableHead>
                  <TableHead>{t("queue.col.state")}</TableHead>
                  <TableHead className="hidden sm:table-cell">{t("queue.source.label") || "Source"}</TableHead>
                  <TableHead className="text-right">{t("queue.col.duration")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedItems.map((item) => {
                  const dur = durationMs(item);
                  return (
                    <TableRow
                      key={item.siteId}
                      className={cn(
                        "transition-colors",
                        item.state === "checking" &&
                          "bg-primary/5 dark:bg-primary/10 border-l-2 border-l-primary",
                        item.state === "failed" &&
                          "bg-destructive/5 dark:bg-destructive/10",
                        item.source === "manual" &&
                          item.state === "waiting" &&
                          "bg-violet-50/50 dark:bg-violet-900/10",
                      )}
                    >
                      <TableCell className="text-center font-mono text-xs text-muted-foreground">
                        {item.position}
                      </TableCell>
                      <TableCell>
                        <div className="font-medium text-sm leading-tight">{item.siteName}</div>
                        <div className="text-xs text-muted-foreground truncate" dir="ltr">{item.host}</div>
                      </TableCell>
                      <TableCell>
                        <StateBadge state={item.state} />
                      </TableCell>
                      <TableCell className="hidden sm:table-cell">
                        <SourceBadge source={item.source} />
                      </TableCell>
                      <TableCell
                        className="text-right text-xs text-muted-foreground tabular-nums"
                        dir="ltr"
                      >
                        {item.state === "checking" && dur != null
                          ? fmt(t("queue.duration.ms"), { ms: dur })
                          : item.startedAt
                            ? `${formatTime(item.startedAt)}`
                            : t("queue.duration.dash")}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
