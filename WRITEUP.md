# GoStudio Agent — One-Page Product Engineering Write-Up

## 1. User Problems I Focused On

Thin chat wrappers over image APIs fail real users in four predictable ways:

1. **Cold-start hesitation:** First-time users land on an empty prompt box and do not know what phrasing or reference inputs work well.
2. **Dead air and lost jobs:** Generation takes tens of seconds. Without live progress, step visibility, cancellation, and refresh recovery, users assume the app froze and spam retries (wasting credits).
3. **Credit anxiety on ambiguous prompts:** Users dislike burning credit on the wrong framing or model when a quick clarifying question, approval step, or low-cost model choice could protect their balance first.
4. **High-friction iteration:** Downloading an output just to re-upload it for *"change the ball to cobalt blue"* breaks creative flow.

## 2. Version 1 — What I Built and Why

Every V1 feature maps to those four problems and runs on the **fal Agent SDK (`@fal-ai/client@1.11.0-alpha.4`)**:

- **First-run studio & streaming chat:** Starter prompt cards explain capabilities immediately; `agent.responses.create()` + `agent.responses.stream()` stream full snapshots over SSE.
- **Scoped 6-model picker & image shape (image-only V1):** Matches the assignment key strictly — defaulting to `fal-ai/flux/schnell` (verified live at `$0.003`/image) alongside `fal-ai/flux/dev`, `google/nano-banana-2.1`, and `openai/gpt-image-2` for creation, plus `google/nano-banana-2.1/edit` and `openai/gpt-image-2/edit` for reference editing — paired with plain-label aspect ratio presets (`preferences.aspect_ratio`) so users avoid wasting credits on wrong-shaped outputs.
- **Live session spend pill:** Surfaces actual per-thread image count and USD cost via `agent.conversations.generationSummary()` with a per-model breakdown and auto-retry while pricing settles.
- **Live progress, activity & cancel:** `fal.operation` items render as progress cards with shimmer/percentage states; `response.fal.activities` renders as a collapsible timeline; **Stop** calls `agent.responses.cancel()`.
- **Media cards & one-click iteration:** Images open in a lightbox with download, expired signed URLs refresh via `agent.artifacts.retrieve()`, and **Use as reference** attaches any output via `fal.input_artifact` without re-uploading.
- **Clarification & approval loop:** Sets `on_ambiguity: "ask"` and renders inline controls for `clarification` and `approval` (`agent.responses.answer()`), handles `pending_submission` retries, and exposes an opt-in **Ask first** toggle (`reviewBeforeGenerating`) with a clear inline helper note while enabled.
- **Reference uploads & URLs:** Local image uploads (15 MB cap, PNG/JPEG/WebP/GIF) run server-side via `fal.storage.upload()` so `FAL_KEY` never leaves the server. Public image URLs attach directly as `input_image`.
- **History & refresh recovery:** Loads history via `agent.conversations.retrieve()` and `items.list()`. Storing `?c=<conversationId>` lets a reload mid-generation reopen the thread and reconnect to `GET /api/responses/[id]/stream`.
- **Hosted reviewer login gate:** Optional `APP_LOGIN_ID` + `APP_LOGIN_PASSWORD` protection using an HMAC-SHA256 `HttpOnly` cookie verified across `src/proxy.ts`, Server Components, and every protected API handler so a public live link never exposes limited credits.
- **Graceful errors:** Translates missing keys, `401`/`402`/`403` (including `Account is locked`), `404`/`429`, stream drops, and upload errors into clear banners while preserving the user's draft.

## 3. Version 2 — What I Left Out (Prioritized)

1. **Video generation & editing** — Excluded because the test key is image-only; video player support is already scaffolded in `MediaCard` and `Lightbox` for quick activation later.
2. **Multi-user auth & per-user database** — Upgrades the single reviewer login + `localStorage` thread index into full accounts with cross-device sync and per-user quotas.
3. **Pre-run cost estimates & budget caps** — Surfaces estimated spend *before* running higher-priced models and optional session caps on top of V1's live spend tracker.
4. **Saved skills (one-click recipes)** — Lets returning creators run repeatable workflows in a single click.
5. **OpenUI structured forms** — Replaces plain inline cards with dynamic forms for multi-parameter briefs and approvals.
6. **Audio & 3D generation players** — Adds native waveform players and 3D viewers for multi-modal campaigns.

## 4. Key Trade-Offs

- **No database for V1:** fal persists conversations, responses, and artifacts. Indexing only that browser's created conversation IDs in `localStorage` avoids exposing global `agent.conversations.list()` history on a shared demo while keeping deployment simple (`FAL_KEY` + reviewer login env vars).
- **Defense-in-depth auth without NextAuth overhead:** A small HMAC-SHA256 signed cookie (`node:crypto` `timingSafeEqual`) protects both SSR pages and streaming API routes with zero external services.
- **Explainability over abstractions:** Minimal dependencies (`@fal-ai/client`, `lucide-react`, `zod`, Next.js/Tailwind), no global state library, and small single-purpose modules.

## 5. What I Learned (Real Alpha SDK Findings)

- **Pin alpha SDKs explicitly & inspect `.d.ts` files:** `@fal-ai/client@1.11.0-alpha.4` ships `src/agent/`, whereas `1.11.0-alpha.5`, `alpha.6`, and `1.11.0` stable omitted it at the time of building.
- **Avoid bracketed prompt constraints:** Appending `[Studio constraint: ...]` triggered fal's content screen (`"The content tries to override the assistant's instructions"`). Switching to the official `generation_settings_overrides.preferredModels["text-to-image"]` routed creation directly to `fal-ai/flux/schnell` cleanly (`$0.003` per image), and natural-language edit routing worked cleanly on `google/nano-banana-2.1/edit` via `fal.input_artifact`.
- **Snapshot streaming beats delta appending:** Every `agent.responses.stream()` event is a complete `AgentResponseView` snapshot. Replacing response state by ID prevents duplicate cards on reconnect.
- **Decouple stream abort from job cancellation:** Closing the SSE body does not cancel the remote run, enabling seamless refresh recovery while keeping **Stop** explicit.
- **Handle zero-credit & key-preset quirks clearly:** `fal.ai/dashboard/keys` does not list a standalone `AGENT` radio preset (`API` returns `403: requires the AGENT preset permissions`), and `$0.00` accounts return `403: Account is locked` rather than `402`.
