export interface AllowedModelOption {
  id: string;
  label: string;
  provider: string;
  summary: string;
  kind: "text-to-image" | "image-edit";
}

/**
 * Strict allowlist matching the six models enabled on the assignment key.
 * Video models are intentionally excluded in Version 1.
 */
export const TEXT_TO_IMAGE_MODELS = [
  {
    id: "fal-ai/flux/schnell",
    label: "FLUX.1 [schnell]",
    provider: "Black Forest Labs",
    summary: "Fastest & lowest cost",
    kind: "text-to-image",
  },
  {
    id: "fal-ai/flux/dev",
    label: "FLUX.1 [dev]",
    provider: "Black Forest Labs",
    summary: "Balanced detail & realism",
    kind: "text-to-image",
  },
  {
    id: "google/nano-banana-2.1",
    label: "Nano Banana 2.1",
    provider: "Google",
    summary: "Strong typography & control",
    kind: "text-to-image",
  },
  {
    id: "openai/gpt-image-2",
    label: "GPT Image 2",
    provider: "OpenAI",
    summary: "Strong prompt adherence",
    kind: "text-to-image",
  },
] as const satisfies readonly AllowedModelOption[];

export const IMAGE_EDIT_MODELS = [
  {
    id: "google/nano-banana-2.1/edit",
    label: "Nano Banana 2.1 Edit",
    provider: "Google",
    summary: "Fast reference editing",
    kind: "image-edit",
  },
  {
    id: "openai/gpt-image-2/edit",
    label: "GPT Image 2 Edit",
    provider: "OpenAI",
    summary: "Precise instruction edits",
    kind: "image-edit",
  },
] as const satisfies readonly AllowedModelOption[];

export type TextToImageModelId = (typeof TEXT_TO_IMAGE_MODELS)[number]["id"];
export type ImageEditModelId = (typeof IMAGE_EDIT_MODELS)[number]["id"];

export const DEFAULT_TEXT_TO_IMAGE_MODEL: TextToImageModelId = "fal-ai/flux/schnell";
export const DEFAULT_IMAGE_EDIT_MODEL: ImageEditModelId = "google/nano-banana-2.1/edit";

export const TEXT_TO_IMAGE_MODEL_IDS = [
  "fal-ai/flux/schnell",
  "fal-ai/flux/dev",
  "google/nano-banana-2.1",
  "openai/gpt-image-2",
] as const;

export const IMAGE_EDIT_MODEL_IDS = [
  "google/nano-banana-2.1/edit",
  "openai/gpt-image-2/edit",
] as const;

export function getTextToImageModelLabel(id: string): string {
  return TEXT_TO_IMAGE_MODELS.find((m) => m.id === id)?.label ?? id;
}

export function getImageEditModelLabel(id: string): string {
  return IMAGE_EDIT_MODELS.find((m) => m.id === id)?.label ?? id;
}
