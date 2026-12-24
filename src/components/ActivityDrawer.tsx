"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, Cpu, Loader2, Sparkles } from "lucide-react";
import type { AgentActivity } from "@/lib/types";
import { cn } from "@/lib/utils";

interface ActivityDrawerProps {
  activities: AgentActivity[];
  isLive: boolean;
}

export function ActivityDrawer({ activities, isLive }: ActivityDrawerProps) {
  const [open, setOpen] = useState(false);

  if (activities.length === 0) return null;

  const runningCount = activities.filter((item) => item.status === "running").length;
  const latest = activities[activities.length - 1];

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)]/50">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-xs text-[var(--text-secondary)] transition hover:text-zinc-100"
        aria-expanded={open}
      >
        <span className="flex min-w-0 items-center gap-2">
          {isLive && runningCount > 0 ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-sky-400" />
          ) : (
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
          )}
          <span className="truncate">
            {isLive && runningCount > 0
              ? latest.label
              : `${activities.length} agent step${activities.length === 1 ? "" : "s"}`}
          </span>
        </span>
        {open ? (
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
        )}
      </button>

      {open && (
        <ul className="space-y-1.5 border-t border-[var(--border)] px-3 py-2.5">
          {activities.map((activity) => (
            <li key={activity.id} className="text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2 text-zinc-200">
                  {activity.status === "running" ? (
                    <Loader2 className="h-3 w-3 shrink-0 animate-spin text-sky-400" />
                  ) : (
                    <Cpu className="h-3 w-3 shrink-0 text-zinc-500" />
                  )}
                  <span className={cn("truncate", activity.kind === "reasoning" && "text-zinc-300")}>
                    {activity.label}
                  </span>
                </span>
                {typeof activity.duration_ms === "number" && (
                  <span className="shrink-0 font-mono text-[10px] text-[var(--text-muted)]">
                    {(activity.duration_ms / 1000).toFixed(1)}s
                  </span>
                )}
              </div>
              {activity.kind === "reasoning" && activity.content && (
                <p className="mt-1 whitespace-pre-wrap pl-5 text-[11px] leading-relaxed text-[var(--text-muted)]">
                  {activity.content}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
