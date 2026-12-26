"use client";

import { useState } from "react";
import {
  Check,
  Loader2,
  LogOut,
  MessageSquare,
  PanelLeftClose,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { ThreadSummary } from "@/lib/types";
import { cn, formatRelativeTime } from "@/lib/utils";

interface SidebarProps {
  threads: ThreadSummary[];
  activeThreadId: string | null;
  open: boolean;
  authEnabled: boolean;
  onCloseMobile: () => void;
  onNewChat: () => void;
  onSelectThread: (id: string) => void;
  onRenameThread: (id: string, title: string) => void;
  onDeleteThread: (id: string) => void;
  onSignOut: () => void;
}

export function Sidebar({
  threads,
  activeThreadId,
  open,
  authEnabled,
  onCloseMobile,
  onNewChat,
  onSelectThread,
  onRenameThread,
  onDeleteThread,
  onSignOut,
}: SidebarProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");

  const startEditing = (thread: ThreadSummary) => {
    setEditingId(thread.id);
    setDraftTitle(thread.title);
  };

  const commitRename = (id: string) => {
    const cleaned = draftTitle.trim();
    if (cleaned) {
      onRenameThread(id, cleaned);
    }
    setEditingId(null);
  };

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-[1px] md:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-[var(--border)] bg-[var(--bg-sidebar)] transition-transform duration-200 md:static md:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full md:hidden",
        )}
      >
        <div className="flex items-center justify-between px-4 py-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-zinc-100 text-zinc-950">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-semibold tracking-tight text-zinc-100">
                GoStudio Agent
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">Powered by fal</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:bg-[var(--surface-elevated)] hover:text-zinc-100 md:hidden"
            aria-label="Close sidebar"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        </div>

        <div className="px-3 pb-3">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              onCloseMobile();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-3 py-2.5 text-sm font-medium text-zinc-100 transition hover:bg-[var(--surface-hover)]"
          >
            <Plus className="h-4 w-4" />
            New session
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-2 py-1">
          <p className="px-2.5 pb-2 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            Recent sessions
          </p>

          {threads.length === 0 ? (
            <div className="px-3 py-8 text-center text-xs leading-relaxed text-[var(--text-muted)]">
              Your creative sessions and generated media will appear here.
            </div>
          ) : (
            <ul className="space-y-0.5">
              {threads.map((thread) => {
                const isActive = thread.id === activeThreadId;
                const isEditing = editingId === thread.id;

                return (
                  <li key={thread.id} className="group relative">
                    {isEditing ? (
                      <form
                        onSubmit={(event) => {
                          event.preventDefault();
                          commitRename(thread.id);
                        }}
                        className="flex items-center gap-1 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-2 py-1.5"
                      >
                        <input
                          autoFocus
                          value={draftTitle}
                          onChange={(event) => setDraftTitle(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === "Escape") setEditingId(null);
                          }}
                          className="min-w-0 flex-1 bg-transparent text-xs text-zinc-100 focus:outline-none"
                          aria-label="Rename session"
                        />
                        <button
                          type="submit"
                          className="rounded p-1 text-emerald-300 hover:bg-white/10"
                          aria-label="Save name"
                        >
                          <Check className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded p-1 text-zinc-400 hover:bg-white/10"
                          aria-label="Cancel rename"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectThread(thread.id);
                          onCloseMobile();
                        }}
                        className={cn(
                          "flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2.5 pr-16 text-left transition",
                          isActive
                            ? "bg-[var(--surface-elevated)] text-zinc-100"
                            : "text-[var(--text-secondary)] hover:bg-[var(--surface)] hover:text-zinc-100",
                        )}
                      >
                        {thread.activeResponseId ? (
                          <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin text-sky-400" />
                        ) : (
                          <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium">{thread.title}</p>
                          <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                            {thread.activeResponseId
                              ? "In progress…"
                              : formatRelativeTime(thread.updatedAt)}
                          </p>
                        </div>
                      </button>
                    )}

                    {!isEditing && (
                      <div className="absolute right-1.5 top-1/2 flex -translate-y-1/2 items-center gap-0.5 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            startEditing(thread);
                          }}
                          className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-zinc-100"
                          aria-label={`Rename ${thread.title}`}
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            onDeleteThread(thread.id);
                          }}
                          className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-rose-500/15 hover:text-rose-300"
                          aria-label={`Delete ${thread.title}`}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="space-y-2.5 border-t border-[var(--border)] px-4 py-3 text-[11px] leading-relaxed text-[var(--text-muted)]">
          <p>
            Session list is saved locally in this browser. Threads and generated images load
            from fal Agent.
          </p>
          {authEnabled && (
            <button
              type="button"
              onClick={onSignOut}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-[var(--surface-hover)] hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          )}
        </div>
      </aside>
    </>
  );
}
