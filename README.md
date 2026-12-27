# GoStudio Agent

An image-first AI creative agent web app built with **Next.js 16 (App Router)**, **TypeScript**, **Tailwind CSS**, and the **fal Agent SDK (`@fal-ai/client@1.11.0-alpha.4`)**. Users describe images in natural language, choose their image shape and approved model, attach reference images or URLs, answer clarifying questions or approve plans inline, track generation progress and real session spend, and return to past sessions and generated images.

- **Live app:** [gostudio-creative-agent-beta.vercel.app](https://gostudio-creative-agent-beta.vercel.app) *(protected by a reviewer login gate — login ID and password are shared in the submission email)*
- **One-page write-up:** [WRITEUP.md](./WRITEUP.md)

---

## Version 1 — Shipped Now (Image Creation & Editing)

- **End-to-end streaming chat thread:** Streams atomic `AgentResponseView` snapshots via `agent.responses.create()` + `agent.responses.stream()` over SSE, with starter prompts for first-time users.
- **Scoped 6-model selector (image-only V1):** Routes text-to-image requests via `generation_settings_overrides.preferredModels["text-to-image"]` and image edits to the chosen edit model, strictly allowlisted on the server with plain-English cues:
  - **Create:** `fal-ai/flux/schnell` *(default, fast · low cost)*, `fal-ai/flux/dev`, `google/nano-banana-2.1`, `openai/gpt-image-2`
  - **Edit** *(used automatically when attaching or referencing an image)*: `google/nano-banana-2.1/edit` *(default)*, `openai/gpt-image-2/edit`
- **Image shape (aspect ratio) selector:** Plain-label options (`Auto`, `1:1 · Square`, `16:9 · Wide`, `9:16 · Tall`, `4:3 · Classic`, `3:4 · Portrait`) mapped to `generation_settings_overrides.preferences.aspect_ratio` so users stop regenerating wrong-shaped images.
- **Live session spend pill:** Shows real image count and USD cost for the current thread using `agent.conversations.generationSummary()`, with a clickable per-model breakdown and automatic retry while latest pricing settles.
- **Live progress, agent activity & cancel:** Renders `fal.operation` progress cards (shimmer/percentage states), a collapsible timeline of visible tool/reasoning activity, and a **Stop** button wired to `agent.responses.cancel()`.
- **Rich image cards with zero-reupload iteration:** Click-to-expand lightbox + download, automatic refresh for expired signed URLs via `agent.artifacts.retrieve()`, and one-click **Use as reference** powered by `fal.input_artifact`.
- **Interactive questions & approvals:** Sets `on_ambiguity: "ask"`, renders inline controls for `clarification` (option selectors + free text) and `approval` (`approve` / `reject`) via `agent.responses.answer()`, handles `pending_submission` retries, and exposes an opt-in **Ask first** toggle (`reviewBeforeGenerating`) with an inline helper note while enabled.
- **Upload reference images or URLs:** Drag-and-drop or file picker uploads go through `/api/upload` using `fal.storage.upload()` (15 MB cap, PNG/JPEG/WebP/GIF validation); public `http(s)` image URLs attach directly as `input_image`.
- **Conversation history & refresh recovery:** Sidebar to start, list, rename, delete, and reopen threads (`agent.conversations`). Stores the active conversation ID in `?c=<id>` and local thread metadata in `localStorage` so reloading mid-generation reopens the thread and reconnects to the live stream.
- **Optional reviewer login gate:** Setting `APP_LOGIN_ID` and `APP_LOGIN_PASSWORD` protects all pages and API routes (except `/login`, `/api/auth/*`, and `/api/health`) with an HMAC-SHA256 signed `HttpOnly` session cookie verified in `src/proxy.ts`, Server Components, and every route handler.
- **Graceful error handling:** Translates missing keys, `401`/`402`/`403` (including `Account is locked` at zero credits), `404`/`429`, protocol errors, and stream drops into clear banners with retry and preserved drafts.

## Version 2 — What Comes Next (Prioritized)

1. **Video generation & inline editing:** Excluded from V1 because the assignment key is image-only; `MediaCard` and `Lightbox` already include video playback scaffolding so video can ship cleanly once enabled.
2. **Multi-user authentication & per-user database:** Upgrades V1's single reviewer login + `localStorage` thread index into full accounts with cross-device sync and per-user quotas.
3. **Pre-run cost estimates & budget caps:** Shows estimated spend *before* generating on higher-priced models and enforces optional per-session limits on top of V1's live spend tracker.
4. **Saved skills (one-click reusable recipes):** Turns repeatable creative workflows (e.g., studio hero → lifestyle background → social crop) into one-click templates.
5. **OpenUI structured forms:** Upgrades multi-question creative briefs and approval steps from simple inline cards into richer dynamic forms.
6. **Audio & 3D generation players:** Adds dedicated waveform players and interactive 3D viewers for full multi-modal campaigns.

---

## Prerequisites

- **Node.js `22.22+`** (required by the fal Agent SDK alpha; tested on Node `24.14.1`)
- **npm**
- A **fal.ai** API key with Agent access (`FAL_KEY`)

## Environment Variables

| Variable | Required | Description |
| --- | --- | --- |
| `FAL_KEY` | Yes | Server-side fal API key with Agent access. Never exposed to the browser. |
| `APP_LOGIN_ID` | Recommended (hosted) | Login ID for the private reviewer sign-in gate. |
| `APP_LOGIN_PASSWORD` | Recommended (hosted) | Password for the private reviewer sign-in gate. |
| `AUTH_SECRET` | Optional | Random 32+ char hex secret for signing session cookies. Derived deterministically if omitted. |

> When both `APP_LOGIN_ID` and `APP_LOGIN_PASSWORD` are unset (for quick local runs), the login gate stays disabled. When both are set (recommended for any hosted link), every page and API route requires sign-in.

## Setup & Run Locally

```bash
# 1. Install dependencies
npm install

# 2. Copy the environment template
cp .env.example .env.local
# Windows PowerShell: Copy-Item .env.example .env.local

# 3. Fill in FAL_KEY (and optionally APP_LOGIN_ID / APP_LOGIN_PASSWORD / AUTH_SECRET)

# 4. Start the development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

> **SDK & auth notes from live testing:**
> - `package.json` pins `@fal-ai/client` strictly to `1.11.0-alpha.4` because the `agent` client module (`src/agent/`) is present there and omitted from `1.11.0-alpha.5`, `1.11.0-alpha.6`, and `1.11.0` stable at the time of building.
> - On `fal.ai/dashboard/keys`, the UI does not expose a separate `AGENT` preset radio button; an `API` key returned `403: This API key requires the AGENT preset permissions`, and accounts at `$0.00` balance return `403: Account is locked`.

### Useful Scripts

```bash
npm run typecheck   # TypeScript strict check
npm run lint        # ESLint check
npm run build       # Production build
npm start           # Run production build locally
```

## Access & Deployment Notes

- **Live link:** [https://gostudio-creative-agent-beta.vercel.app](https://gostudio-creative-agent-beta.vercel.app)
- **Reviewer login:** Opens directly to the app's `/login` page (no Vercel SSO gate). Use the login ID and password shared in the submission email.
- **Deploying your own copy on Vercel:** Import the repository, set `FAL_KEY`, `APP_LOGIN_ID`, `APP_LOGIN_PASSWORD`, and `AUTH_SECRET` in Project Settings → Environment Variables, and deploy. No database is required for V1.
- **Privacy & key hygiene:** Because V1 indexes only conversation IDs created in the reviewer's browser (`localStorage`), it does not expose global `agent.conversations.list()` history. `FAL_KEY` is read strictly inside server route handlers.

## Project Structure

```text
src/
├── proxy.ts                               # Next.js 16 optimistic auth redirect/401 guard
├── app/
│   ├── login/page.tsx                     # Reviewer sign-in page
│   ├── page.tsx                           # Authenticated studio entry (server guard)
│   ├── globals.css                        # Dark studio theme tokens & animations
│   ├── layout.tsx                         # App metadata & shell
│   └── api/
│       ├── health/route.ts                # Boolean FAL_KEY configuration check
│       ├── auth/login/route.ts            # Constant-time credential verify + HttpOnly cookie
│       ├── auth/logout/route.ts           # Clears session cookie
│       ├── chat/route.ts                  # Creates response (allowlisted models + ratio) + SSE
│       ├── upload/route.ts                # Validates & uploads images via fal.storage
│       ├── artifacts/[id]/route.ts        # Refreshes expiring artifact URLs
│       ├── conversations/[id]/
│       │   ├── route.ts                   # Hydrates history, renames, deletes threads
│       │   └── summary/route.ts           # Fetches real per-thread spend from fal
│       └── responses/[id]/
│           ├── stream/route.ts            # Reconnects SSE stream for active runs
│           ├── answer/route.ts            # Submits clarification/approval + resumes stream
│           └── cancel/route.ts            # Cancels an in-flight agent run
├── components/
│   ├── StudioApp.tsx                      # Top-level state, SSE, prefs, spend, URL recovery
│   ├── SpendBadge.tsx                     # Live header spend pill + per-model breakdown
│   ├── LoginForm.tsx                      # Dark studio login form
│   ├── Sidebar.tsx                        # Session list, rename/delete, sign out
│   ├── EmptyState.tsx                     # First-run welcome & image starter prompts
│   ├── ThreadView.tsx                     # Messages, plans, errors, smart auto-scroll
│   ├── MediaCard.tsx                      # Image cards, download, artifact refresh
│   ├── Lightbox.tsx                       # Full-screen media preview modal
│   ├── OperationCard.tsx                  # Live generation progress card
│   ├── ActivityDrawer.tsx                 # Collapsible tool/reasoning step timeline
│   ├── InputRequestCard.tsx               # Inline clarification & approval controls
│   └── Composer.tsx                       # Prompt, upload, URL, ratio, model picker, Ask first
└── lib/
    ├── models.ts                          # Strict 6-model allowlist & aspect ratio options
    ├── types.ts                           # Shared client/UI types
    ├── thread.ts                          # Duplicate-free snapshot/history projection
    ├── storage.ts                         # Safe localStorage helpers
    ├── sse.ts                             # Incremental SSE stream reader
    ├── utils.ts                           # Formatting & URL/MIME helpers
    └── server/
        ├── auth.ts                        # HMAC session signing & timingSafeEqual verification
        └── fal.ts                         # Server-only fal client, errors, SSE helper
```
