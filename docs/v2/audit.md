# AIFekr V2 — AI Command Center: audit (2026-12-12)

Scope: the authenticated "UI v2" app (this repo, base `551914e`) and the backend it talks to
(`aifekr-student-audit-20261124`, base `a779fdd8`). Evidence is from source; no production data was read.

## 1. Architecture as it is

| Area | Finding | Evidence |
|---|---|---|
| Framework | Next.js 16.4.6, React 19, Tailwind 4, zod 4, framer-motion, cmdk, recharts, sonner | `package.json` |
| Routing | One catch-all server page; `Platform` → `LivePlatform` picks a screen by path | `app/[[...slug]]/page.tsx`, `components/platform.tsx` |
| Signed-in frame | Server fetches `${UI_MAIN_ORIGIN}/api/app/shell?path=` with the visitor's cookie; backend decides auth/redirects and returns user, plan, role, credits, access flags, conversations and copy | `lib/live-app.ts` (`ShellData`), backend `src/app/api/app/shell/route.ts` |
| Which paths come here | Backend `lib/theme/uiTheme.ts` `V2_ROUTES` forwards them under `/_v2`; UI mirrors the list in `V2_APP` | `lib/live-app.ts` |
| Shell / nav | `components/shell.tsx`: sidebar (Home, chats, projects, workspaces, pro tools with lock state), credits, notifications, module directory (`aifekr:directory` event), command palette (cmdk) | `components/shell.tsx`, `components/live-shell-widgets.tsx` |
| Localization | fa (RTL, default), en, de, tr. `useApp().tl(fa, en)` with a Turkish table; `x-ui-lang` header from `proxy.ts` | `lib/i18n*.ts`, `components/providers.tsx` |
| Auth | Cookie JWT on the backend (`requireAuth`); UI never sees tokens. Admin = role `ADMIN`/`SUPER_ADMIN` | backend `src/lib/auth/middleware.ts` |
| Flags | No flag system in the UI. Env-driven switches exist (`NEXT_PUBLIC_CHAT_VIDEO`). | `components/live-chat.tsx` |
| Data fetching | Plain `fetch` to same-origin `/api/*` (cookies), no query cache library | all `live-*.tsx` |
| Tests | Playwright (browser, needs `npm start`) and a "logic" config for pure tests; `tsc --noEmit` | `playwright*.ts` |

## 2. AI and billing surfaces

- **Chat**: `POST /api/chat` `{message, conversationId, model, expertMode, history, attachments}` → SSE
  `data: {text|provider|reset|error|actions|dataSources}` and `[DONE]`; header `X-Conversation-Id`.
  History: `GET /api/chat/history?conversationId=`. Backend orchestrator already proposes actions
  (`/api/orchestrator/action/:id` confirm/cancel) — the V2 slice reuses it, it does not add a second router.
- **Providers** (owner-verified): OpenRouter GPT-4o mini, Gemini 3.5 Flash via relay, Cohere, free Ministral.
  Direct OpenAI/Anthropic and Coarena are blocked from Iran. Video generation stays hidden in chat.
- **Credits**: `GET /api/user/profile`, `GET /api/credits/usage-summary` → `{wallets:{aiCredits,mediaCredits,voiceMinutes}, breakdown:[{type,count,creditsSpent}], totalCreditsSpent30d}` (last 30 days, user-scoped). Costs: `GET /api/credits/costs`. Charging happens only on the backend.
- **Voice Studio** is the most-used module; Video Factory has no provider API right now.

## 3. Feature parity matrix (authenticated modules)

Status: **verified** = live component calling real backend APIs; **partial** = live but some views prototype/classic;
**absent** = no V2 screen. "V2 entry" = how the Command Center reaches it (slice 1 = this branch).

| Module | Route | Gate (plan/permission) | Key APIs | Status | V2 entry |
|---|---|---|---|---|---|
| Chat | `/chat`, `/chat/:id` | signed in, credits | `/api/chat`, `/api/chat/history` | verified | composer (slice 1) |
| Credits & usage | `/credits` | signed in | `/api/user/profile`, `/api/credits/usage-summary` | verified | read-only canvas (slice 1) |
| CRM contacts/deals | `/crm` | `access.crmPlanActive` or business access | `/api/crm/contacts`, `/api/crm/pipelines` | verified | read-only canvas (slice 1) |
| Voice Studio | `/voice-studio` | credits | voice routes | verified | tile/link (slice 2: job status canvas) |
| Image / Music gen | `/image/generate`, `/music/generate` | plan access | create routes | verified | tile/link |
| Video gen | `/video/generate` | hidden in New Chat | — | partial (no API) | not surfaced |
| Video Factory | `/video-factory` | packages | factory routes | partial (no provider) | link only |
| Accounting | `/accounting/*` | `accountingAccess` | accounting routes | verified | slice 3: monthly summary canvas |
| Real estate | `/crm` (estate), agent site | real-estate module access | `/api/crm/*`, estate routes | verified | slice 3: listings canvas |
| Social | `/social` | business | social routes | verified | link (publishing needs confirmation flow) |
| SEO | `/seo/*` | business | seo routes | verified | link |
| Lead gen | `/lead-gen` | business | `/api/leadgen/*` | verified | link |
| Student / Learn | `/student`, `/learn` | `studentWorkspaceEnabled` | student routes | verified | link |
| Fitness | `/fitness` | `showFitness` | fitness routes | verified | link |
| Agents | `/agents`, `/voice-agent` | business | agent routes | partial | link; never show fake "online" |
| Settings, payments, plans, notifications | `/settings` etc. | signed in | account routes | verified | nav rail (unchanged) |
| Admin (57 pages) | `/admin/*` | admin role | admin routes | partial (14 in new design) | out of scope |

Nothing is removed: the Command Center only replaces the **`/home` content** for flagged users; every
other route, the sidebar and the module directory are unchanged.

## 4. Baseline checks

Recorded on this branch before changes: `npx tsc --noEmit` and the logic suite
(`npx playwright test -c playwright.logic.config.ts`). Results are in the implementation plan's
verification log. Browser suites need a built server and are run per touched area.

## 5. Risks

- **Fabrication**: the concept image shows agents with "online" dots and statistics. None of that is backed
  by real state today → not built. Stats on the home come only from shell data and APIs.
- **Tenant scope**: CRM contacts resolve through `resolveCrmWorkspace` on the backend; the UI passes no ids.
- **Cost**: the composer uses the same `/api/chat` charging as classic chat; no new billing path.
- **Rollback**: the flag is UI-server only (env), so turning it off needs a restart, no data change.
- **Locale**: fa/en through `tl`, tr through the TR table; de falls back to English (same as the rest of the app).
