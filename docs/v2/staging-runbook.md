# Command Center — staging runbook (prepared, NOT executed)

Branch `feat/aifekr-command-center-v2`, 7 commits on top of `origin/main` 551914e (fast-forwardable), 50 files, UI only. No backend, database, billing or credit changes.

## Local gates (done 2026-12-12)
- `npx tsc --noEmit` — clean
- Logic suite — 38 passed
- Browser suite `command-center-ui` — 11 passed (fa/en, chat stream, 402/403, stop, classic toggle, 3 canvases, actions, telemetry)
- Production build with `NEXT_DIST_DIR=.next-cc` — passes
- Flag-off: `/home` without `AIFEKR_COMMAND_CENTER` serves the classic dashboard
- Lint: the UI repo has no ESLint config/script — nothing to run (not weakened)
- Visual: global SSIM 0.610 vs reference (target 0.90 not met; see `design/compare/README.md`)

## Steps that each need the owner's explicit approval
1. **Push** the branch to GitHub `AIFekr_UI` (feature branch only, not main).
2. **Staging preview on the server**: build this commit into a new release folder and start it as a *preview* on :3049 (the existing `deploy-pricing-sync.sh` pattern), with `AIFEKR_COMMAND_CENTER=admin` so only ADMIN/SUPER_ADMIN see it. The live `aifekr-ui-v2` (port 3048) is not switched.
   - Pre-checks: disk ≥ 3 GB free + tarball sizes; current `RELEASE_COMMIT` recorded for rollback.
   - Health wait about 150 s (`next start` is slow).
3. **Smoke on the preview** (owner signs in as an admin; I never use prod credentials): AI Home renders, a chat message streams and charges the normal chat cost, the credits/CRM canvases open, the classic button returns to the old dashboard, and a non-admin account still gets the classic home.
4. **Production switch** (separate approval): switch :3048 to the new release with the flag still `admin`; roll back automatically on a failed health check.
5. **Flag widen** (separate approval): `admin` → `all`.

## Rollback
- Flag: set `AIFEKR_COMMAND_CENTER=off` (or unset) and restart `aifekr-ui-v2` → classic home for everyone, no redeploy.
- Per user: the "classic workspace" button sets the `aifekr_home=classic` cookie.
- Release: re-point to the previous `RELEASE_COMMIT` folder (`prune-releases.sh` keeps chains; dry-run first).
