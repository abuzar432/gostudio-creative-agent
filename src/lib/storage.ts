import type { ThreadSummary } from "./types";

const THREADS_KEY = "gostudio.agent.threads.v1";
const REVIEW_PREF_KEY = "gostudio.agent.reviewBeforeGenerating.v1";

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

export function loadThreads(): ThreadSummary[] {
  if (!isBrowser()) return [];
  try {
    const raw = window.localStorage.getItem(THREADS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is ThreadSummary =>
          Boolean(item) &&
          typeof item.id === "string" &&
          typeof item.title === "string" &&
          typeof item.updatedAt === "number",
      )
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export function saveThreads(threads: ThreadSummary[]): void {
  if (!isBrowser()) return;
  try {
    const sorted = [...threads].sort((a, b) => b.updatedAt - a.updatedAt);
    window.localStorage.setItem(THREADS_KEY, JSON.stringify(sorted));
  } catch {
    // Ignore quota or storage errors in restricted browsing modes.
  }
}

export function upsertThread(
  threads: ThreadSummary[],
  update: { id: string; title?: string; updatedAt?: number; activeResponseId?: string | null },
): ThreadSummary[] {
  const existing = threads.find((thread) => thread.id === update.id);
  const next: ThreadSummary = existing
    ? {
        ...existing,
        ...(update.title !== undefined ? { title: update.title } : {}),
        updatedAt: update.updatedAt ?? Date.now(),
        ...(update.activeResponseId !== undefined
          ? { activeResponseId: update.activeResponseId }
          : {}),
      }
    : {
        id: update.id,
        title: update.title ?? "New creative session",
        updatedAt: update.updatedAt ?? Date.now(),
        activeResponseId: update.activeResponseId ?? null,
      };

  const remaining = threads.filter((thread) => thread.id !== update.id);
  const merged = [next, ...remaining].sort((a, b) => b.updatedAt - a.updatedAt);
  saveThreads(merged);
  return merged;
}

export function removeThread(threads: ThreadSummary[], id: string): ThreadSummary[] {
  const filtered = threads.filter((thread) => thread.id !== id);
  saveThreads(filtered);
  return filtered;
}

export function loadReviewPreference(): boolean {
  if (!isBrowser()) return false;
  try {
    return window.localStorage.getItem(REVIEW_PREF_KEY) === "true";
  } catch {
    return false;
  }
}

export function saveReviewPreference(enabled: boolean): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(REVIEW_PREF_KEY, String(enabled));
  } catch {
    // Ignore storage errors.
  }
}
