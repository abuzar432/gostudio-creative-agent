# GoStudio Agent

An AI creative agent web app built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, and the **fal Agent SDK (`@fal-ai/client@1.11.0-alpha.4`)**. Users describe images or videos in natural language, attach reference photos/videos/URLs, answer clarifying questions or approve plans inline, watch generation progress in real time, and return to past sessions and generated media.

---

## Version 1 — Shipped Now

- **End-to-end streaming chat thread:** Streams atomic response snapshots via `agent.responses.create()` + `agent.responses.stream()` over SSE, with one-click starter prompts for first-time users.
- **Live progress, agent activity & cancel:** Renders `fal.operation` progress cards (progress bar, percentage when available, status messages), a collapsible timeline of visible tool/reasoning activity, and a **Stop** button wired to `agent.responses.cancel()`.
- **Rich image & video cards with zero-reupload iteration:** Displays images with click-to-expand lightbox + download, videos in an inline player, auto-refreshes expired signed URLs via `agent.artifacts.retrieve()`, and provides a **Use as reference** button powered by `fal.input_artifact`.
- **Interactive questions & approvals:** Renders inline option selectors and free-text inputs for `clarification` requests and **Approve & generate / Reject** buttons for `approval` requests (`agent.responses.answer()`), including recovery for `pending_submission` retries and an opt-in **Confirm first** composer toggle (`reviewBeforeGenerating`).
- **Upload photos, videos, or URLs:** Local image/video uploads go through a server-side `/api/upload` route using `fal.storage.upload()` (25 MB limit, MIME validation); public `http(s)` URLs attach directly as `input_image` / `input_file`. Drag-and-drop supported.
- **Conversation history & refresh recovery:** Sidebar to start, list, rename, delete, and reopen conversations (`agent.conversations`). Stores the active conversation ID in `?c=<id>` and local thread metadata in `localStorage` so reloading mid-generation reopens the thread and resumes the live stream automatically.
- **Graceful error handling:** Translates missing keys, `401`/`402`/`403`/`404`/`429`, protocol errors, and stream drops into actionable banners with one-click retry and preserved drafts.

## Version 2 — What Comes Next (Prioritized)

1. **User authentication & per-user database:** Essential before opening a public multi-tenant deployment so threads, uploads, and credit quotas stay isolated across users and sync across devices.
2. **Explicit image/video model selector:** Gives power users deterministic control over speed, cost, and style when they already know the exact model they want instead of letting the agent choose.
3. **Saved skills (one-click reusable recipes):** Turns repeatable creative workflows (e.g., product shot → lifestyle scene → 5s social reel) into instant one-click templates.
4. **OpenUI structured forms:** Upgrades multi-question creative briefs and approval steps from simple inline cards into richer dynamic forms.
5. **Audio & 3D generation players:** Adds dedicated waveform players and interactive 3D viewers so full multi-modal campaigns live natively in one thread.
6. **Pre-run cost estimate & usage ledger:** Shows estimated spend before generation and cumulative thread cost using `agent.conversations.generationSummary()` to eliminate billing surprises.

---

## Prerequisites

- **Node.js `22.22+`** (required by the fal Agent SDK alpha; tested on Node `24.14.1`)
- **npm**
- A **fal.ai** account with a small credit balance and an API key created with the **`AGENT`** permission preset

## Environment Variables

| Variable | Required | Description |
| --- | --- | --- |
| `FAL_KEY` | Yes | Server-side fal API key with the **`AGENT`** permission preset. Never exposed to the browser. |

## Setup & Run Locally

```bash
# 1. Install dependencies
npm install

# 2. Create your local environment file
cp .env.example .env.local
# On Windows PowerShell: Copy-Item .env.example .env.local

# 3. Add your fal API key (AGENT preset) to .env.local
# FAL_KEY=your_key_here

# 4. Start the development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

> **Note on SDK version & API keys:**
> - `package.json` pins `@fal-ai/client` strictly to `1.11.0-alpha.4` because the `agent` client module (`src/agent/`) is shipped in that alpha release and is not present in `1.11.0-alpha.5`, `1.11.0-alpha.6`, or `1.11.0` stable at the time of writing.
> - On `fal.ai/dashboard/keys`, the UI currently exposes `API`, `Full access`, and `Custom` (with no separate `AGENT` preset radio button). In testing against the live Agent endpoint, an `API` preset key returned `403: This API key requires the AGENT preset permissions`, while a `Full access` key cleared that check (avoid deploying a `Full access` key publicly without scoping). Accounts at `$0.00` balance return `403: Account is locked` until credits are added.

### Useful Scripts

```bash
npm run typecheck   # TypeScript strict check
npm run lint        # ESLint check
npm run build       # Production build
npm start           # Run production build locally
```

## Access & Deployment Notes

- **No login required:** A reviewer can open the app and start chatting immediately (assuming `FAL_KEY` is configured on the server).
- **Deploying to Vercel:** Import the repository, set `FAL_KEY` in Project Settings → Environment Variables, and deploy. No database or external storage service is required for V1.
- **Privacy trade-off:** Because V1 has no user accounts, the sidebar indexes only conversation IDs created in that browser (`localStorage`) rather than calling `agent.conversations.list()` globally.

## Project Structure

```text
src/
├── app/
│   ├── api/
│   │   ├── health/route.ts                # Checks whether FAL_KEY is configured
│   │   ├── chat/route.ts                  # Creates agent response + streams SSE snapshots
│   │   ├── upload/route.ts                # Validates & uploads local media via fal.storage
│   │   ├── artifacts/[id]/route.ts        # Refreshes expiring artifact URLs
│   │   ├── conversations/[id]/route.ts    # Hydrates history, renames, deletes threads
│   │   └── responses/[id]/
│   │       ├── stream/route.ts            # Reconnects SSE stream for active runs
│   │       ├── answer/route.ts            # Submits clarification/approval + resumes stream
│   │       └── cancel/route.ts            # Cancels an in-flight agent run
│   ├── globals.css                        # Dark studio theme tokens & animations
│   ├── layout.tsx                         # App metadata & shell
│   └── page.tsx                           # Entry page
├── components/
│   ├── StudioApp.tsx                      # Top-level state, SSE, URL recovery
│   ├── Sidebar.tsx                        # Session list, rename/delete, new session
│   ├── EmptyState.tsx                     # First-run welcome & starter prompts
│   ├── ThreadView.tsx                     # Messages, plans, errors, smart auto-scroll
│   ├── MediaCard.tsx                      # Image/video cards, download, artifact refresh
│   ├── Lightbox.tsx                       # Full-screen media preview modal
│   ├── OperationCard.tsx                  # Live generation progress card
│   ├── ActivityDrawer.tsx                 # Collapsible tool/reasoning step timeline
│   ├── InputRequestCard.tsx               # Inline clarification & approval controls
│   └── Composer.tsx                       # Prompt input, upload, URL attach, confirm toggle
└── lib/
    ├── server/fal.ts                      # Server-only fal client, errors, SSE helper
    ├── types.ts                           # Shared client/UI types
    ├── thread.ts                          # Duplicate-free snapshot/history projection
    ├── storage.ts                         # Safe localStorage helpers
    ├── sse.ts                             # Incremental SSE stream reader
    └── utils.ts                           # Formatting & URL/MIME helpers
```
