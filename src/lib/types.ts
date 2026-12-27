import type {
  AgentActivity,
  AgentAnswer,
  AgentArtifact,
  AgentConversation,
  AgentConversationItem,
  AgentFailure,
  AgentGenerationSummary,
  AgentInputContent,
  AgentInputRequest,
  AgentMessage,
  AgentOperation,
  AgentPlanBlock,
  AgentResponse,
  AgentResponseView,
} from "@fal-ai/client";

export type {
  AgentActivity,
  AgentAnswer,
  AgentArtifact,
  AgentConversation,
  AgentConversationItem,
  AgentFailure,
  AgentGenerationSummary,
  AgentInputContent,
  AgentInputRequest,
  AgentMessage,
  AgentOperation,
  AgentPlanBlock,
  AgentResponse,
  AgentResponseView,
};

/** Runtime response from generationSummary may include pricingSettling. */
export interface GenerationSummaryView extends AgentGenerationSummary {
  pricingSettling?: boolean;
  costLookupFailed?: boolean;
}

export interface PublicError {
  message: string;
  code: string;
  status: number;
  responseId?: string;
  retryable: boolean;
}

export type AttachmentDraft =
  | {
      id: string;
      kind: "image_url";
      url: string;
      label: string;
      mimeType?: string;
      source: "upload" | "url";
    }
  | {
      id: string;
      kind: "file_url";
      url: string;
      label: string;
      mimeType?: string;
      source: "upload" | "url";
    }
  | {
      id: string;
      kind: "artifact";
      artifactId: string;
      previewUrl?: string;
      mediaType?: "image" | "video" | "audio" | "3d";
      label: string;
      source: "artifact";
    };

export interface ThreadSummary {
  id: string;
  title: string;
  updatedAt: number;
  activeResponseId?: string | null;
}

export type SseEvent =
  | {
      type: "accepted";
      responseId: string;
      conversationId: string;
      response: AgentResponseView;
    }
  | {
      type: "snapshot";
      response: AgentResponseView;
    }
  | {
      type: "done";
      response: AgentResponseView;
    }
  | {
      type: "error";
      error: PublicError;
    };

export type ThreadEntry =
  | {
      key: string;
      kind: "user";
      text: string;
      contents: AgentInputContent[];
      optimistic?: boolean;
    }
  | {
      key: string;
      kind: "answer";
      inputRequestId: string;
      answer: AgentAnswer;
    }
  | {
      key: string;
      kind: "assistant";
      responseId: string;
      status: AgentResponse["status"] | null;
      phase: AgentResponse["fal"]["phase"] | null;
      messages: AgentMessage[];
      operations: AgentOperation[];
      artifacts: AgentArtifact[];
      inputRequests: AgentInputRequest[];
      activities: AgentActivity[];
      error: AgentFailure | null;
      pendingSubmission: AgentResponse["fal"]["pending_submission"] | null;
      finalArtifactIds: string[];
      isLive: boolean;
    };

export interface ArtifactMediaInfo {
  id: string;
  url: string | null;
  mimeType: string | null;
  mediaType: "image" | "video" | "audio" | "3d" | "file";
  expiresAt: string | null;
}
