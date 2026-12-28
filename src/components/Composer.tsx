"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowUp,
  Check,
  Film,
  ImageIcon,
  Link2,
  Loader2,
  Paperclip,
  Ratio,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import {
  ASPECT_RATIO_OPTIONS,
  getAspectRatioShortLabel,
  getImageEditModelLabel,
  getTextToImageModelLabel,
  IMAGE_EDIT_MODELS,
  TEXT_TO_IMAGE_MODELS,
  type AspectRatioValue,
  type ImageEditModelId,
  type TextToImageModelId,
} from "@/lib/models";
import type { AttachmentDraft, PublicError } from "@/lib/types";
import { cn, inferMimeFromUrl, isValidHttpUrl, isVideoMimeOrUrl } from "@/lib/utils";

interface ComposerProps {
  prompt: string;
  onPromptChange: (value: string) => void;
  attachments: AttachmentDraft[];
  onAddAttachment: (attachment: AttachmentDraft) => void;
  onRemoveAttachment: (id: string) => void;
  imageModel: TextToImageModelId;
  editModel: ImageEditModelId;
  aspectRatio: AspectRatioValue;
  onImageModelChange: (id: TextToImageModelId) => void;
  onEditModelChange: (id: ImageEditModelId) => void;
  onAspectRatioChange: (value: AspectRatioValue) => void;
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
  imageModel,
  editModel,
  aspectRatio,
  onImageModelChange,
  onEditModelChange,
  onAspectRatioChange,
  reviewBeforeGenerating,
  onToggleReview,
  isBusy,
  isCancelling,
  onSubmit,
  onCancel,
  onError,
}: ComposerProps) {
  const router = useRouter();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isUploading, setIsUploading] = useState(false);
  const [urlPopoverOpen, setUrlPopoverOpen] = useState(false);
  const [modelPopoverOpen, setModelPopoverOpen] = useState(false);
  const [ratioPopoverOpen, setRatioPopoverOpen] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const [urlError, setUrlError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const hasReferences = attachments.length > 0;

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

      if (response.status === 401) {
        router.replace("/login");
        router.refresh();
        return;
      }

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
        kind: "image_url",
        url: body.url,
        label: body.fileName || file.name,
        mimeType: body.mimeType || file.type,
        source: "upload",
      });
    } catch (error) {
      onError({
        message: error instanceof Error ? error.message : "Failed to upload image.",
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
      setUrlError("Enter a valid public http:// or https:// image URL.");
      return;
    }

    const mimeType = inferMimeFromUrl(cleaned);
    if (isVideoMimeOrUrl(mimeType, cleaned)) {
      setUrlError("Version 1 supports image URLs only. Video support is planned for Version 2.");
      return;
    }

    let label = "Image URL";
    try {
      const seg = new URL(cleaned).pathname.split("/").filter(Boolean).pop();
      if (seg) label = decodeURIComponent(seg).slice(0, 28);
    } catch {
      // Keep generic label.
    }

    onAddAttachment({
      id: crypto.randomUUID(),
      kind: "image_url",
      url: cleaned,
      label,
      mimeType,
      source: "url",
    });

    setUrlInput("");
    setUrlError(null);
    setUrlPopoverOpen(false);
  };

  const closeOtherPopovers = (keep: "url" | "model" | "ratio") => {
    if (keep !== "url") setUrlPopoverOpen(false);
    if (keep !== "model") setModelPopoverOpen(false);
    if (keep !== "ratio") setRatioPopoverOpen(false);
  };

  const canSend = prompt.trim().length > 0 && !isUploading && !isBusy;
  const activeModelBadge = hasReferences
    ? getImageEditModelLabel(editModel)
    : getTextToImageModelLabel(imageModel);
  const ratioShortLabel = getAspectRatioShortLabel(aspectRatio);

  return (
    <div className="shrink-0 border-t border-[var(--border)] bg-[var(--bg)]/95 px-4 pb-3 pt-2.5 backdrop-blur">
      <div className="relative mx-auto w-full max-w-3xl">
        {ratioPopoverOpen && (
          <div className="absolute bottom-full left-0 right-0 z-20 mb-2 max-h-[60dvh] overflow-y-auto rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] p-3.5 shadow-2xl">
            <div className="flex items-center justify-between gap-2 pb-2.5">
              <div>
                <p className="text-xs font-semibold text-zinc-100">Image shape</p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Pick the aspect ratio before generating so you don&apos;t waste credits
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRatioPopoverOpen(false)}
                className="rounded p-1 text-[var(--text-muted)] hover:bg-white/10 hover:text-white"
                aria-label="Close aspect ratio picker"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid gap-1.5 sm:grid-cols-3">
              {ASPECT_RATIO_OPTIONS.map((option) => {
                const active = option.id === aspectRatio;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => {
                      onAspectRatioChange(option.id);
                      setRatioPopoverOpen(false);
                    }}
                    className={cn(
                      "flex items-start justify-between gap-2 rounded-xl border px-3 py-2 text-left transition",
                      active
                        ? "border-zinc-100 bg-zinc-100/10 text-white"
                        : "border-[var(--border)] bg-[var(--bg)]/60 text-zinc-200 hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)]",
                    )}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium">{option.label}</p>
                      <p className="truncate text-[10px] text-[var(--text-muted)]">
                        {option.useCase}
                      </p>
                    </div>
                    {active && <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {modelPopoverOpen && (
          <div className="absolute bottom-full left-0 right-0 z-20 mb-2 max-h-[60dvh] overflow-y-auto rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] p-3.5 shadow-2xl">
            <div className="flex items-center justify-between gap-2 pb-2.5">
              <div>
                <p className="text-xs font-semibold text-zinc-100">Model preferences</p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Image-only V1 · 6 approved models
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModelPopoverOpen(false)}
                className="rounded p-1 text-[var(--text-muted)] hover:bg-white/10 hover:text-white"
                aria-label="Close model picker"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <p className="mb-1.5 text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  Create (from text)
                </p>
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {TEXT_TO_IMAGE_MODELS.map((model) => {
                    const active = model.id === imageModel;
                    return (
                      <button
                        key={model.id}
                        type="button"
                        onClick={() => onImageModelChange(model.id)}
                        className={cn(
                          "flex items-start justify-between gap-2 rounded-xl border px-3 py-2 text-left transition",
                          active
                            ? "border-zinc-100 bg-zinc-100/10 text-white"
                            : "border-[var(--border)] bg-[var(--bg)]/60 text-zinc-200 hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)]",
                        )}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium">{model.label}</p>
                          <p className="truncate text-[10px] text-[var(--text-muted)]">
                            {model.summary}
                          </p>
                        </div>
                        {active && <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  Edit (with a photo)
                </p>
                <p className="mb-1.5 mt-0.5 text-[11px] text-[var(--text-muted)]">
                  Used automatically when you attach or reference an image.
                </p>
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {IMAGE_EDIT_MODELS.map((model) => {
                    const active = model.id === editModel;
                    return (
                      <button
                        key={model.id}
                        type="button"
                        onClick={() => onEditModelChange(model.id)}
                        className={cn(
                          "flex items-start justify-between gap-2 rounded-xl border px-3 py-2 text-left transition",
                          active
                            ? "border-zinc-100 bg-zinc-100/10 text-white"
                            : "border-[var(--border)] bg-[var(--bg)]/60 text-zinc-200 hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)]",
                        )}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium">{model.label}</p>
                          <p className="truncate text-[10px] text-[var(--text-muted)]">
                            {model.summary}
                          </p>
                        </div>
                        {active && <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {urlPopoverOpen && (
          <form
            onSubmit={handleAddUrl}
            className="absolute bottom-full left-0 right-0 z-20 mb-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] p-3 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2 pb-2">
              <span className="text-xs font-medium text-zinc-200">Attach public image URL</span>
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
                  setUrlInput(event.target.value);
                  setUrlError(null);
                }}
                placeholder="https://example.com/product.png"
                className="min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs text-zinc-100 placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-xl bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-white"
              >
                Attach
              </button>
            </div>
            {urlError && <p className="mt-1.5 text-xs text-rose-300">{urlError}</p>}
          </form>
        )}

        {reviewBeforeGenerating && (
          <div className="mb-2 flex items-center gap-2 rounded-xl border border-amber-400/25 bg-amber-400/[0.06] px-3 py-1 text-[11px] text-amber-200">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-amber-300" />
            <span>The agent will ask your approval before generating an image.</span>
          </div>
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
              Drop an image to attach as reference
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
            placeholder="Describe an image to create, or ask to edit your reference…"
            className="block max-h-[180px] w-full resize-none bg-transparent px-4 py-3.5 text-sm leading-relaxed text-zinc-100 placeholder:text-[var(--text-muted)] focus:outline-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 pb-2.5">
            <div className="flex flex-wrap items-center gap-1">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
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
                title="Upload your own image to edit or use as inspiration (max 15 MB)"
              >
                <Paperclip className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Upload</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  closeOtherPopovers("url");
                  setUrlPopoverOpen((prev) => !prev);
                }}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs transition hover:bg-[var(--surface-hover)] hover:text-zinc-100",
                  urlPopoverOpen
                    ? "bg-[var(--surface-elevated)] text-zinc-100"
                    : "text-[var(--text-secondary)]",
                )}
                title="Paste a public image URL"
              >
                <Link2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">URL</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  closeOtherPopovers("ratio");
                  setRatioPopoverOpen((prev) => !prev);
                }}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition",
                  ratioPopoverOpen || aspectRatio !== "auto"
                    ? "border-[var(--border-strong)] bg-[var(--surface-elevated)] text-zinc-100"
                    : "border-transparent text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-zinc-100",
                )}
                title="Pick the image shape (aspect ratio)"
              >
                <Ratio className="h-3.5 w-3.5" />
                <span>{ratioShortLabel}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  closeOtherPopovers("model");
                  setModelPopoverOpen((prev) => !prev);
                }}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition",
                  modelPopoverOpen
                    ? "border-[var(--border-strong)] bg-[var(--surface-elevated)] text-zinc-100"
                    : "border-transparent text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-zinc-100",
                )}
                title="Choose which image creation or editing model to use"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span className="max-w-[130px] truncate">{activeModelBadge}</span>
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
                title="Pause and ask for your approval before generating an image"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Ask first</span>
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
          Enter to send · Shift+Enter for a new line · Image-only Version 1 (video in V2)
        </p>
      </div>
    </div>
  );
}
