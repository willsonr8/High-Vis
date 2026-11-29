"""
Shows which upstream data for a player is already cached (free) versus would cost a paid call. Makes no calls.

usage: backend/venv/Scripts/python.exe .claude/skills/high-vis/scripts/cache_lookup.py <player_id> [season ...]
       seasons default to the player's season list.
"""
import pathlib
import sys

REPO = pathlib.Path(__file__).resolve().parents[4]
sys.path.insert(0, str(REPO))

from backend.server.requests import Server  # noqa: E402
import backend.server.cache as api_cache  # noqa: E402
from backend.constants import player_seasons  # noqa: E402

checked = []


def lookup(cls, endpoint):
    hit = api_cache.get(endpoint)
    checked.append((hit is not None, endpoint))
    return hit if hit is not None else {}


Server.make_request = classmethod(lookup)


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    player_id = sys.argv[1]
    info = Server.get_player_info(player_id=player_id)
    body = info.get("body") if isinstance(info, dict) else None
    body = body[0] if isinstance(body, list) and body else body
    team_id = body.get("teamID") if isinstance(body, dict) else None
    if isinstance(body, dict):
        exp = str(body.get("exp") or "")
        print(f"{body.get('espnName')}  team={body.get('team')}  exp={exp}  last={body.get('lastGamePlayed')}")
        default_seasons = player_seasons(int(exp) if exp.isdigit() else 0, body.get("lastGamePlayed"))
    else:
        default_seasons = []
    seasons = [int(s) for s in sys.argv[2:]] or default_seasons
    for season in seasons:
        Server.get_nfl_games_and_stats_for_player(player_id=player_id, season_year=str(season))
        if team_id:
            Server.get_nfl_team_schedule(team_id=team_id, season_year=season)
    for hit, endpoint in checked:
        print("cached " if hit else "PAID   ", endpoint.split("&two_point")[0][:110])
    print("\nschedule rows are for the player's current team; traded players need the other teams' schedules too.")


main()
