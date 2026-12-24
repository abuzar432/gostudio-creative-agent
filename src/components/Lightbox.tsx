"use client";

import { useEffect } from "react";
import { Download, Sparkles, X } from "lucide-react";
import type { AgentArtifact } from "@/lib/types";
import { extractArtifactMedia } from "@/lib/thread";

interface LightboxProps {
  artifact: AgentArtifact | null;
  onClose: () => void;
  onUseAsReference: (artifact: AgentArtifact) => void;
}

export function Lightbox({ artifact, onClose, onUseAsReference }: LightboxProps) {
  useEffect(() => {
    if (!artifact) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [artifact, onClose]);

  if (!artifact) return null;
  const media = extractArtifactMedia(artifact);
  if (!media.url) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Media preview"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[#0f0f13] shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
          <span className="text-xs font-medium text-[var(--text-secondary)]">
            {media.mediaType === "video" ? "Video preview" : "Image preview"} ·{" "}
            <span className="font-mono text-[var(--text-muted)]">{artifact.id.slice(0, 12)}</span>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onUseAsReference(artifact);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-950 transition hover:bg-white"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Use as reference
            </button>
            <a
              href={media.url}
              download
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-[var(--surface-hover)]"
            >
              <Download className="h-3.5 w-3.5" />
              Download
            </a>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] text-zinc-300 transition hover:bg-[var(--surface-hover)] hover:text-white"
              aria-label="Close preview"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-1 items-center justify-center overflow-auto bg-black p-4">
          {media.mediaType === "video" ? (
            <video src={media.url} controls autoPlay playsInline className="max-h-[78vh] w-auto rounded-lg" />
          ) : (
            <img src={media.url} alt="Expanded generated image" className="max-h-[78vh] w-auto rounded-lg object-contain" />
          )}
        </div>
      </div>
    </div>
  );
}
