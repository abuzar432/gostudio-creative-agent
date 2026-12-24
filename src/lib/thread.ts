import type {
  AgentArtifact,
  AgentConversationItem,
  AgentInputContent,
  AgentInputRequest,
  AgentMessage,
  AgentOperation,
  AgentPlanBlock,
  AgentResponseView,
  ArtifactMediaInfo,
  AttachmentDraft,
  ThreadEntry,
} from "./types";
import { isImageMimeOrUrl, isVideoMimeOrUrl } from "./utils";

/**
 * Extracts normalized input content parts from either a string prompt
 * or the structured single-message array form accepted by the SDK.
 */
export function normalizeUserInput(
  input: string | [{ role: "user"; content: AgentInputContent[] }],
): { text: string; contents: AgentInputContent[] } {
  if (typeof input === "string") {
    return {
      text: input,
      contents: [{ type: "input_text", text: input }],
    };
  }
  const contents = input[0]?.content ?? [];
  const text = contents
    .filter((part): part is { type: "input_text"; text: string } => part.type === "input_text")
    .map((part) => part.text)
    .join("\n")
    .trim();
  return { text, contents };
}

/**
 * Builds the best display URL + media kind from an AgentArtifact.
 */
export function extractArtifactMedia(artifact: AgentArtifact): ArtifactMediaInfo {
  const files = artifact.files ?? [];
  // Prefer primary/output files if the server provides roles; fall back to first file.
  const preferred =
    files.find((file) => /output|primary|result|final|media/i.test(file.role)) ??
    files[0];

  const url = preferred?.url ?? null;
  const mimeType = preferred?.mime_type ?? null;
  const expiresAt = preferred?.url_expires_at ?? null;

  let mediaType: ArtifactMediaInfo["mediaType"] = "file";
  if (artifact.media_type === "image" || isImageMimeOrUrl(mimeType, url)) {
    mediaType = "image";
  } else if (artifact.media_type === "video" || isVideoMimeOrUrl(mimeType, url)) {
    mediaType = "video";
  } else if (artifact.media_type === "audio" || mimeType?.startsWith("audio/")) {
    mediaType = "audio";
  } else if (artifact.media_type === "3d") {
    mediaType = "3d";
  }

  return {
    id: artifact.id,
    url,
    mimeType,
    mediaType,
    expiresAt,
  };
}

export function isPlanBlock(block: { kind: string }): block is AgentPlanBlock {
  return block.kind === "plan";
}

function upsertById<T extends { id: string }>(list: T[], item: T): void {
  const index = list.findIndex((existing) => existing.id === item.id);
  if (index >= 0) {
    list[index] = item;
  } else {
    list.push(item);
  }
}

function createAssistantEntry(responseId: string): Extract<ThreadEntry, { kind: "assistant" }> {
  return {
    key: `assistant-${responseId}`,
    kind: "assistant",
    responseId,
    status: null,
    phase: null,
    messages: [],
    operations: [],
    artifacts: [],
    inputRequests: [],
    activities: [],
    error: null,
    pendingSubmission: null,
    finalArtifactIds: [],
    isLive: false,
  };
}

function applyOutputItem(
  entry: Extract<ThreadEntry, { kind: "assistant" }>,
  item: AgentMessage | AgentOperation | AgentArtifact | AgentInputRequest,
): void {
  switch (item.type) {
    case "message":
      upsertById(entry.messages, item);
      break;
    case "fal.operation":
      upsertById(entry.operations, item);
      break;
    case "fal.artifact":
      upsertById(entry.artifacts, item);
      break;
    case "fal.input_request":
      upsertById(entry.inputRequests, item);
      break;
  }
}

function applyResponseSnapshot(
  entry: Extract<ThreadEntry, { kind: "assistant" }>,
  response: AgentResponseView,
  isLive: boolean,
): void {
  entry.responseId = response.id;
  entry.status = response.status;
  entry.phase = response.fal.phase;
  entry.error = response.error;
  entry.pendingSubmission = response.fal.pending_submission ?? null;
  entry.finalArtifactIds = response.fal.final_artifact_ids ?? [];
  entry.activities = response.fal.activities ?? [];
  entry.isLive = isLive;

  // Replace output collections atomically because SDK stream events emit full snapshots.
  entry.messages = [];
  entry.operations = [];
  entry.artifacts = [];
  entry.inputRequests = [];
  for (const item of response.output) {
    applyOutputItem(entry, item);
  }
}

export function isResponseActive(response: AgentResponseView | null | undefined): boolean {
  if (!response) return false;
  return response.fal.phase === "queued" || response.fal.phase === "running" || response.fal.phase === "cancelling";
}

export function isResponseAwaitingInput(
  response: AgentResponseView | null | undefined,
): boolean {
  if (!response) return false;
  return response.fal.phase === "waiting_for_input" && response.pending_inputs.length > 0;
}

/**
 * Turns authoritative conversation history items + any live/optimistic state
 * into a flat, duplicate-free list of thread entries for rendering.
 */
export function buildThreadEntries(params: {
  items: AgentConversationItem[];
  liveResponses: Record<string, AgentResponseView>;
  artifactOverrides: Record<string, AgentArtifact>;
  optimisticUserMessage?: { prompt: string; attachments: AttachmentDraft[] } | null;
  activeResponseId?: string | null;
}): ThreadEntry[] {
  const { items, liveResponses, artifactOverrides, optimisticUserMessage, activeResponseId } =
    params;

  const entries: ThreadEntry[] = [];
  const assistantByResponseId = new Map<string, Extract<ThreadEntry, { kind: "assistant" }>>();
  const answeredRequestIds = new Set<string>();

  for (const item of items) {
    if (item.type === "input") {
      const normalized = normalizeUserInput(item.input);
      entries.push({
        key: `input-${item.id}`,
        kind: "user",
        text: normalized.text,
        contents: normalized.contents,
      });
      continue;
    }

    if (item.type === "answer") {
      answeredRequestIds.add(item.input_request_id);
      entries.push({
        key: `answer-${item.id}`,
        kind: "answer",
        inputRequestId: item.input_request_id,
        answer: item.answer,
      });
      continue;
    }

    const responseKey = item.response_id ?? `item-${item.id}`;
    let assistant = assistantByResponseId.get(responseKey);
    if (!assistant) {
      assistant = createAssistantEntry(responseKey);
      assistantByResponseId.set(responseKey, assistant);
      entries.push(assistant);
    }
    applyOutputItem(assistant, item.item);
  }

  // Merge live response snapshots (replace existing entries atomically, or append new ones).
  for (const response of Object.values(liveResponses)) {
    let assistant = assistantByResponseId.get(response.id);
    const isLive = response.id === activeResponseId && isResponseActive(response);
    if (!assistant) {
      assistant = createAssistantEntry(response.id);
      assistantByResponseId.set(response.id, assistant);
      entries.push(assistant);
    }
    applyResponseSnapshot(assistant, response, isLive);
  }

  // Append an optimistic user bubble before the server echoes the accepted turn back.
  if (optimisticUserMessage) {
    const contents: AgentInputContent[] = [
      { type: "input_text", text: optimisticUserMessage.prompt },
      ...optimisticUserMessage.attachments.map<AgentInputContent>((attachment) => {
        if (attachment.kind === "image_url") {
          return { type: "input_image", image_url: attachment.url };
        }
        if (attachment.kind === "file_url") {
          return {
            type: "input_file",
            file_url: attachment.url,
            ...(attachment.mimeType ? { mime_type: attachment.mimeType } : {}),
          };
        }
        return {
          type: "fal.input_artifact",
          artifact_id: attachment.artifactId,
          revision: 1,
        };
      }),
    ];

    let lastAssistantIndex = -1;
    for (let i = entries.length - 1; i >= 0; i -= 1) {
      const entry = entries[i];
      if (entry.kind === "assistant" && entry.responseId === activeResponseId) {
        lastAssistantIndex = i;
        break;
      }
    }

    const optimisticEntry: ThreadEntry = {
      key: "optimistic-user",
      kind: "user",
      text: optimisticUserMessage.prompt,
      contents,
      optimistic: true,
    };

    if (lastAssistantIndex >= 0) {
      entries.splice(lastAssistantIndex, 0, optimisticEntry);
    } else {
      entries.push(optimisticEntry);
    }
  }

  // Apply refreshed artifact URLs and mark answered requests cleanly.
  for (const entry of entries) {
    if (entry.kind !== "assistant") continue;
    if (entry.artifacts.length > 0) {
      entry.artifacts = entry.artifacts.map(
        (artifact) => artifactOverrides[artifact.id] ?? artifact,
      );
    }
    if (entry.inputRequests.length > 0) {
      entry.inputRequests = entry.inputRequests.map((req) =>
        answeredRequestIds.has(req.id) && req.status === "pending"
          ? { ...req, status: "answered" }
          : req,
      );
    }
  }

  return entries;
}
