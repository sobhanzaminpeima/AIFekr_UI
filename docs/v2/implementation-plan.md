# AIFekr V2 — AI Command Center: implementation plan

Branch: `feat/aifekr-command-center-v2` (UI repo). No backend changes in slice 1.

## Rollout control (server-enforced, default off)

`lib/command-center.ts` → `commandCenterAccess({ setting, role, preference })`, evaluated in the
server page (`app/[[...slug]]/page.tsx`) for `/home` only, using the role the backend returned in
`/api/app/shell` (not anything the browser sends).

| `AIFEKR_COMMAND_CENTER` (UI server env) | Who gets it |
|---|---|
| unset / `off` (default) | nobody — classic `/home` |
| `admin` | `ADMIN` / `SUPER_ADMIN` only (internal cohort) |
| `all` | every signed-in user |

A user in the cohort can choose classic: the `aifekr_home=classic` cookie (set by the "Classic workspace"
button) is honoured by the server and persists for a year; "Try the AI Home" clears it. The cookie can only
turn V2 **off** — it can never enable it outside the cohort.
Rollback: unset the env var and restart `aifekr-ui-v2`. No data, migration or backend job is involved.

## Slices

1. **AI Home → conversation → read-only canvas → classic fallback** (this branch)
   - `components/command-center.tsx`: greeting (first name from shell only), large composer, suggested
     tasks (each either sends a real prompt or opens a real canvas), real credits, module tiles only for
     modules the shell says are available, recent conversations from shell data.
   - Conversation streams through the existing `POST /api/chat` with stop/cancel; the thread continues
     on `/chat/:id` ("Open in full chat") — same history, same charging.
   - `lib/command-center-views.ts`: typed, versioned registry of allowlisted canvas views
     (`credits_usage`, `crm_contacts`) with zod-validated payloads; unknown types render a fallback with
     the classic route. Intent → view matching is a deterministic keyword match on the client (read-only
     views only); the model never chooses endpoints.
   - Canvas: split layout on desktop (conversation ~40%, canvas ~60%), full-screen sheet with a
     conversation/workspace switch on mobile. Source, refresh time and "open full module" on every view.
2. **More verified modules** (done on this branch): `accounting_summary` (`GET /api/accounting/dashboard`,
   CRM add-on gate → 402), `property_list` (`GET /api/crm/properties`, CRM + real-estate module gates →
   402/403), `voice_projects` (`GET /api/voice-studio` bootstrap: projects + available credits). Each is
   read-only, schema-validated, and links to its classic route. Plan gates stay on the server; the canvas
   shows the denied state with a link to plans. Not covered yet: social, SEO, student, fitness, agents
   (links only), and Voice Studio generation status (needs a per-project request).
3. **Actions** (done on this branch): the `actions` event the backend orchestrator streams from
   `/api/chat` is validated (`parseActions`: id pattern, summary ≤ 500 chars, max 5) and shown as a
   "Proposed action" card. Nothing runs until Confirm (`POST /api/orchestrator/action/:id`) or Cancel
   (`DELETE`); only the id is sent. The backend already binds the action to its owner, checks expiry
   (410), re-checks permission (403) and args (422), and moves PENDING→CONFIRMED atomically, so a repeat
   click returns 409 with the real status, which the card shows (`actionOutcome`). Expired proposals show
   no buttons. No new action types were added; only what the orchestrator already offers.
4. **Telemetry** (`v2_home_view`, `intent_submitted`, `canvas_opened`, `classic_mode_selected`) through
   the existing GA bridge with no prompt text.
5. **Release**: staging/preview build, owner approval, deploy with flag `off`, then `admin`, then cohorts.

## Impacted files (slice 1)

- `lib/command-center.ts`, `lib/command-center-views.ts` (new, pure + tested)
- `components/command-center.tsx`, `app/command-center.css` (new)
- `app/[[...slug]]/page.tsx`, `components/platform.tsx`, `app/layout.tsx` (flag plumbing, CSS import)
- `tests/command-center.spec.ts` (logic), `tests/command-center-ui.spec.ts` (browser, mocked APIs)

## Acceptance tests

- Flag: unset/off/admin/all × role × classic cookie (logic tests).
- Registry: valid payloads parse; malformed/unknown types rejected and fall back.
- Intent matching: credits/CRM phrases in fa/en open the right view; general questions stay chat-only.
- Browser (synthetic data via mocked same-origin APIs): home renders, chat streams and stops,
  canvas opens with real-shaped data, classic toggle works; screenshots desktop 1440 / mobile 390, fa + en.

## Known gaps (not in slice 1)

No agent panel (no real agent state to show), no file attach/voice in the home composer (full chat has
them; the home links there), no command palette changes, no light theme work, no deploy.
