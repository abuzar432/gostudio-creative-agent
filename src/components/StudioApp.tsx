"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, PanelLeft, Plus } from "lucide-react";
import type {
  AgentAnswer,
  AgentArtifact,
  AgentConversation,
  AgentConversationItem,
  AgentInputContent,
  AgentResponseView,
  AttachmentDraft,
  GenerationSummaryView,
  PublicError,
  SseEvent,
  ThreadSummary,
} from "@/lib/types";
import {
  buildThreadEntries,
  extractArtifactMedia,
  isResponseActive,
  isResponseAwaitingInput,
} from "@/lib/thread";
import {
  DEFAULT_ASPECT_RATIO,
  DEFAULT_IMAGE_EDIT_MODEL,
  DEFAULT_TEXT_TO_IMAGE_MODEL,
  type AspectRatioValue,
  type ImageEditModelId,
  type TextToImageModelId,
} from "@/lib/models";
import {
  loadModelPreferences,
  loadReviewPreference,
  loadThreads,
  removeThread,
  saveModelPreferences,
  saveReviewPreference,
  upsertThread,
} from "@/lib/storage";
import { consumeSseStream, readJsonError } from "@/lib/sse";
import { deriveConversationTitle } from "@/lib/utils";
import { Composer } from "./Composer";
import { EmptyState } from "./EmptyState";
import { Lightbox } from "./Lightbox";
import { Sidebar } from "./Sidebar";
import { SpendBadge } from "./SpendBadge";
import { ThreadView } from "./ThreadView";

interface LastAttempt {
  prompt: string;
  attachments: AttachmentDraft[];
  conversationId: string | null;
}

function attachmentsToInputContent(
  prompt: string,
  attachments: AttachmentDraft[],
): string | [{ role: "user"; content: AgentInputContent[] }] {
  if (attachments.length === 0) return prompt;
  const content: AgentInputContent[] = [{ type: "input_text", text: prompt }];
  for (const attachment of attachments) {
    if (attachment.kind === "image_url") {
      content.push({ type: "input_image", image_url: attachment.url });
    } else if (attachment.kind === "file_url") {
      content.push({
        type: "input_file",
        file_url: attachment.url,
        ...(attachment.mimeType ? { mime_type: attachment.mimeType } : {}),
      });
    } else {
      content.push({
        type: "fal.input_artifact",
        artifact_id: attachment.artifactId,
        revision: 1,
      });
    }
  }
  return [{ role: "user", content }];
}

export function StudioApp({ authEnabled = false }: { authEnabled?: boolean }) {
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [configured, setConfigured] = useState<boolean | null>(null);

  const [threads, setThreads] = useState<ThreadSummary[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [items, setItems] = useState<AgentConversationItem[]>([]);
  const [liveResponses, setLiveResponses] = useState<Record<string, AgentResponseView>>({});
  const [artifactOverrides, setArtifactOverrides] = useState<Record<string, AgentArtifact>>({});
  const [activeResponseId, setActiveResponseId] = useState<string | null>(null);

  const [prompt, setPrompt] = useState("");
  const [attachments, setAttachments] = useState<AttachmentDraft[]>([]);
  const [imageModel, setImageModel] = useState<TextToImageModelId>(DEFAULT_TEXT_TO_IMAGE_MODEL);
  const [editModel, setEditModel] = useState<ImageEditModelId>(DEFAULT_IMAGE_EDIT_MODEL);
  const [aspectRatio, setAspectRatio] = useState<AspectRatioValue>(DEFAULT_ASPECT_RATIO);
  const [reviewBeforeGenerating, setReviewBeforeGenerating] = useState(false);
  const [threadSummary, setThreadSummary] = useState<GenerationSummaryView | null>(null);

  const [isLoadingThread, setIsLoadingThread] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isSubmittingAnswer, setIsSubmittingAnswer] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [optimisticTurn, setOptimisticTurn] = useState<{
    prompt: string;
    attachments: AttachmentDraft[];
  } | null>(null);
  const [streamError, setStreamError] = useState<PublicError | null>(null);
  const [lastAttempt, setLastAttempt] = useState<LastAttempt | null>(null);
  const [lightboxArtifact, setLightboxArtifact] = useState<AgentArtifact | null>(null);

  const redirectToLogin = useCallback(() => {
    router.replace("/login");
    router.refresh();
  }, [router]);

  const abortRef = useRef<AbortController | null>(null);
  const activeThreadIdRef = useRef<string | null>(null);
  const summaryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearSummaryTimer = useCallback(() => {
    if (summaryTimerRef.current) {
      clearTimeout(summaryTimerRef.current);
      summaryTimerRef.current = null;
    }
  }, []);

  const fetchThreadSummary = useCallback(
    async (conversationId: string) => {
      clearSummaryTimer();

      const load = async (allowRetry: boolean) => {
        try {
          const res = await fetch(
            `/api/conversations/${encodeURIComponent(conversationId)}/summary`,
            { cache: "no-store" },
          );
          if (!res.ok) return;
          const data = (await res.json()) as { summary?: GenerationSummaryView };
          if (activeThreadIdRef.current !== conversationId || !data.summary) return;
          setThreadSummary(data.summary);

          // Retry once after 6s when fal reports the latest generation cost is still settling.
          const stillSettling =
            Boolean(data.summary.pricingSettling) ||
            (data.summary.totalCount > 0 && data.summary.unpricedRequestCount > 0);
          if (allowRetry && stillSettling) {
            summaryTimerRef.current = setTimeout(() => {
              if (activeThreadIdRef.current === conversationId) {
                void load(false);
              }
            }, 6000);
          }
        } catch {
          // Spend display is informative only; swallow network errors quietly.
        }
      };

      await load(true);
    },
    [clearSummaryTimer],
  );

  const syncConversationUrl = useCallback((conversationId: string | null) => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (conversationId) {
      url.searchParams.set("c", conversationId);
    } else {
      url.searchParams.delete("c");
    }
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }, []);

  useEffect(() => {
    activeThreadIdRef.current = activeThreadId;
  }, [activeThreadId]);

  const stopLocalObservation = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
  }, []);

  const applySseEvent = useCallback(
    (
      event: SseEvent,
      meta: { fallbackTitle?: string; turnContext?: { prompt: string; attachments: AttachmentDraft[] } },
    ) => {
      if (event.type === "error") {
        setStreamError(event.error);
        setIsStreaming(false);
        return;
      }

      const response = event.response;
      const conversationId = response.fal.conversation_id;

      setLiveResponses((prev) => ({ ...prev, [response.id]: response }));

      if (event.type === "accepted") {
        setActiveThreadId(conversationId);
        activeThreadIdRef.current = conversationId;
        setActiveResponseId(response.id);
        syncConversationUrl(conversationId);

        if (meta.turnContext) {
          const syntheticInput: AgentConversationItem = {
            id: `local-${response.id}`,
            response_id: response.id,
            sequence_number: Date.now(),
            type: "input",
            input: attachmentsToInputContent(
              meta.turnContext.prompt,
              meta.turnContext.attachments,
            ),
          };
          setItems((prev) => {
            if (prev.some((item) => item.id === syntheticInput.id)) return prev;
            return [...prev, syntheticInput];
          });
          setOptimisticTurn(null);
        }

        const stillRunning = isResponseActive(response);
        setThreads((prev) =>
          upsertThread(prev, {
            id: conversationId,
            title: meta.fallbackTitle,
            updatedAt: Date.now(),
            activeResponseId: stillRunning ? response.id : null,
          }),
        );
        return;
      }

      if (event.type === "snapshot") {
        const stillRunning = isResponseActive(response);
        setActiveResponseId(stillRunning || isResponseAwaitingInput(response) ? response.id : null);
        if (!stillRunning) {
          setThreads((prev) =>
            upsertThread(prev, {
              id: conversationId,
              updatedAt: Date.now(),
              activeResponseId: null,
            }),
          );
        }
        return;
      }

      if (event.type === "done") {
        setIsStreaming(false);
        setIsCancelling(false);
        setOptimisticTurn(null);
        const stillAwaiting = isResponseAwaitingInput(response);
        setActiveResponseId(stillAwaiting ? response.id : null);
        setThreads((prev) =>
          upsertThread(prev, {
            id: conversationId,
            updatedAt: Date.now(),
            activeResponseId: null,
          }),
        );
        void fetchThreadSummary(conversationId);
      }
    },
    [fetchThreadSummary, syncConversationUrl],
  );

  const reconnectStream = useCallback(
    async (responseId: string) => {
      stopLocalObservation();
      const controller = new AbortController();
      abortRef.current = controller;
      setIsStreaming(true);
      setActiveResponseId(responseId);

      try {
        const res = await fetch(`/api/responses/${encodeURIComponent(responseId)}/stream`, {
          method: "GET",
          signal: controller.signal,
        });

        if (res.status === 401) {
          redirectToLogin();
          return;
        }
        if (!res.ok) {
          setStreamError(await readJsonError(res));
          setIsStreaming(false);
          return;
        }

        await consumeSseStream(
          res,
          (event) => applySseEvent(event, {}),
          controller.signal,
        );
      } catch (error) {
        if (!controller.signal.aborted) {
          setStreamError({
            message:
              error instanceof Error ? error.message : "Lost connection while streaming.",
            code: "STREAM_ERROR",
            status: 0,
            retryable: true,
          });
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setIsStreaming(false);
      }
    },
    [applySseEvent, redirectToLogin, stopLocalObservation],
  );

  const handleSelectThread = useCallback(
    async (threadId: string) => {
      stopLocalObservation();
      clearSummaryTimer();
      setThreadSummary(null);
      setActiveThreadId(threadId);
      activeThreadIdRef.current = threadId;
      syncConversationUrl(threadId);
      setItems([]);
      setLiveResponses({});
      setArtifactOverrides({});
      setOptimisticTurn(null);
      setStreamError(null);
      setActiveResponseId(null);
      setIsLoadingThread(true);

      try {
        const res = await fetch(`/api/conversations/${encodeURIComponent(threadId)}`, {
          cache: "no-store",
        });
        if (res.status === 401) {
          redirectToLogin();
          return;
        }
        if (!res.ok) {
          const err = await readJsonError(res);
          setStreamError(err);
          setThreads((prev) => upsertThread(prev, { id: threadId, activeResponseId: null }));
          return;
        }

        const data = (await res.json()) as {
          conversation: AgentConversation;
          items: AgentConversationItem[];
          activeResponses: AgentResponseView[];
        };

        if (activeThreadIdRef.current !== threadId) return;

        setItems(data.items ?? []);
        const snapshotMap: Record<string, AgentResponseView> = {};
        let resumeId: string | null = null;

        for (const response of data.activeResponses ?? []) {
          snapshotMap[response.id] = response;
          if (isResponseActive(response)) {
            resumeId = response.id;
          } else if (isResponseAwaitingInput(response) && !resumeId) {
            resumeId = response.id;
          }
        }
        setLiveResponses(snapshotMap);

        if (data.conversation.title) {
          setThreads((prev) =>
            upsertThread(prev, {
              id: threadId,
              title: data.conversation.title ?? undefined,
              activeResponseId: resumeId && isResponseActive(snapshotMap[resumeId]) ? resumeId : null,
            }),
          );
        } else {
          setThreads((prev) =>
            upsertThread(prev, {
              id: threadId,
              activeResponseId: resumeId && isResponseActive(snapshotMap[resumeId]) ? resumeId : null,
            }),
          );
        }

        if (resumeId && isResponseActive(snapshotMap[resumeId])) {
          void reconnectStream(resumeId);
        } else if (resumeId) {
          setActiveResponseId(resumeId);
        }
        void fetchThreadSummary(threadId);
      } catch (error) {
        setStreamError({
          message:
            error instanceof Error ? error.message : "Failed to load conversation history.",
          code: "LOAD_ERROR",
          status: 0,
          retryable: true,
        });
      } finally {
        if (activeThreadIdRef.current === threadId) {
          setIsLoadingThread(false);
        }
      }
    },
    [clearSummaryTimer, fetchThreadSummary, reconnectStream, redirectToLogin, stopLocalObservation, syncConversationUrl],
  );

  const handleNewChat = useCallback(() => {
    stopLocalObservation();
    clearSummaryTimer();
    setThreadSummary(null);
    setActiveThreadId(null);
    activeThreadIdRef.current = null;
    syncConversationUrl(null);
    setItems([]);
    setLiveResponses({});
    setArtifactOverrides({});
    setActiveResponseId(null);
    setOptimisticTurn(null);
    setStreamError(null);
    setLastAttempt(null);
    setAttachments([]);
    setPrompt("");
  }, [clearSummaryTimer, stopLocalObservation, syncConversationUrl]);

  // Hydrate browser-only state, check server configuration, and reopen ?c=<id> on mount.
  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      const savedThreads = loadThreads();
      const savedReview = loadReviewPreference();
      const savedModels = loadModelPreferences();
      if (!cancelled) {
        setThreads(savedThreads);
        setReviewBeforeGenerating(savedReview);
        setImageModel(savedModels.imageModel);
        setEditModel(savedModels.editModel);
        setAspectRatio(savedModels.aspectRatio);
        if (window.innerWidth < 768) {
          setSidebarOpen(false);
        }
      }

      let isConfigured = false;
      try {
        const res = await fetch("/api/health", { cache: "no-store" });
        const data = (await res.json()) as { configured?: boolean };
        isConfigured = Boolean(data.configured);
      } catch {
        isConfigured = false;
      }

      if (cancelled) return;
      setConfigured(isConfigured);

      const initialConversationId = new URLSearchParams(window.location.search).get("c");
      if (initialConversationId && isConfigured) {
        void handleSelectThread(initialConversationId);
      }
    };

    void init();
    return () => {
      cancelled = true;
      abortRef.current?.abort();
      clearSummaryTimer();
    };
  }, [clearSummaryTimer, handleSelectThread]);

  const sendPrompt = useCallback(
    async (
      text: string,
      draftAttachments: AttachmentDraft[],
      targetConversationId: string | null,
    ) => {
      const cleaned = text.trim();
      if (!cleaned || isStreaming) return;

      stopLocalObservation();
      setStreamError(null);
      setPrompt("");
      setAttachments([]);
      setOptimisticTurn({ prompt: cleaned, attachments: draftAttachments });
      setLastAttempt({
        prompt: cleaned,
        attachments: draftAttachments,
        conversationId: targetConversationId,
      });

      const controller = new AbortController();
      abortRef.current = controller;
      setIsStreaming(true);

      const fallbackTitle = targetConversationId ? undefined : deriveConversationTitle(cleaned);

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            ...(targetConversationId ? { conversationId: targetConversationId } : {}),
            prompt: cleaned,
            attachments: draftAttachments.map((attachment) => {
              if (attachment.kind === "artifact") {
                return { kind: "artifact", artifactId: attachment.artifactId };
              }
              return {
                kind: attachment.kind,
                url: attachment.url,
                ...(attachment.mimeType ? { mimeType: attachment.mimeType } : {}),
              };
            }),
            imageModel,
            editModel,
            aspectRatio,
            reviewBeforeGenerating,
            idempotencyKey: crypto.randomUUID(),
          }),
        });

        if (res.status === 401) {
          redirectToLogin();
          return;
        }
        if (!res.ok) {
          const err = await readJsonError(res);
          setStreamError(err);
          setOptimisticTurn(null);
          // Restore the draft so the user never loses their prompt or uploads.
          setPrompt(cleaned);
          setAttachments(draftAttachments);
          setIsStreaming(false);
          return;
        }

        await consumeSseStream(
          res,
          (event) =>
            applySseEvent(event, {
              fallbackTitle,
              turnContext: { prompt: cleaned, attachments: draftAttachments },
            }),
          controller.signal,
        );
      } catch (error) {
        if (!controller.signal.aborted) {
          setStreamError({
            message:
              error instanceof Error
                ? error.message
                : "Connection interrupted while waiting for the agent.",
            code: "NETWORK_ERROR",
            status: 0,
            retryable: true,
          });
          setOptimisticTurn(null);
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setIsStreaming(false);
      }
    },
    [
      applySseEvent,
      aspectRatio,
      editModel,
      imageModel,
      isStreaming,
      redirectToLogin,
      reviewBeforeGenerating,
      stopLocalObservation,
    ],
  );

  const handleSubmit = useCallback(() => {
    void sendPrompt(prompt, attachments, activeThreadId);
  }, [activeThreadId, attachments, prompt, sendPrompt]);

  const handleStarterSelect = useCallback(
    (starterPrompt: string) => {
      if (configured) {
        void sendPrompt(starterPrompt, [], null);
      } else {
        setPrompt(starterPrompt);
      }
    },
    [configured, sendPrompt],
  );

  const handleSubmitAnswer = useCallback(
    async (responseId: string, inputRequestId: string, answer: AgentAnswer) => {
      stopLocalObservation();
      setStreamError(null);
      setIsSubmittingAnswer(true);
      setIsStreaming(true);

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const res = await fetch(`/api/responses/${encodeURIComponent(responseId)}/answer`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            inputRequestId,
            answer,
            idempotencyKey: crypto.randomUUID(),
          }),
        });

        if (res.status === 401) {
          redirectToLogin();
          return;
        }
        if (!res.ok) {
          setStreamError(await readJsonError(res));
          setIsStreaming(false);
          return;
        }

        const syntheticAnswer: AgentConversationItem = {
          id: `local-answer-${inputRequestId}-${Date.now()}`,
          response_id: responseId,
          sequence_number: Date.now(),
          type: "answer",
          input_request_id: inputRequestId,
          answer,
        };
        setItems((prev) => [...prev, syntheticAnswer]);

        await consumeSseStream(
          res,
          (event) => applySseEvent(event, {}),
          controller.signal,
        );
      } catch (error) {
        if (!controller.signal.aborted) {
          setStreamError({
            message:
              error instanceof Error ? error.message : "Failed to submit your answer.",
            code: "ANSWER_ERROR",
            status: 0,
            retryable: true,
          });
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setIsSubmittingAnswer(false);
        setIsStreaming(false);
      }
    },
    [applySseEvent, redirectToLogin, stopLocalObservation],
  );

  const handleCancel = useCallback(async () => {
    if (!activeResponseId || isCancelling) return;
    setIsCancelling(true);
    try {
      const res = await fetch(`/api/responses/${encodeURIComponent(activeResponseId)}/cancel`, {
        method: "POST",
      });
      if (!res.ok) {
        setStreamError(await readJsonError(res));
        return;
      }
      const data = (await res.json()) as { response?: AgentResponseView };
      if (data.response) {
        const response = data.response;
        setLiveResponses((prev) => ({ ...prev, [response.id]: response }));
        if (!isResponseActive(response)) {
          stopLocalObservation();
          setActiveResponseId(null);
          setThreads((prev) =>
            upsertThread(prev, {
              id: response.fal.conversation_id,
              activeResponseId: null,
            }),
          );
        }
      }
    } catch (error) {
      setStreamError({
        message: error instanceof Error ? error.message : "Failed to cancel run.",
        code: "CANCEL_ERROR",
        status: 0,
        retryable: true,
      });
    } finally {
      setIsCancelling(false);
    }
  }, [activeResponseId, isCancelling, stopLocalObservation]);

  const handleRefreshArtifact = useCallback(async (artifactId: string) => {
    try {
      const res = await fetch(`/api/artifacts/${encodeURIComponent(artifactId)}`, {
        cache: "no-store",
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { artifact?: AgentArtifact };
      if (!data.artifact) return null;
      const artifact = data.artifact;
      setArtifactOverrides((prev) => ({ ...prev, [artifact.id]: artifact }));
      return artifact;
    } catch {
      return null;
    }
  }, []);

  const handleUseAsReference = useCallback((artifact: AgentArtifact) => {
    const media = extractArtifactMedia(artifact);
    setAttachments((prev) => {
      if (prev.some((item) => item.kind === "artifact" && item.artifactId === artifact.id)) {
        return prev;
      }
      return [
        ...prev,
        {
          id: crypto.randomUUID(),
          kind: "artifact",
          artifactId: artifact.id,
          previewUrl: media.url ?? undefined,
          mediaType:
            media.mediaType === "video" ||
            media.mediaType === "image" ||
            media.mediaType === "audio" ||
            media.mediaType === "3d"
              ? media.mediaType
              : undefined,
          label: `Ref · ${artifact.id.slice(0, 8)}`,
          source: "artifact",
        },
      ];
    });
  }, []);

  const handleRenameThread = useCallback(async (id: string, title: string) => {
    setThreads((prev) => upsertThread(prev, { id, title }));
    try {
      await fetch(`/api/conversations/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      });
    } catch {
      // Local title remains updated; remote sync is best-effort.
    }
  }, []);

  const handleDeleteThread = useCallback(
    async (id: string) => {
      setThreads((prev) => removeThread(prev, id));
      if (activeThreadIdRef.current === id) {
        handleNewChat();
      }
      try {
        await fetch(`/api/conversations/${encodeURIComponent(id)}`, {
          method: "DELETE",
        });
      } catch {
        // Ignore remote deletion failures after removing locally.
      }
    },
    [handleNewChat],
  );

  const handleToggleReview = useCallback(() => {
    setReviewBeforeGenerating((prev) => {
      const next = !prev;
      saveReviewPreference(next);
      return next;
    });
  }, []);

  const handleImageModelChange = useCallback((next: TextToImageModelId) => {
    setImageModel(next);
    saveModelPreferences({ imageModel: next });
  }, []);

  const handleEditModelChange = useCallback((next: ImageEditModelId) => {
    setEditModel(next);
    saveModelPreferences({ editModel: next });
  }, []);

  const handleAspectRatioChange = useCallback((next: AspectRatioValue) => {
    setAspectRatio(next);
    saveModelPreferences({ aspectRatio: next });
  }, []);

  const handleSignOut = useCallback(async () => {
    stopLocalObservation();
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    redirectToLogin();
  }, [redirectToLogin, stopLocalObservation]);

  const entries = useMemo(
    () =>
      buildThreadEntries({
        items,
        liveResponses,
        artifactOverrides,
        optimisticUserMessage: optimisticTurn,
        activeResponseId,
      }),
    [activeResponseId, artifactOverrides, items, liveResponses, optimisticTurn],
  );

  const activeThreadTitle = threads.find((thread) => thread.id === activeThreadId)?.title;
  const isBusy = isStreaming || (activeResponseId ? isResponseActive(liveResponses[activeResponseId]) : false);

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[var(--bg)] text-[var(--text)]">
      <Sidebar
        threads={threads}
        activeThreadId={activeThreadId}
        open={sidebarOpen}
        authEnabled={authEnabled}
        onCloseMobile={() => setSidebarOpen(false)}
        onNewChat={handleNewChat}
        onSelectThread={(id) => void handleSelectThread(id)}
        onRenameThread={(id, title) => void handleRenameThread(id, title)}
        onDeleteThread={(id) => void handleDeleteThread(id)}
        onSignOut={() => void handleSignOut()}
      />

      <main className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--border)] px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSidebarOpen((prev) => !prev)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] transition hover:bg-[var(--surface-elevated)] hover:text-zinc-100"
              aria-label="Toggle sidebar"
            >
              <PanelLeft className="h-4 w-4" />
            </button>
            <h2 className="truncate text-sm font-medium text-zinc-100">
              {activeThreadTitle ?? "New creative session"}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <SpendBadge summary={threadSummary} />
            {configured === true && (
              <span className="hidden items-center gap-1.5 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300 sm:inline-flex">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Agent connected
              </span>
            )}
            <button
              type="button"
              onClick={handleNewChat}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-[var(--surface-elevated)] md:hidden"
            >
              <Plus className="h-3.5 w-3.5" />
              New
            </button>
          </div>
        </header>

        {configured === false && (
          <div className="border-b border-amber-400/25 bg-amber-400/[0.08] px-4 py-2.5">
            <div className="mx-auto flex max-w-3xl items-center gap-2.5 text-xs text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
              <p className="leading-relaxed">
                <strong className="font-semibold text-amber-100">FAL_KEY is not set.</strong>{" "}
                Copy <code className="rounded bg-black/30 px-1 py-0.5 font-mono">.env.example</code>{" "}
                to <code className="rounded bg-black/30 px-1 py-0.5 font-mono">.env.local</code>,
                add a fal API key with the <strong>AGENT</strong> permission preset, and restart the
                server.
              </p>
            </div>
          </div>
        )}

        {entries.length === 0 && !isLoadingThread ? (
          <EmptyState configured={configured} onSelectPrompt={handleStarterSelect} />
        ) : (
          <ThreadView
            entries={entries}
            isLoadingThread={isLoadingThread}
            isSubmittingAnswer={isSubmittingAnswer}
            streamError={streamError}
            onRetryLastPrompt={
              lastAttempt
                ? () =>
                    void sendPrompt(
                      lastAttempt.prompt,
                      lastAttempt.attachments,
                      lastAttempt.conversationId,
                    )
                : null
            }
            onExpandArtifact={setLightboxArtifact}
            onUseAsReference={handleUseAsReference}
            onRefreshArtifact={handleRefreshArtifact}
            onSubmitAnswer={handleSubmitAnswer}
          />
        )}

        <Composer
          prompt={prompt}
          onPromptChange={setPrompt}
          attachments={attachments}
          onAddAttachment={(attachment) =>
            setAttachments((prev) => [...prev.slice(0, 7), attachment])
          }
          onRemoveAttachment={(id) =>
            setAttachments((prev) => prev.filter((item) => item.id !== id))
          }
          imageModel={imageModel}
          editModel={editModel}
          aspectRatio={aspectRatio}
          onImageModelChange={handleImageModelChange}
          onEditModelChange={handleEditModelChange}
          onAspectRatioChange={handleAspectRatioChange}
          reviewBeforeGenerating={reviewBeforeGenerating}
          onToggleReview={handleToggleReview}
          isBusy={isBusy}
          isCancelling={isCancelling}
          onSubmit={handleSubmit}
          onCancel={() => void handleCancel()}
          onError={setStreamError}
        />
      </main>

      <Lightbox
        artifact={lightboxArtifact}
        onClose={() => setLightboxArtifact(null)}
        onUseAsReference={handleUseAsReference}
      />
    </div>
  );
}
