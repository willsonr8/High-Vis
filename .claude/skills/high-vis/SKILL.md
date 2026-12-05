---
name: high-vis
description: Project guide for High-Vis (Beacon), the NFL fantasy analytics app with a Flask backend over a paid RapidAPI NFL API and a Next.js/HeroUI frontend. Use this skill for any work in this repo, including features, bug fixes, GitHub issues/tickets, UI or styling changes, new API calls or endpoints, caching, seasons and player data, reviews, and commits or PRs, even when the request doesn't mention conventions. It covers the cost rules for paid API calls, the cache and player registry, shared components and types, theme tokens, the zero-cost preview workflow, and how the owner wants issues and commits handled.
---

# High-Vis

High-Vis (branded **Beacon** in the UI) is a fantasy football analytics app. A Flask backend (`backend/`) wraps a
**paid, per-call** RapidAPI NFL API; a Next.js frontend (`frontend/`) renders player search, a player overview, a
week-by-week game log and a stat chart.

Read `references/architecture.md` before touching data flow, seasons, player status, the cache or the registry: it has
the map of the code and the upstream API's quirks (several are surprising and were learned the hard way). Read
`references/preview.md` when you need to see the UI.

## Guidelines

These come from the owner (ticket #44). They outrank speed.

**Avoid unnecessary API calls.** Every upstream call costs money. Before adding one, ask whether the data is already
available (another response, the cached player list, the player registry, a value the frontend already has) and
whether caching removes the need. Concretely:
- Every upstream request goes through `Server.make_request`, which reads the disk cache first. Reuse the existing
  `Server.*` methods rather than building endpoint strings, so cache keys match and existing entries are hit.
- Give new endpoints a TTL in `backend/server/cache.py`. Completed seasons get 30 days automatically.
- Reject bad input before calling upstream (see `is_valid_player_id`: unknown ids return 404 with zero calls).
- On the frontend, fetch once and reuse: the search index is cached per browser for 24h and filtered locally on every
  keystroke; a player's seasons are cached in component state.
- When you must make a paid call (e.g. to verify API behavior), use the minimum number, say so, and report how many
  you made. During development and testing, use the cache-only preview instead of live calls.

**Best practices over speed.** This codebase must stay maintainable. Prefer the clean fix at the right layer over a
patch at the symptom: fix data where it is produced (the transformer), not in each component that displays it.

**A positive type story.** Reuse types rather than redeclaring shapes. Frontend types live in `src/interfaces/`
(`PlayerInfo`, `GameStats`, `Participation`, `EmptySeasonReason`), `src/api/playerIndex.ts` (`RosterStatus`,
`PlayerIndexEntry`) and `StatKey` in `components/player_name/NewTable.tsx`. Use discriminated unions for outcomes
(`PlayerLookup` in `src/api/ApiCalls.tsx`: `ok | not_found | error`). Keep backend dict keys and frontend interfaces in
sync when either changes; avoid new `any`.

**Reuse components.** Check `src/components/shared/` first: `LoadingSpinner` (all loading states), `EmptyState` (icon +
message for empty, not-found and error states), `ThemeToggle`. When building something new, consider whether it
generalizes; if so, put it in `shared/`. Small shared helpers can sit next to their consumers (e.g.
`shared/selectStyles.ts`, used by `shared/PickerSelect`).

**Comments.** Keep them short and about what the code does or why it is shaped that way. No notes to yourself, no
change logs, no restating the code.

## Styling

- Colors come from **theme tokens** in `frontend/src/styles/constants.css` (`--text`, `--text-muted`, `--bg-surface`,
  `--bg-sunken`, `--border`, `--accent`, `--danger-*`, ...). Dark is the default; `html.light` overrides. Never
  hardcode `white`, `black`, palette grays or Tailwind color classes like `text-white` or `text-gray-400`: they break
  one of the themes. If no token fits, add one with values for both themes.
- HeroUI and Tailwind's `dark:` variant follow the same `<html>` class (`dark` / `light`), so they switch with the theme.
- The purple navbar and purple buttons are brand colors and stay the same in both themes.
- Component CSS lives in `src/styles/globals.css`, grouped by section headers.
- Check new UI in both themes and at narrow widths (the navbar has a 720px breakpoint).

## Working with the owner

- **GitHub issues:** use `gh` (on Windows it may not be on PATH: `"/c/Program Files/GitHub CLI/gh.exe"`). Propose
  closing issues, but **close only with explicit approval**, and close only what was approved.
- **Commits and pushes only when asked.** Work happens on feature branches off `master`; PRs target `master`.
- **Never stop, restart or screenshot the owner's dev server on port 3000.** Use the preview ports instead (see
  `references/preview.md`).
- `backend/.env` is tracked but holds the API key. Never commit changes to it or echo its contents.
- After backend changes, tell the owner to restart Flask; the frontend dev server hot-reloads.
- When the owner asks for a multi-issue pass, keep a running list of questions instead of stopping, and end with a
  readout: what changed per issue, how it was verified, open questions, and anything carried over.

## Verify before reporting

- Frontend: `npx tsc --noEmit -p .` and `npx eslint src` (4 pre-existing warnings, 0 errors is the bar), then
  `npx next build`.
- Backend: `backend/venv/Scripts/python.exe -m py_compile <files>`, plus a scripted check with `Server.make_request`
  stubbed to count calls (pattern in `references/preview.md`), so tests never spend money.
- UI: look at it with the cache-only preview, in both themes. Say what you could not verify (e.g. data that isn't
  cached) rather than implying it was checked.
