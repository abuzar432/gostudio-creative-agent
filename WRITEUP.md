# GoStudio Agent — One-Page Product Engineering Write-Up

## 1. User Problems I Focused On

Thin chat wrappers over image/video APIs fail real users in four predictable ways:

1. **Cold-start hesitation:** First-time users land on an empty prompt box and do not know what phrasing or media inputs work well.
2. **Dead air and lost jobs:** Media generation takes tens of seconds. Without live progress, step visibility, cancellation, and refresh recovery, users assume the app froze and spam retries (wasting credits).
3. **Credit anxiety on ambiguous prompts:** Users dislike spending generation credits on the wrong aspect ratio or art direction when a quick clarifying question or approval step could have aligned the brief first.
4. **High-friction iteration:** Downloading an output just to re-upload it for *"make the lighting warmer"* or *"animate this frame"* breaks creative flow.

## 2. Version 1 — What I Built and Why

Every V1 feature maps directly to one of those four problems and is powered by the **fal Agent SDK (`@fal-ai/client@1.11.0-alpha.4`)**:

- **First-run studio & streaming chat:** Starter prompt cards explain capabilities immediately; `agent.responses.create()` + `agent.responses.stream()` stream full snapshots over SSE so replies appear in real time.
- **Live progress, activity & cancel:** `fal.operation` items render as progress cards with shimmer/percentage states; `response.fal.activities` renders as a collapsible tool/reasoning timeline; **Stop** calls `agent.responses.cancel()`.
- **Media cards & one-click iteration:** Images open in a lightbox with download, videos play inline, expired signed URLs auto-refresh via `agent.artifacts.retrieve()`, and **Use as reference** attaches any generated asset via `fal.input_artifact` without re-uploading.
- **Clarification & approval loop:** Sets `on_ambiguity: "ask"` and renders inline controls for `clarification` (single/multi-select options + free text) and `approval` (`approve` / `reject`), plus an opt-in **Confirm first** toggle (`reviewBeforeGenerating`). Handles `pending_submission` retry state if an answer saves while execution stalls.
- **Reference uploads & URLs:** Local image/video files (up to 25 MB, MIME-checked) upload server-side via `fal.storage.upload()` so `FAL_KEY` never leaves the server. Public URLs attach directly as `input_image` / `input_file`.
- **History & refresh recovery:** Conversation history loads via `agent.conversations.retrieve()` and `items.list()`. Storing `?c=<conversationId>` in the URL lets a browser reload mid-generation reopen the thread and reconnect to `GET /api/responses/[id]/stream`.
- **Graceful errors:** Missing `FAL_KEY`, `401`/`402`/`403` (including `Account is locked` at zero credits), `404`/`429`, stream drops, and upload errors render clear recovery banners and preserve the user's draft prompt and attachments.

## 3. Version 2 — What I Left Out (Prioritized)

1. **User authentication & per-user database** — Needed for public multi-tenant isolation and cross-device sync; cut in V1 so evaluators can open and use the app immediately with zero setup or login friction.
2. **Explicit image/video model selector** — Gives power users deterministic speed, style, and cost control once the agent's automatic routing isn't enough.
3. **Saved skills (one-click recipes)** — Lets returning creators run multi-step workflows (product shot → lifestyle → 5s reel) in a single click.
4. **OpenUI structured forms** — Replaces simple inline cards with richer dynamic forms for complex creative briefs and approvals.
5. **Audio & 3D generation players** — Adds native waveform players and 3D viewers for multi-modal campaigns (V1 shows a clean download/refresh fallback card for non-image/video artifacts).
6. **Cost estimate & usage ledger** — Surfaces per-thread spend via `agent.conversations.generationSummary()` and pre-run estimates to reduce billing surprises.

## 4. Key Trade-Offs

- **No database for V1:** fal already persists conversations, responses, and artifacts. Indexing only that browser's created conversation IDs in `localStorage` avoids global `agent.conversations.list()` leakage on a shared unauthenticated demo while keeping local setup to a single `FAL_KEY` variable. Trade-off: sessions don't roam across devices until V2 auth + DB.
- **Opt-in `reviewBeforeGenerating`:** The SDK notes unavailable generation-setting controls can return `403` depending on account access. Leaving it off by default keeps the core flow working for any `AGENT` key while exposing the control as a toggle for accounts that support it.
- **Explainability over abstractions:** Minimal dependencies (`@fal-ai/client`, `lucide-react`, `zod`, Next.js/Tailwind), no global state library, no raw HTML markdown renderer, and small single-purpose files so every line is easy to trace and defend in review.

## 5. What I Learned

- **Pin alpha SDKs explicitly and read the installed `.d.ts` files:** `@fal-ai/client@1.11.0-alpha.4` includes `src/agent/`, whereas later releases (`1.11.0-alpha.5`, `1.11.0-alpha.6`, and `1.11.0` stable) omitted it at the time of building. Using `^1.11.0` silently broke the agent surface until I inspected the installed declaration files and pinned `1.11.0-alpha.4` exactly.
- **Snapshot streaming beats delta appending:** Every event from `agent.responses.stream()` is an atomic `AgentResponseView` snapshot. Replacing response state by ID (and deduplicating artifacts/operations) eliminates duplicate cards and race conditions on reconnect.
- **Decouple stream abort from job cancellation:** Closing the SSE body does not cancel the remote fal run. Embracing that separation enabled clean refresh recovery while keeping cancellation an explicit user action.
- **Handle signed-URL expiry and retry states early:** Generated media URLs carry expiration timestamps, and answers can land in `pending_submission` (`retry_input`). Building targeted recovery for both keeps long-running creative threads trustworthy.
- **Dashboard presets vs. Agent SDK auth:** Testing live showed `fal.ai/dashboard/keys` does not list a standalone `AGENT` preset radio button (an `API` key returned `403: requires the AGENT preset permissions`, while `Full access` passed the gate), and a `$0.00` account returns `403: Account is locked` rather than `402`. Surfacing that exact case cleanly prevents confusing setup debugging.
