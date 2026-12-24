"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  Film,
  ImageIcon,
  Link2,
  Loader2,
  Paperclip,
  ShieldCheck,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import type { AttachmentDraft, PublicError } from "@/lib/types";
import { cn, inferMimeFromUrl, isValidHttpUrl, isVideoMimeOrUrl } from "@/lib/utils";

interface ComposerProps {
  prompt: string;
  onPromptChange: (value: string) => void;
  attachments: AttachmentDraft[];
  onAddAttachment: (attachment: AttachmentDraft) => void;
  onRemoveAttachment: (id: string) => void;
  reviewBeforeGenerating: boolean;
  onToggleReview: () => void;
  isBusy: boolean;
  isCancelling: boolean;
  onSubmit: () => void;
  onCancel: () => void;
  onError: (error: PublicError | null) => void;
}

export function Composer({
  prompt,
  onPromptChange,
  attachments,
  onAddAttachment,
  onRemoveAttachment,
  reviewBeforeGenerating,
  onToggleReview,
  isBusy,
  isCancelling,
  onSubmit,
  onCancel,
  onError,
}: ComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isUploading, setIsUploading] = useState(false);
  const [urlPopoverOpen, setUrlPopoverOpen] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const [urlType, setUrlType] = useState<"image" | "video">("image");
  const [urlError, setUrlError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Auto-grow textarea height up to a sensible maximum.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [prompt]);

  const uploadFile = async (file: File) => {
    setIsUploading(true);
    onError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const response = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });

      const body = await response.json();
      if (!response.ok) {
        onError(
          body?.error ?? {
            message: "Upload failed.",
            code: "UPLOAD_ERROR",
            status: response.status,
            retryable: true,
          },
        );
        return;
      }

      onAddAttachment({
        id: crypto.randomUUID(),
        kind: body.kind,
        url: body.url,
        label: body.fileName || file.name,
        mimeType: body.mimeType || file.type,
        source: "upload",
      });
    } catch (error) {
      onError({
        message: error instanceof Error ? error.message : "Failed to upload file.",
        code: "UPLOAD_ERROR",
        status: 500,
        retryable: true,
      });
    } finally {
      setIsUploading(false);
    }
  };

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    for (const file of Array.from(files).slice(0, 4)) {
      await uploadFile(file);
    }
  };

  const handleAddUrl = (event: React.FormEvent) => {
    event.preventDefault();
    const cleaned = urlInput.trim();
    if (!isValidHttpUrl(cleaned)) {
      setUrlError("Enter a valid public http:// or https:// URL.");
      return;
    }

    const mimeType = inferMimeFromUrl(cleaned);
    const detectedVideo = isVideoMimeOrUrl(mimeType, cleaned) || urlType === "video";
    let label = "Media URL";
    try {
      const seg = new URL(cleaned).pathname.split("/").filter(Boolean).pop();
      if (seg) label = decodeURIComponent(seg).slice(0, 28);
    } catch {
      // Keep generic label.
    }

    onAddAttachment({
      id: crypto.randomUUID(),
      kind: detectedVideo ? "file_url" : "image_url",
      url: cleaned,
      label,
      mimeType: mimeType ?? (detectedVideo ? "video/mp4" : undefined),
      source: "url",
    });

    setUrlInput("");
    setUrlError(null);
    setUrlPopoverOpen(false);
  };

  const canSend = prompt.trim().length > 0 && !isUploading && !isBusy;

  return (
    <div className="border-t border-[var(--border)] bg-[var(--bg)]/95 px-4 pb-4 pt-3 backdrop-blur">
      <div className="relative mx-auto w-full max-w-3xl">
        {urlPopoverOpen && (
          <form
            onSubmit={handleAddUrl}
            className="mb-2.5 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] p-3 shadow-xl"
          >
            <div className="flex items-center justify-between gap-2 pb-2">
              <span className="text-xs font-medium text-zinc-200">Attach public media URL</span>
              <button
                type="button"
                onClick={() => {
                  setUrlPopoverOpen(false);
                  setUrlError(null);
                }}
                className="rounded p-1 text-[var(--text-muted)] hover:bg-white/10 hover:text-white"
                aria-label="Close URL popover"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                autoFocus
                type="url"
                value={urlInput}
                onChange={(event) => {
                  const value = event.target.value;
                  setUrlInput(value);
                  setUrlError(null);
                  if (isVideoMimeOrUrl(undefined, value)) {
                    setUrlType("video");
                  }
                }}
                placeholder="https://example.com/product.png"
                className="min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs text-zinc-100 placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none"
              />
              <div className="flex items-center gap-1.5">
                <select
                  value={urlType}
                  onChange={(event) => setUrlType(event.target.value as "image" | "video")}
                  aria-label="Media type"
                  className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2.5 py-2 text-xs text-zinc-200 focus:outline-none"
                >
                  <option value="image">Image</option>
                  <option value="video">Video</option>
                </select>
                <button
                  type="submit"
                  className="rounded-xl bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-white"
                >
                  Attach
                </button>
              </div>
            </div>
            {urlError && <p className="mt-1.5 text-xs text-rose-300">{urlError}</p>}
          </form>
        )}

        <div
          onDragOver={(event) => {
            event.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={async (event) => {
            event.preventDefault();
            setIsDragging(false);
            await handleFilesSelected(event.dataTransfer.files);
          }}
          className={cn(
            "relative rounded-2xl border bg-[var(--surface)] transition",
            isDragging
              ? "border-zinc-200 bg-[var(--surface-elevated)]"
              : "border-[var(--border-strong)] focus-within:border-white/30",
          )}
        >
          {isDragging && (
            <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-2xl bg-black/70 text-xs font-medium text-zinc-100 backdrop-blur-[1px]">
              Drop an image or video to attach as reference
            </div>
          )}

          {(attachments.length > 0 || isUploading) && (
            <div className="flex flex-wrap gap-2 px-3 pt-3">
              {attachments.map((attachment) => {
                const thumbUrl =
                  attachment.kind === "image_url"
                    ? attachment.url
                    : attachment.kind === "artifact" && attachment.mediaType !== "video"
                      ? attachment.previewUrl
                      : undefined;

                return (
                  <div
                    key={attachment.id}
                    className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] py-1 pl-1.5 pr-1.5 text-xs text-zinc-200"
                  >
                    {thumbUrl ? (
                      <img
                        src={thumbUrl}
                        alt={attachment.label}
                        className="h-7 w-7 rounded-lg object-cover"
                      />
                    ) : (
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white/5 text-zinc-300">
                        {attachment.kind === "artifact" ? (
                          <Sparkles className="h-3.5 w-3.5" />
                        ) : attachment.kind === "file_url" ? (
                          <Film className="h-3.5 w-3.5" />
                        ) : (
                          <ImageIcon className="h-3.5 w-3.5" />
                        )}
                      </span>
                    )}
                    <span className="max-w-[140px] truncate">{attachment.label}</span>
                    <button
                      type="button"
                      onClick={() => onRemoveAttachment(attachment.id)}
                      className="rounded-md p-0.5 text-[var(--text-muted)] hover:bg-white/10 hover:text-white"
                      aria-label={`Remove ${attachment.label}`}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}

              {isUploading && (
                <div className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-xs text-[var(--text-secondary)]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
                  Uploading…
                </div>
              )}
            </div>
          )}

          <textarea
            ref={textareaRef}
            rows={1}
            value={prompt}
            onChange={(event) => onPromptChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                if (canSend) onSubmit();
              }
            }}
            placeholder="Describe an image or video, or ask to edit your reference…"
            className="block max-h-[180px] w-full resize-none bg-transparent px-4 py-3.5 text-sm leading-relaxed text-zinc-100 placeholder:text-[var(--text-muted)] focus:outline-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 pb-2.5">
            <div className="flex items-center gap-1">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
                multiple
                className="hidden"
                onChange={async (event) => {
                  await handleFilesSelected(event.target.files);
                  event.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-zinc-100 disabled:opacity-50"
                title="Upload image or video reference (max 25 MB)"
              >
                <Paperclip className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Upload</span>
              </button>

              <button
                type="button"
                onClick={() => setUrlPopoverOpen((prev) => !prev)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs transition hover:bg-[var(--surface-hover)] hover:text-zinc-100",
                  urlPopoverOpen
                    ? "bg-[var(--surface-elevated)] text-zinc-100"
                    : "text-[var(--text-secondary)]",
                )}
                title="Attach a public image or video URL"
              >
                <Link2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">URL</span>
              </button>

              <button
                type="button"
                onClick={onToggleReview}
                aria-pressed={reviewBeforeGenerating}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition",
                  reviewBeforeGenerating
                    ? "border-amber-400/40 bg-amber-400/10 text-amber-200"
                    : "border-transparent text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-zinc-100",
                )}
                title="Ask for approval before generating media (uses reviewBeforeGenerating)"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Confirm first</span>
              </button>
            </div>

            {isBusy ? (
              <button
                type="button"
                onClick={onCancel}
                disabled={isCancelling}
                className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-zinc-100 px-3 text-xs font-semibold text-zinc-950 transition hover:bg-white disabled:opacity-60"
                aria-label="Cancel generation"
              >
                {isCancelling ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Square className="h-3 w-3 fill-current" />
                )}
                Stop
              </button>
            ) : (
              <button
                type="button"
                onClick={onSubmit}
                disabled={!canSend}
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-zinc-100 text-zinc-950 transition hover:bg-white disabled:bg-white/10 disabled:text-zinc-500"
                aria-label="Send prompt"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <p className="mt-2 text-center text-[11px] text-[var(--text-muted)]">
          Enter to send · Shift+Enter for a new line · Generations use your fal account credit
        </p>
      </div>
    </div>
  );
}
