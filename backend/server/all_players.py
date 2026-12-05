"""
league-wide player tables for the All Players page: every fantasy-relevant player's stats for one week of a season,
or totals for the whole regular season, ranked by PPR points.

data sources, all through Server (so the response cache applies):
  - the season's regular season schedule: 1 call (getNFLGamesForWeek with week=all), shared by every view.
  - one box score per completed game (getNFLBoxScore): the stat lines of every player in the game. completed games
    don't change, so these are cached for 30 days and the parsed lines are also kept in memory.
  - weekly projections (getNFLProjections): 1 call, only for current season weeks that still have games to play.

upstream cost of a first view: a week is 1 + its completed games (~16) + 1 if it isn't over; the season view is
1 + every completed regular season game (up to ~272). repeat views and the other tabs reuse the same entries.
"""
import threading
from concurrent.futures import ThreadPoolExecutor

from backend.constants import MIN_SUPPORTED_SEASON, current_season
from backend.models.Game import encode_game_week
from backend.server.requests import Server
import backend.server.player_registry as registry

# positions shown on the page. "PK" is the api's kicker position.
FANTASY_POSITIONS = {"QB", "RB", "WR", "TE", "PK", "K"}

# parallel box score requests on a cold cache, so a first season view doesn't fetch ~272 games one after another
BOX_SCORE_WORKERS = 6

# stat line fields kept per player: our key -> (upstream category, upstream key)
STAT_FIELDS = {
    "passCmp": ("Passing", "passCompletions"),
    "passAtt": ("Passing", "passAttempts"),
    "passYds": ("Passing", "passYds"),
    "passTD": ("Passing", "passTD"),
    "passInt": ("Passing", "int"),
    "carries": ("Rushing", "carries"),
    "rushYds": ("Rushing", "rushYds"),
    "rushTD": ("Rushing", "rushTD"),
    "receptions": ("Receiving", "receptions"),
    "targets": ("Receiving", "targets"),
    "recYds": ("Receiving", "recYds"),
    "recTD": ("Receiving", "recTD"),
}
POINT_FIELDS = {"ppr": "PPR", "halfPpr": "halfPPR", "standard": "standard"}

# the schedule marks finished games "Final" or "Final/OT" ("Completed" is accepted too)
def _is_final(game: dict) -> bool:
    status = str(game.get("gameStatus") or "")
    return status.startswith("Final") or status == "Completed"


_lines_lock = threading.Lock()
_lines_by_game: dict[str, list[dict]] = {}  # completed game id -> parsed stat lines (immutable, so kept in memory)


class InvalidRequest(Exception):
    """a season or week the api can't serve. raised before any upstream call."""


class UpstreamUnavailable(Exception):
    """the season schedule couldn't be loaded, so nothing can be built."""


############################## HELPERS ##############################

def _num(value) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        return 0.0


def _round(value: float) -> float:
    return round(value, 2)


def validate_season(season) -> int:
    if not str(season).isdigit() or not MIN_SUPPORTED_SEASON <= int(season) <= current_season():
        raise InvalidRequest(f"unsupported season {season!r}")
    return int(season)


def available_seasons() -> list[int]:
    return list(range(current_season(), MIN_SUPPORTED_SEASON - 1, -1))


def _season_schedule(season: int) -> dict[int, list[dict]]:
    """the regular season schedule grouped by week number."""
    try:
        response = Server.get_weekly_nfl_schedule(week="all", season_type="reg", season_year=season)
    except Exception as e:
        raise UpstreamUnavailable(str(e)) from e
    body = response.get("body") if isinstance(response, dict) else None
    if not isinstance(body, list):
        raise UpstreamUnavailable("no schedule in the upstream response")
    weeks: dict[int, list[dict]] = {}
    for game in body:
        if not isinstance(game, dict) or not game.get("gameID"):
            continue
        week = encode_game_week(game.get("gameWeek"), game.get("seasonType"))
        if 1 <= week <= 18:
            weeks.setdefault(week, []).append(game)
    return dict(sorted(weeks.items()))


def _week_status(games: list[dict]) -> str:
    """completed (every game final), upcoming (none final) or in_progress."""
    completed = sum(1 for g in games if _is_final(g))
    if completed == len(games):
        return "completed"
    return "upcoming" if completed == 0 else "in_progress"


def _weeks_summary(schedule: dict[int, list[dict]]) -> list[dict]:
    return [{"week": week, "status": _week_status(games)} for week, games in schedule.items()]


def _points(record: dict) -> dict:
    """standard / PPR / half PPR points from a box score or projection record. fantasyPoints (scored with our PPR
    values) stands in for PPR when the default breakdown is missing."""
    default = record.get("fantasyPointsDefault")
    default = default if isinstance(default, dict) else {}
    points = {ours: _round(_num(default.get(theirs))) for ours, theirs in POINT_FIELDS.items()}
    if not default and record.get("fantasyPoints") is not None:
        points["ppr"] = _round(_num(record.get("fantasyPoints")))
    return points


def _stats(record: dict) -> dict:
    stats = {}
    for key, (category, field) in STAT_FIELDS.items():
        group = record.get(category)
        stats[key] = _num(group.get(field)) if isinstance(group, dict) else 0.0
    return stats


def _player_details(player_id: str, record: dict) -> tuple[str, str]:
    """(name, position). box scores carry no position, so it comes from the registry, then the record itself."""
    entry = registry.get(player_id) or {}
    name = record.get("longName") or entry.get("name") or ""
    pos = entry.get("pos") or record.get("pos") or ""
    return name, pos


def _is_fantasy_player(pos: str, stats: dict, points: dict) -> bool:
    if pos:
        return pos in FANTASY_POSITIONS
    # unknown position (not in the registry): keep anyone with an offensive stat line or points
    return any(stats.values()) or any(points.values())


def _game_info(game: dict, team: str) -> dict:
    home = game.get("home") == team
    return {
        "gameId": game.get("gameID"),
        "opponent": game.get("away") if home else game.get("home"),
        "isHome": home,
        "gameTimeEpoch": game.get("gameTime_epoch"),
    }


############################## BOX SCORES ##############################

def _parse_box_score(response: dict) -> list[dict] | None:
    body = response.get("body") if isinstance(response, dict) else None
    player_stats = body.get("playerStats") if isinstance(body, dict) else None
    if not isinstance(player_stats, dict):
        return None
    lines = []
    for player_id, record in player_stats.items():
        if not isinstance(record, dict):
            continue
        player_id = str(record.get("playerID") or player_id)
        name, pos = _player_details(player_id, record)
        stats, points = _stats(record), _points(record)
        if not _is_fantasy_player(pos, stats, points):
            continue
        lines.append({"playerId": player_id, "name": name, "pos": pos, "team": record.get("teamAbv") or record.get("team") or "",
                      "stats": stats, "points": points})
    return lines


def _fetch_lines(game_id: str) -> list[dict] | None:
    try:
        lines = _parse_box_score(Server.get_nfl_game_box_score(game_id=game_id))
    except Exception as e:
        print(f"box score {game_id}: {e}")
        return None
    if lines is not None:
        with _lines_lock:
            _lines_by_game[game_id] = lines
    return lines


def _completed_game_lines(games: list[dict]) -> tuple[dict[str, list[dict]], int]:
    """stat lines for the completed games among `games`: ({game id: lines}, number of games that failed to load)."""
    game_ids = [g["gameID"] for g in games if _is_final(g)]
    with _lines_lock:
        found = {gid: _lines_by_game[gid] for gid in game_ids if gid in _lines_by_game}
    missing = [gid for gid in game_ids if gid not in found]
    failed = 0
    if missing:
        with ThreadPoolExecutor(max_workers=min(BOX_SCORE_WORKERS, len(missing))) as pool:
            for game_id, lines in zip(missing, pool.map(_fetch_lines, missing)):
                if lines is None:
                    failed += 1
                else:
                    found[game_id] = lines
    return found, failed


############################## PROJECTIONS ##############################

def _week_projections(season: int, week: int) -> dict[str, dict]:
    """projected players for a week, keyed by player id. projections only exist for the current season."""
    if season != current_season():
        return {}
    try:
        response = Server.get_fantasy_point_projections(week=week)
    except Exception as e:
        print(f"projections for week {week}: {e}")
        return {}
    body = response.get("body") if isinstance(response, dict) else None
    projections = body.get("playerProjections") if isinstance(body, dict) else None
    if isinstance(projections, list):
        projections = {str(p.get("playerID")): p for p in projections if isinstance(p, dict)}
    return projections if isinstance(projections, dict) else {}


############################## VIEWS ##############################

def _sort_rows(rows: list[dict]) -> None:
    """by PPR points, then projected PPR points (players yet to play), then name."""
    rows.sort(key=lambda r: (-(r["points"]["ppr"] or 0), -(r.get("projectedPpr") or 0), r["name"].casefold()))


def get_week(season, week) -> dict:
    """
    every fantasy-relevant player's stat line for one regular season week. players whose game is over have
    "played" rows with their actual stats; players whose game hasn't finished have "upcoming" rows built from the
    week's projections. projected PPR points are attached to every row when the week isn't over.
    """
    season = validate_season(season)
    if not str(week).isdigit() or not 1 <= int(week) <= 18:
        raise InvalidRequest(f"unsupported week {week!r}")
    week = int(week)

    schedule = _season_schedule(season)
    games = schedule.get(week, [])
    status = _week_status(games) if games else "no_games"
    lines_by_game, failed = _completed_game_lines(games)
    pending = [g for g in games if not _is_final(g)]
    projections = _week_projections(season, week) if pending else {}

    rows = []
    seen = set()
    games_by_id = {g["gameID"]: g for g in games}
    for game_id, lines in lines_by_game.items():
        for line in lines:
            projected = projections.get(line["playerId"])
            rows.append({**line, "participation": "played", "game": _game_info(games_by_id[game_id], line["team"]),
                         "projectedPpr": _points(projected)["ppr"] if projected else None})
            seen.add(line["playerId"])

    pending_by_team = {}
    for game in pending:
        pending_by_team[game.get("home")] = game
        pending_by_team[game.get("away")] = game
    for player_id, projected in projections.items():
        if player_id in seen or not isinstance(projected, dict):
            continue
        name, pos = _player_details(player_id, projected)
        team = projected.get("team") or (registry.get(player_id) or {}).get("team") or ""
        game = pending_by_team.get(team)  # no pending game: on bye, or his team's game is already over
        if not game or not name or pos not in FANTASY_POSITIONS:
            continue
        rows.append({"playerId": player_id, "name": name, "pos": pos, "team": team, "participation": "upcoming",
                     "game": _game_info(game, team), "stats": None, "points": {k: None for k in POINT_FIELDS},
                     "projectedPpr": _points(projected)["ppr"]})

    _sort_rows(rows)
    return {
        "season": season,
        "week": week,
        "status": status,
        "hasProjections": bool(projections),
        "failedGames": failed,
        "weeks": _weeks_summary(schedule),
        "seasons": available_seasons(),
        "players": rows,
    }


def get_season(season) -> dict:
    """regular season totals for every fantasy-relevant player, over the completed games so far."""
    season = validate_season(season)
    schedule = _season_schedule(season)
    all_games = [g for games in schedule.values() for g in games]
    lines_by_game, failed = _completed_game_lines(all_games)

    totals: dict[str, dict] = {}
    for game_id in sorted(lines_by_game):  # game ids start with yyyymmdd, so the last team seen is the latest
        for line in lines_by_game[game_id]:
            row = totals.setdefault(line["playerId"], {
                "playerId": line["playerId"], "name": line["name"], "pos": line["pos"], "team": line["team"],
                "gamesPlayed": 0, "stats": {k: 0.0 for k in STAT_FIELDS}, "points": {k: 0.0 for k in POINT_FIELDS},
            })
            row["team"] = line["team"] or row["team"]
            row["gamesPlayed"] += 1
            for key, value in line["stats"].items():
                row["stats"][key] += value
            for key, value in line["points"].items():
                row["points"][key] = _round(row["points"][key] + value)

    rows = list(totals.values())
    for row in rows:
        row["pprPerGame"] = _round(row["points"]["ppr"] / row["gamesPlayed"]) if row["gamesPlayed"] else 0.0
    _sort_rows(rows)
    return {
        "season": season,
        "failedGames": failed,
        "weeks": _weeks_summary(schedule),
        "seasons": available_seasons(),
        "players": rows,
    }
