"use client";

import { Clapperboard, ImagePlus, Layers, Sparkles } from "lucide-react";

interface StarterPrompt {
  title: string;
  description: string;
  prompt: string;
  icon: typeof Sparkles;
}

const STARTER_PROMPTS: StarterPrompt[] = [
  {
    title: "Studio product photo",
    description: "Clean lighting and tactile texture on warm stone",
    prompt:
      "Create a minimalist studio product photo of a matte cobalt ceramic pour-over mug on travertine stone with soft morning window shadows.",
    icon: ImagePlus,
  },
  {
    title: "Short cinematic video",
    description: "Text-to-video motion shot ready for social",
    prompt:
      "Generate a 5-second cinematic close-up video of rain droplets rolling down a neon-lit café window in Indiranagar at dusk, shallow depth of field.",
    icon: Clapperboard,
  },
  {
    title: "Plan a mini campaign",
    description: "Let the agent clarify style and build step by step",
    prompt:
      "Help me create a visual launch concept for a specialty cold-brew coffee can. Ask me any quick questions you need before generating the hero shot.",
    icon: Layers,
  },
  {
    title: "Editorial fashion still",
    description: "Bold art direction with crisp portrait framing",
    prompt:
      "Create a high-contrast editorial portrait of a street-style jacket in brushed aluminum tones against concrete brutalist architecture, shot on 50mm film.",
    icon: Sparkles,
  },
];

interface EmptyStateProps {
  configured: boolean | null;
  onSelectPrompt: (prompt: string) => void;
}

export function EmptyState({ configured, onSelectPrompt }: EmptyStateProps) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-4 py-12">
      <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] text-zinc-100 shadow-sm">
        <Sparkles className="h-5 w-5" />
      </div>

      <h1 className="mt-5 text-center text-2xl font-semibold tracking-tight text-zinc-50 sm:text-3xl">
        What do you want to create?
      </h1>
      <p className="mt-2.5 max-w-lg text-center text-sm leading-relaxed text-[var(--text-secondary)]">
        Describe an image or video, or attach a reference photo, video, or URL. I&apos;ll ask
        if anything is unclear, run generation tasks, and keep your iterations in one thread.
      </p>

      <div className="mt-8 grid w-full gap-3 sm:grid-cols-2">
        {STARTER_PROMPTS.map((starter) => {
          const Icon = starter.icon;
          return (
            <button
              key={starter.title}
              type="button"
              onClick={() => onSelectPrompt(starter.prompt)}
              className="group flex flex-col items-start rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-left transition hover:border-[var(--border-strong)] hover:bg-[var(--surface-elevated)]"
            >
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg)] text-zinc-300 transition group-hover:text-white">
                <Icon className="h-4 w-4" />
              </span>
              <span className="mt-3 text-sm font-medium text-zinc-100">{starter.title}</span>
              <span className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                {starter.description}
              </span>
            </button>
          );
        })}
      </div>

      {configured === false && (
        <p className="mt-6 text-center text-xs text-amber-300/90">
          Add <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono">FAL_KEY</code> to{" "}
          <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono">.env.local</code> to run
          live generations. Clicking a starter above will prefill the prompt box.
        </p>
      )}
    </div>
  );
}
