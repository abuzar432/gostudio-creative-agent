"use client";

import { useCallback, useState } from "react";
import {
  Download,
  ExternalLink,
  FileText,
  Film,
  ImageIcon,
  Maximize2,
  Music2,
  RefreshCw,
  Sparkles,
  Box,
} from "lucide-react";
import type { AgentArtifact } from "@/lib/types";
import { extractArtifactMedia } from "@/lib/thread";
import { cn } from "@/lib/utils";

interface MediaCardProps {
  artifact: AgentArtifact;
  isFinal?: boolean;
  onExpand: (artifact: AgentArtifact) => void;
  onUseAsReference: (artifact: AgentArtifact) => void;
  onRefreshArtifact: (artifactId: string) => Promise<AgentArtifact | null>;
}

export function MediaCard({
  artifact,
  isFinal,
  onExpand,
  onUseAsReference,
  onRefreshArtifact,
}: MediaCardProps) {
  const media = extractArtifactMedia(artifact);
  const [loadFailed, setLoadFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [autoRetried, setAutoRetried] = useState(false);

  const handleRefresh = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      const updated = await onRefreshArtifact(artifact.id);
      if (updated) {
        setLoadFailed(false);
      }
    } finally {
      setRefreshing(false);
    }
  }, [artifact.id, onRefreshArtifact, refreshing]);

  const handleMediaError = useCallback(async () => {
    if (!autoRetried) {
      setAutoRetried(true);
      await handleRefresh();
      return;
    }
    setLoadFailed(true);
  }, [autoRetried, handleRefresh]);

  const downloadFilename = `gostudio-${artifact.id.slice(0, 8)}.${
    media.mimeType?.split("/")[1]?.replace("jpeg", "jpg").replace("quicktime", "mov") ??
    (media.mediaType === "video" ? "mp4" : "png")
  }`;

  if (media.mediaType === "image" && media.url && !loadFailed) {
    return (
      <figure className="group relative overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] transition hover:border-[var(--border-strong)]">
        <button
          type="button"
          onClick={() => onExpand(artifact)}
          className="relative block w-full cursor-zoom-in overflow-hidden bg-[var(--surface)] text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
          aria-label="Open generated image preview"
        >
          <img
            src={media.url}
            alt="Generated creative image"
            onError={handleMediaError}
            className="block max-h-[540px] w-full object-contain transition duration-300 group-hover:scale-[1.01]"
          />
          {isFinal && (
            <span className="absolute left-3 top-3 rounded-full border border-emerald-400/30 bg-black/70 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300 backdrop-blur">
              Final
            </span>
          )}
          <span className="pointer-events-none absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-full bg-black/65 text-zinc-200 opacity-0 backdrop-blur transition group-hover:opacity-100">
            <Maximize2 className="h-3.5 w-3.5" />
          </span>
        </button>

        <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] px-3.5 py-2.5">
          <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <ImageIcon className="h-3.5 w-3.5 text-zinc-400" />
            <span>Image</span>
            <span className="text-[var(--text-muted)]">· {artifact.id.slice(0, 8)}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onUseAsReference(artifact)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-2.5 py-1.5 text-xs font-medium text-zinc-100 transition hover:bg-[var(--surface-hover)]"
            >
              <Sparkles className="h-3 w-3" />
              Use as reference
            </button>
            <a
              href={media.url}
              download={downloadFilename}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center rounded-lg border border-[var(--border)] bg-transparent p-1.5 text-zinc-300 transition hover:bg-[var(--surface-hover)] hover:text-white"
              title="Download or open image"
              aria-label="Download image"
            >
              <Download className="h-3.5 w-3.5" />
            </a>
          </div>
        </figcaption>
      </figure>
    );
  }

  if (media.mediaType === "video" && media.url && !loadFailed) {
    return (
      <figure className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] transition hover:border-[var(--border-strong)]">
        <div className="relative bg-black">
          <video
            src={media.url}
            controls
            playsInline
            preload="metadata"
            onError={handleMediaError}
            className="max-h-[460px] w-full bg-black object-contain"
          />
          {isFinal && (
            <span className="pointer-events-none absolute left-3 top-3 rounded-full border border-emerald-400/30 bg-black/70 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300 backdrop-blur">
              Final
            </span>
          )}
        </div>
        <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] px-3.5 py-2.5">
          <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <Film className="h-3.5 w-3.5 text-zinc-400" />
            <span>Video</span>
            <span className="text-[var(--text-muted)]">· {artifact.id.slice(0, 8)}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onUseAsReference(artifact)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-2.5 py-1.5 text-xs font-medium text-zinc-100 transition hover:bg-[var(--surface-hover)]"
            >
              <Sparkles className="h-3 w-3" />
              Use as reference
            </button>
            <a
              href={media.url}
              download={downloadFilename}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center rounded-lg border border-[var(--border)] p-1.5 text-zinc-300 transition hover:bg-[var(--surface-hover)] hover:text-white"
              title="Download or open video"
              aria-label="Download video"
            >
              <Download className="h-3.5 w-3.5" />
            </a>
          </div>
        </figcaption>
      </figure>
    );
  }

  // Fallback for expired URLs, audio, 3D, or generic file artifacts (audio/3D players are V2).
  const Icon =
    media.mediaType === "audio"
      ? Music2
      : media.mediaType === "3d"
        ? Box
        : media.mediaType === "video"
          ? Film
          : media.mediaType === "image"
            ? ImageIcon
            : FileText;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
      <div className="flex items-center gap-3 min-w-0">
        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] text-zinc-300">
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-zinc-100">
            {loadFailed
              ? "Media link expired or unavailable"
              : `${media.mediaType.toUpperCase()} artifact`}
          </p>
          <p className="truncate text-xs text-[var(--text-muted)]">
            {loadFailed
              ? "Refresh to fetch a fresh signed URL from fal."
              : media.mimeType ?? artifact.id}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={handleRefresh}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-[var(--surface-hover)] disabled:opacity-60"
        >
          <RefreshCw className={cn("h-3 w-3", refreshing && "animate-spin")} />
          Refresh
        </button>
        {media.url && (
          <a
            href={media.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-[var(--surface-hover)]"
          >
            <ExternalLink className="h-3 w-3" />
            Open
          </a>
        )}
      </div>
    </div>
  );
}
