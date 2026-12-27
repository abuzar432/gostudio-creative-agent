"use client";

import { useEffect, useRef, useState } from "react";
import { Coins, X } from "lucide-react";
import type { GenerationSummaryView } from "@/lib/types";

function formatUsdFromNano(nanoUsd: number): string {
  const usd = nanoUsd / 1_000_000_000;
  if (usd === 0) return "$0.00";
  if (usd < 0.01) return `$${usd.toFixed(4).replace(/0+$/, "").replace(/\.$/, ".00")}`;
  return `$${usd.toFixed(2)}`;
}

interface SpendBadgeProps {
  summary: GenerationSummaryView | null;
}

export function SpendBadge({ summary }: SpendBadgeProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleEscape);
    return () => {
      window.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  if (!summary || summary.totalCount === 0) return null;

  const isSettling =
    Boolean(summary.pricingSettling) ||
    (summary.totalCostNanoUsd === 0 && summary.unpricedRequestCount > 0);
  const countLabel = `${summary.totalCount} ${summary.totalCount === 1 ? "image" : "images"}`;
  const costLabel =
    summary.totalCostNanoUsd > 0
      ? formatUsdFromNano(summary.totalCostNanoUsd)
      : isSettling
        ? "calculating…"
        : "$0.00";

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        title="View actual fal generation spend for this session"
        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-zinc-200 transition hover:bg-[var(--surface-elevated)]"
      >
        <Coins className="h-3 w-3 text-amber-300" />
        <span>{countLabel}</span>
        <span className="text-[var(--text-muted)]">·</span>
        <span className="font-mono text-zinc-100">{costLabel}</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Session generation spend"
          className="absolute right-0 top-full z-30 mt-2 w-72 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] p-3.5 shadow-2xl"
        >
          <div className="flex items-center justify-between gap-2 pb-2.5">
            <div>
              <p className="text-xs font-semibold text-zinc-100">Session spend</p>
              <p className="text-[11px] text-[var(--text-muted)]">
                Actual fal billing for this thread
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded p-1 text-[var(--text-muted)] hover:bg-white/10 hover:text-white"
              aria-label="Close spend breakdown"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <ul className="space-y-2 border-t border-[var(--border)] pt-2.5">
            {summary.models.map((model) => (
              <li
                key={model.endpointId}
                className="flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-zinc-200">
                    {model.title || model.endpointId}
                  </p>
                  <p className="truncate text-[10px] text-[var(--text-muted)]">
                    ×{model.count} {model.count === 1 ? "run" : "runs"}
                  </p>
                </div>
                <span className="shrink-0 font-mono text-[11px] text-zinc-200">
                  {model.costNanoUsd > 0
                    ? formatUsdFromNano(model.costNanoUsd)
                    : isSettling
                      ? "calculating…"
                      : "$0.00"}
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-2.5 flex items-center justify-between border-t border-[var(--border)] pt-2.5 text-xs">
            <span className="text-[var(--text-secondary)]">Total ({countLabel})</span>
            <span className="font-mono font-semibold text-zinc-50">{costLabel}</span>
          </div>

          {isSettling && (
            <p className="mt-2 text-[10px] leading-snug text-amber-200/80">
              Latest run cost is still settling on fal and will update automatically.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
