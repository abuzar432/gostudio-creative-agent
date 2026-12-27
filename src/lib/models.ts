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
    summary: "Fast · low cost",
    kind: "text-to-image",
  },
  {
    id: "fal-ai/flux/dev",
    label: "FLUX.1 [dev]",
    provider: "Black Forest Labs",
    summary: "More detail",
    kind: "text-to-image",
  },
  {
    id: "google/nano-banana-2.1",
    label: "Nano Banana 2.1",
    provider: "Google",
    summary: "Text & layouts",
    kind: "text-to-image",
  },
  {
    id: "openai/gpt-image-2",
    label: "GPT Image 2",
    provider: "OpenAI",
    summary: "Follows complex prompts",
    kind: "text-to-image",
  },
] as const satisfies readonly AllowedModelOption[];

export const IMAGE_EDIT_MODELS = [
  {
    id: "google/nano-banana-2.1/edit",
    label: "Nano Banana 2.1 Edit",
    provider: "Google",
    summary: "Fast photo edits",
    kind: "image-edit",
  },
  {
    id: "openai/gpt-image-2/edit",
    label: "GPT Image 2 Edit",
    provider: "OpenAI",
    summary: "Precise edits",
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

export interface AspectRatioOption {
  id: AspectRatioValue;
  shortLabel: string;
  label: string;
  useCase: string;
}

export const ASPECT_RATIO_VALUES = ["auto", "1:1", "16:9", "9:16", "4:3", "3:4"] as const;
export type AspectRatioValue = (typeof ASPECT_RATIO_VALUES)[number];
export const DEFAULT_ASPECT_RATIO: AspectRatioValue = "auto";

export const ASPECT_RATIO_OPTIONS = [
  {
    id: "auto",
    shortLabel: "Auto",
    label: "Auto",
    useCase: "Let the agent decide",
  },
  {
    id: "1:1",
    shortLabel: "1:1",
    label: "1:1 · Square",
    useCase: "Product cards, posts",
  },
  {
    id: "16:9",
    shortLabel: "16:9",
    label: "16:9 · Wide",
    useCase: "Banners, thumbnails",
  },
  {
    id: "9:16",
    shortLabel: "9:16",
    label: "9:16 · Tall",
    useCase: "Stories, Reels",
  },
  {
    id: "4:3",
    shortLabel: "4:3",
    label: "4:3 · Classic",
    useCase: "Slides, landscape",
  },
  {
    id: "3:4",
    shortLabel: "3:4",
    label: "3:4 · Portrait",
    useCase: "Posters, portraits",
  },
] as const satisfies readonly AspectRatioOption[];

export function getTextToImageModelLabel(id: string): string {
  return TEXT_TO_IMAGE_MODELS.find((m) => m.id === id)?.label ?? id;
}

export function getImageEditModelLabel(id: string): string {
  return IMAGE_EDIT_MODELS.find((m) => m.id === id)?.label ?? id;
}

export function getAspectRatioShortLabel(id: AspectRatioValue): string {
  return ASPECT_RATIO_OPTIONS.find((opt) => opt.id === id)?.shortLabel ?? "Auto";
}
