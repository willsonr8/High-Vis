"""
response cache for paid upstream (RapidAPI) requests.

every upstream call goes through Server.make_request, which checks this cache first. entries are stored on disk so they
survive Flask debug-mode reloads during development, which would otherwise wipe an in-memory cache and re-spend calls.
"""
import os
from urllib.parse import parse_qs
from cachelib import FileSystemCache

from backend.constants import current_season

CACHE_DIR = os.environ.get("API_CACHE_DIR", os.path.join(os.path.dirname(os.path.dirname(__file__)), ".cache"))

HOUR = 60 * 60
DAY = 24 * HOUR

# ttl (seconds) by upstream endpoint path. data that only changes between games gets long ttls.
ENDPOINT_TTLS = {
    "/getNFLPlayerList": DAY,
    "/getNFLPlayerInfo": 12 * HOUR,
    "/getNFLTeamSchedule": 12 * HOUR,
    "/getNFLGamesForPlayer": 12 * HOUR,
    "/getNFLTeams": 12 * HOUR,
    "/getNFLTeamRoster": 12 * HOUR,
    "/getNFLDepthCharts": 12 * HOUR,
    "/getNFLProjections": 12 * HOUR,
    # a season's schedule: game statuses change on game days, so it is kept short while the season is in progress
    "/getNFLGamesForWeek": HOUR,
    # box scores are only requested for completed games, so they change only with rare stat corrections
    "/getNFLBoxScore": 30 * DAY,
}
DEFAULT_TTL = int(os.environ.get("API_CACHE_DEFAULT_TTL", HOUR))
# completed seasons never change, so per-season data (game logs, schedules) can be kept far longer.
PAST_SEASON_TTL = 30 * DAY

_cache = FileSystemCache(CACHE_DIR, threshold=5000, default_timeout=DEFAULT_TTL)


def ttl_for(endpoint: str) -> int:
    path, _, query = endpoint.partition("?")
    season = parse_qs(query).get("season", [None])[0]
    if season and season.isdigit() and int(season) < current_season():
        return PAST_SEASON_TTL
    return ENDPOINT_TTLS.get(path, DEFAULT_TTL)


def get(endpoint: str):
    return _cache.get(endpoint)


def set(endpoint: str, data: dict) -> None:
    _cache.set(endpoint, data, timeout=ttl_for(endpoint))
