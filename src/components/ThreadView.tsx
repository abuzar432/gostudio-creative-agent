"use client";

import { useEffect, useRef } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Film,
  ImageIcon,
  ListChecks,
  Loader2,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import type {
  AgentAnswer,
  AgentArtifact,
  AgentInputContent,
  AgentMessage,
  AgentPlanBlock,
  PublicError,
  ThreadEntry,
} from "@/lib/types";
import { isPlanBlock } from "@/lib/thread";
import { cn } from "@/lib/utils";
import { ActivityDrawer } from "./ActivityDrawer";
import { InputRequestCard } from "./InputRequestCard";
import { MediaCard } from "./MediaCard";
import { OperationCard } from "./OperationCard";

interface ThreadViewProps {
  entries: ThreadEntry[];
  isLoadingThread: boolean;
  isSubmittingAnswer: boolean;
  streamError: PublicError | null;
  onRetryLastPrompt: (() => void) | null;
  onExpandArtifact: (artifact: AgentArtifact) => void;
  onUseAsReference: (artifact: AgentArtifact) => void;
  onRefreshArtifact: (artifactId: string) => Promise<AgentArtifact | null>;
  onSubmitAnswer: (
    responseId: string,
    inputRequestId: string,
    answer: AgentAnswer,
  ) => Promise<void>;
}

/** Minimal safe inline formatter (**bold** and `code`) without raw HTML injection. */
function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={index} className="font-semibold text-zinc-50">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={index}
          className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[12px] text-zinc-100"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

function FormattedText({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/);
  return (
    <div className="space-y-2.5 text-sm leading-relaxed text-zinc-200">
      {blocks.map((block, index) => {
        const lines = block.split("\n").filter((line) => line.trim().length > 0);
        const isBulletList = lines.length > 0 && lines.every((line) => /^[-*]\s+/.test(line.trim()));

        if (isBulletList) {
          return (
            <ul key={index} className="list-disc space-y-1 pl-5">
              {lines.map((line, lineIndex) => (
                <li key={lineIndex}>{renderInline(line.trim().replace(/^[-*]\s+/, ""))}</li>
              ))}
            </ul>
          );
        }

        return (
          <p key={index} className="whitespace-pre-wrap">
            {renderInline(block)}
          </p>
        );
      })}
    </div>
  );
}

function PlanBlockCard({ block }: { block: AgentPlanBlock }) {
  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
      <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-zinc-400">
        <ListChecks className="h-3.5 w-3.5" />
        <span>{block.data.title ?? "Creative plan"}</span>
      </div>
      <ol className="mt-3 space-y-2">
        {block.data.steps.map((step, index) => (
          <li key={step.id} className="flex items-start gap-2.5 text-xs">
            <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface-elevated)] font-mono text-[10px] text-zinc-300">
              {index + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-medium text-zinc-100">{step.label}</p>
              {step.detail && (
                <p className="mt-0.5 leading-relaxed text-[var(--text-muted)]">{step.detail}</p>
              )}
              {step.endpoint_id && (
                <span className="mt-1 inline-block rounded bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                  {step.endpoint_id}
                </span>
              )}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function AssistantMessageView({ message }: { message: AgentMessage }) {
  return (
    <div className="space-y-3">
      {message.content.map((part, index) => {
        if (part.type === "output_text") {
          if (!part.text.trim()) return null;
          return <FormattedText key={index} text={part.text} />;
        }
        if (isPlanBlock(part)) {
          return <PlanBlockCard key={part.id} block={part} />;
        }
        return (
          <div
            key={part.id}
            className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]"
          >
            {part.fallback_text}
          </div>
        );
      })}
    </div>
  );
}

function UserAttachmentStrip({ contents }: { contents: AgentInputContent[] }) {
  const attachments = contents.filter((part) => part.type !== "input_text");
  if (attachments.length === 0) return null;

  return (
    <div className="mb-2 flex flex-wrap justify-end gap-2">
      {attachments.map((part, index) => {
        if (part.type === "input_image") {
          return (
            <a
              key={index}
              href={part.image_url}
              target="_blank"
              rel="noreferrer"
              className="group relative block h-20 w-20 overflow-hidden rounded-xl border border-[var(--border-strong)] bg-black"
              title="Open attached image"
            >
              <img
                src={part.image_url}
                alt="Attached reference"
                className="h-full w-full object-cover transition group-hover:scale-105"
              />
            </a>
          );
        }

        if (part.type === "input_file") {
          const isVideo = part.mime_type?.startsWith("video/");
          return (
            <a
              key={index}
              href={part.file_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-3 py-2 text-xs text-zinc-200 transition hover:bg-[var(--surface-hover)]"
            >
              {isVideo ? <Film className="h-3.5 w-3.5" /> : <ImageIcon className="h-3.5 w-3.5" />}
              <span className="max-w-[180px] truncate">{isVideo ? "Video reference" : "Media URL"}</span>
              <ExternalLink className="h-3 w-3 text-[var(--text-muted)]" />
            </a>
          );
        }

        if (part.type === "fal.input_artifact") {
          return (
            <span
              key={index}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-2.5 py-1.5 text-xs text-zinc-200"
            >
              <Sparkles className="h-3 w-3 text-zinc-400" />
              Ref · {part.artifact_id.slice(0, 8)}
            </span>
          );
        }

        return null;
      })}
    </div>
  );
}

export function ThreadView({
  entries,
  isLoadingThread,
  isSubmittingAnswer,
  streamError,
  onRetryLastPrompt,
  onExpandArtifact,
  onUseAsReference,
  onRefreshArtifact,
  onSubmitAnswer,
}: ThreadViewProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const stickToBottomRef = useRef(true);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    stickToBottomRef.current = distanceFromBottom < 140;
  };

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !stickToBottomRef.current) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [entries, streamError]);

  if (isLoadingThread) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center">
        <div className="flex items-center gap-2.5 text-sm text-[var(--text-secondary)]">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading conversation…
        </div>
      </div>
    );
  }

  return (
    <div
      ref={scrollRef}
      onScroll={handleScroll}
      className="min-h-0 flex-1 overflow-y-auto scroll-smooth px-4 py-6"
    >
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 pb-8">
        {entries.map((entry) => {
          if (entry.kind === "user") {
            return (
              <div key={entry.key} className="flex flex-col items-end">
                <UserAttachmentStrip contents={entry.contents} />
                {entry.text && (
                  <div
                    className={cn(
                      "max-w-[85%] rounded-2xl rounded-br-sm border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-4 py-2.5 text-sm leading-relaxed text-zinc-100 whitespace-pre-wrap",
                      entry.optimistic && "opacity-90",
                    )}
                  >
                    {entry.text}
                  </div>
                )}
              </div>
            );
          }

          if (entry.kind === "answer") {
            const summary =
              entry.answer.kind === "approval"
                ? entry.answer.decision === "approve"
                  ? "Approved generation"
                  : "Rejected generation"
                : entry.answer.answers
                    .map((item) => item.text?.trim() || `${item.selected_option_ids.length} selected`)
                    .join(" · ");

            return (
              <div key={entry.key} className="flex justify-end">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-xs text-[var(--text-secondary)]">
                  <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                  {summary}
                </span>
              </div>
            );
          }

          const hasRunningOperation = entry.operations.some(
            (op) => op.status === "queued" || op.status === "in_progress",
          );
          const hasContent =
            entry.messages.length > 0 ||
            entry.operations.length > 0 ||
            entry.artifacts.length > 0 ||
            entry.inputRequests.length > 0;

          return (
            <div key={entry.key} className="flex items-start gap-3">
              <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--surface-elevated)] text-zinc-200">
                <Sparkles className="h-3.5 w-3.5" />
              </span>

              <div className="min-w-0 flex-1 space-y-3">
                {entry.activities.length > 0 && (
                  <ActivityDrawer activities={entry.activities} isLive={entry.isLive} />
                )}

                {entry.messages.map((message) => (
                  <AssistantMessageView key={message.id} message={message} />
                ))}

                {entry.operations.length > 0 && (
                  <div className="space-y-2">
                    {entry.operations.map((operation) => (
                      <OperationCard key={operation.id} operation={operation} />
                    ))}
                  </div>
                )}

                {entry.artifacts.length > 0 && (
                  <div
                    className={cn(
                      "grid gap-3",
                      entry.artifacts.length > 1 ? "sm:grid-cols-2" : "max-w-[460px] grid-cols-1",
                    )}
                  >
                    {entry.artifacts.map((artifact) => (
                      <MediaCard
                        key={artifact.id}
                        artifact={artifact}
                        isFinal={entry.finalArtifactIds.includes(artifact.id)}
                        onExpand={onExpandArtifact}
                        onUseAsReference={onUseAsReference}
                        onRefreshArtifact={onRefreshArtifact}
                      />
                    ))}
                  </div>
                )}

                {entry.inputRequests.map((inputRequest) => (
                  <InputRequestCard
                    key={inputRequest.id}
                    request={inputRequest}
                    responseId={entry.responseId}
                    isSubmitting={isSubmittingAnswer}
                    needsRetry={
                      entry.pendingSubmission?.input_request_id === inputRequest.id &&
                      entry.pendingSubmission.action === "retry_input"
                    }
                    onSubmitAnswer={onSubmitAnswer}
                  />
                ))}

                {entry.isLive && !hasRunningOperation && entry.phase !== "waiting_for_input" && (
                  <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
                    <span className="animate-pulse-soft">
                      {entry.phase === "cancelling"
                        ? "Cancelling run…"
                        : entry.phase === "queued"
                          ? "Queued…"
                          : hasContent
                            ? "Working on your request…"
                            : "Thinking…"}
                    </span>
                  </div>
                )}

                {entry.status === "cancelled" && !entry.isLive && (
                  <p className="text-xs text-[var(--text-muted)]">Generation cancelled.</p>
                )}

                {entry.error && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                    <div className="min-w-0">
                      <p className="font-medium text-rose-100">Something went wrong</p>
                      <p className="mt-0.5 leading-relaxed">{entry.error.message}</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {streamError && (
          <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            <div className="flex min-w-0 items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <div className="min-w-0">
                <p className="font-medium text-rose-100">{streamError.code}</p>
                <p className="mt-0.5 leading-relaxed">{streamError.message}</p>
              </div>
            </div>
            {streamError.retryable && onRetryLastPrompt && (
              <button
                type="button"
                onClick={onRetryLastPrompt}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-rose-400/30 bg-rose-500/15 px-3 py-1.5 text-xs font-medium text-rose-100 transition hover:bg-rose-500/25"
              >
                <RotateCcw className="h-3 w-3" />
                Retry
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
