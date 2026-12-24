"use client";

import { AlertCircle, CheckCircle2, Loader2, XCircle } from "lucide-react";
import type { AgentOperation } from "@/lib/types";
import { cn } from "@/lib/utils";

interface OperationCardProps {
  operation: AgentOperation;
}

export function OperationCard({ operation }: OperationCardProps) {
  const isRunning = operation.status === "queued" || operation.status === "in_progress";
  const isCompleted = operation.status === "completed";
  const isFailed = operation.status === "failed";
  const isCancelled = operation.status === "cancelled";

  const total = operation.progress?.total;
  const completed = operation.progress?.completed ?? 0;
  const percent =
    total && total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : null;

  return (
    <div
      className={cn(
        "rounded-xl border px-3.5 py-2.5 text-sm",
        isFailed
          ? "border-rose-500/30 bg-rose-500/5"
          : isCompleted
            ? "border-[var(--border)] bg-[var(--surface)]/70"
            : "border-[var(--border-strong)] bg-[var(--surface)]",
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {isRunning && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-sky-400" />}
          {isCompleted && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />}
          {isFailed && <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />}
          {isCancelled && <XCircle className="h-4 w-4 shrink-0 text-zinc-400" />}
          <span className="truncate font-medium text-zinc-100">{operation.name}</span>
          <span className="hidden rounded bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)] sm:inline">
            {operation.kind}
          </span>
        </div>

        <span
          className={cn(
            "shrink-0 text-[11px] font-medium capitalize",
            isRunning && "text-sky-300",
            isCompleted && "text-emerald-300",
            isFailed && "text-rose-300",
            isCancelled && "text-zinc-400",
          )}
        >
          {percent !== null && isRunning
            ? `${percent}%`
            : operation.status.replace("_", " ")}
        </span>
      </div>

      {operation.progress?.message && (
        <p className="mt-1.5 pl-6 text-xs text-[var(--text-secondary)]">
          {operation.progress.message}
        </p>
      )}

      {isRunning && (
        <div className="relative mt-2.5 ml-6 h-1.5 overflow-hidden rounded-full bg-white/10">
          {percent !== null ? (
            <div
              className="h-full rounded-full bg-sky-400 transition-all duration-300"
              style={{ width: `${Math.max(8, percent)}%` }}
            />
          ) : (
            <div className="progress-shimmer relative h-full w-full overflow-hidden rounded-full bg-sky-400/25" />
          )}
        </div>
      )}

      {operation.error && (
        <p className="mt-1.5 pl-6 text-xs text-rose-300">{operation.error.message}</p>
      )}
    </div>
  );
}
