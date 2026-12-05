# Architecture and data

## Contents
- Backend map
- Frontend map
- Caching (backend and browser)
- Player registry
- Seasons
- Roster status
- Upstream API quirks

## Backend map (`backend/`, Flask)

| Path | Role |
|---|---|
| `app.py` | app factory; blueprints `/player`, `/team`; dev server on :5000 |
| `api/players.py` | routes: `/player/search_index`, `/player/id/<id>`, `/player/id/<id>/player_stats/<year>`, `/player/name/<name>` (legacy links), `/player/all_players/<season>` and `/player/all_players/<season>/week/<week>` (All Players page) |
| `api/teams.py` | `/team/all_teams/<season>`, `/team/team_id/<id>/<season>/schedule` |
| `server/requests.py` | `Server`: every upstream call. `make_request` checks the cache, calls RapidAPI (host `DOMAIN`, key `DOMAIN_KEY` from `.env`), caches 200s, and dumps the latest response per method to `backend/json/` (gitignored debug output) |
| `server/cache.py` | disk response cache (`backend/.cache`, cachelib), per-endpoint TTLs |
| `server/transformer.py` | shapes upstream data for the routes: search index, player by id (404/502 via `PlayerNotFound` / `UpstreamUnavailable`), and the season game log |
| `server/player_registry.py` | running list of every player ever seen (below) |
| `server/all_players.py` | All Players page: league-wide week and season tables from the season schedule (1 call), one box score per completed game, and weekly projections for weeks not yet over. Parsed box scores are also kept in memory |
| `models/Player.py`, `models/Game.py` | upstream records to dicts; `encode_game_week` (preseason 0, weeks 1-18, playoffs WC 19, DIV 20, CONF 21, SB 22) |
| `constants.py` | season rules, `player_seasons`, `player_status` |

The game log (`get_player_game_stats_transformed`) costs 1 games call + 1 schedule call per team the player was on
(+1 player info call only when he has no games), all cached after the first view. It labels every scheduled game
`played | dnp | bye | upcoming`, follows trades by date, and explains empty seasons with `emptyReason`
(`no_games`, `unsigned`, `no_schedule`).

## Frontend map (`frontend/src/`, Next 16 app router, React 19, HeroUI, Tailwind v4, Recharts)

| Path | Role |
|---|---|
| `app/layout.tsx` | theme init script (applies the saved theme before paint), `ThemeToggle` |
| `app/players/page.tsx` | player route: `?player-id=` (preferred) or legacy `?player-name=`; ok / not found / failed states. `useSearchParams` needs the Suspense wrapper |
| `api/ApiCalls.tsx` | backend calls. Handled failures log with `console.warn`: `console.error` triggers Next's dev error overlay |
| `api/playerIndex.ts` | search index: fetched once, kept in localStorage for 24h, filtered locally. **Bump `INDEX_VERSION`** whenever the index shape or contents change |
| `components/Search.tsx` | homepage search and navbar `MiniSearch`, sharing `usePlayerSearch` |
| `components/player_name/` | player page: `PlayerHeader` (overview), `NewTable` (game log), `LineChart`, pickers |
| `app/all-players/page.tsx`, `components/all_players/` | All Players page: season and week sub tabs, position and team filters, ranked table (`LeagueTable`). Types in `interfaces/allPlayers.ts` |
| `components/shared/` | `LoadingSpinner`, `EmptyState`, `ThemeToggle`, `PickerSelect` (+ `selectStyles.ts`) |
| `interfaces/` | `playerInfo.ts`, `playerStats.ts` |
| `utils/` | `season.ts`, team name/slug/color maps (include both `WSH` and `WAS`) |
| `styles/constants.css` | palette plus theme tokens; `globals.css` component styles |

Team logos are `public/team_logos/<slug>-logo.png`; `nfl-logo.png` is used for players on no roster.

## Caching

- **Backend:** `make_request` returns cached responses before any network call. Keys are the exact endpoint strings,
  so build requests through the existing `Server` methods. TTLs: player list 1 day, most others 12h, season schedule
  (`getNFLGamesForWeek`) 1h, box scores (only fetched for completed games) 30 days, default 1h, completed seasons 30 days. Only successful responses are cached. Entries survive Flask reloads.
- **Browser:** the search index response is sent with `Cache-Control: max-age=86400` (only when non-empty) and kept
  in localStorage; the player page keeps each loaded season in state, so switching back costs nothing.
- **Checking whether something is cached** (free): `scripts/cache_lookup.py <player_id> [season ...]`.

## Player registry

The upstream player list silently drops players without recent games (practice squad, long injuries). The registry
(`server/player_registry.py`) keeps them searchable:
- `backend/data/player_registry_seed.json` (committed) seeds a fresh checkout from an older, fuller list;
  `backend/data/player_registry.json` (gitignored) is the running copy.
- Building the search index merges the cached player list in, so it costs no extra calls.
- Every id the search offers comes from the registry, so an id the registry doesn't know is treated as a bad link
  (`is_valid_player_id`), and the backend answers 404 with no upstream call.

## Seasons

- The season rolls over on **August 1** (`SEASON_START_MONTH = 8`): a game in Jan-Jul belongs to the prior season.
- The API serves seasons from **2022** (`MIN_SUPPORTED_SEASON`; 2021 returns an empty game log, verified in #55).
- A player's season list comes from `player_seasons(experience, last_game_played)`. The API's experience count
  includes the current season only once the player has played a regular season game in it, so players who haven't
  (practice squad, injured, unsigned, preseason only) get one extra season. Preseason games (August) don't count.
- The frontend never hardcodes years: it uses `player.seasons` from the backend (`utils/season.ts` is a fallback).

## Roster status

`player_status(isFreeAgent, lastGamePlayed)` returns `active`, `free_agent` (unsigned, played this season or last) or
`inactive` (unsigned, nothing in the last two seasons). The API has no "retired" flag; "Inactive" is deliberately
loose. Players on no roster show their status label and the NFL logo, never their last team.

## Upstream API quirks

- Washington is `WSH` (some code paths still accept `WAS`).
- `exp` is `"R"` for rookies who haven't played a regular season game, otherwise an accrued-season count (see Seasons).
- `isFreeAgent` is the only roster signal, and `team` keeps a player's last team after he leaves it.
- The player list omits many players; the registry covers that.
- `getNFLGamesForPlayer` returns only games played; the schedule comes from `getNFLTeamSchedule`.
- Some responses for missing data come back as status 200 with an empty or string `body`; check the body, not just
  the status.
