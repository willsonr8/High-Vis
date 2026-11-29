from backend.models.Game import PlayerGame, encode_game_week
from backend.server.requests import Server
import backend.server.player_registry as registry
from backend.constants import ACTIVE, current_season
from backend.models.Player import Player

############################## HELPER FUNCTIONS ##############################

# def handle_error(error: Exception, message: str):
#     if error == ValueError:
#         return
#     return

############################## PLAYER TRANSFORMATIONS ##############################
def get_all_players_transformed():
    """
    fetches all players from the server and transforms them into a list of Player objects.
    """
    player_list = Server.get_player_list()
    return player_list

def get_player_search_index():
    """
    builds a slim, alphabetically sorted player index for client-side search suggestions.
    the (cached) upstream player list is merged into the running player registry first, so players the upstream list
    has dropped (practice squad, long-term injury) stay searchable; they are flagged inactive when they also have no
    recent games. costs at most one upstream call per cache ttl no matter how many clients search.
    :return: list of {"id", "name", "pos", "team"} dicts (plus "status" for free agents / inactive) sorted by name.
    """
    player_list = Server.get_player_list()
    upstream = player_list.get("body") if isinstance(player_list, dict) else None
    players = registry.merge_upstream_list(upstream if isinstance(upstream, list) else [])
    index = []
    for entry in players.values():
        item = {"id": entry["id"], "name": entry["name"], "pos": entry.get("pos", ""), "team": entry.get("team", "")}
        status = registry.status(entry)
        if status != ACTIVE:
            item["status"] = status
        index.append(item)
    index.sort(key=lambda item: item["name"].casefold())
    return index

def get_player_by_name_transformed(name):
    """
    fetches a player by name from the server and transforms it into a Player object.
    :param name: the name of the player to fetch.
    :return: a Player object if found, otherwise None.
    """
    player_data = Server.get_player_info(player_name=name)
    body = player_data.get("body") if isinstance(player_data, dict) else None
    if not body or isinstance(body, str):
        return None  # upstream answered with no player (an empty list or an error message)
    return Player(player_data).to_dict()

class PlayerNotFound(Exception):
    """the id is malformed, unknown to the registry, or the upstream has no such player."""


class UpstreamUnavailable(Exception):
    """the upstream call failed (network, quota, or an unexpected response), so we can't say whether the player exists."""


def is_valid_player_id(player_id) -> bool:
    """upstream player ids are numeric. anything else, or an id the registry has never seen, is rejected up front so a
    bad link costs no paid call."""
    return str(player_id).isdigit() and registry.is_known(str(player_id))


def get_player_by_id_transformed(player_id):
    """
    fetches a player by ID from the server and transforms it into a Player object.

    :param player_id: the ID of the player to fetch.
    :return: the player as a dict.
    :raises PlayerNotFound: no such player (checked against the registry before any upstream call).
    :raises UpstreamUnavailable: the upstream call failed or returned something unusable.
    """
    if not is_valid_player_id(player_id):
        raise PlayerNotFound(player_id)
    try:
        player_data = Server.get_player_info(player_id=player_id)
    except Exception as e:
        raise UpstreamUnavailable(str(e)) from e
    body = player_data.get("body") if isinstance(player_data, dict) else None
    if not player_data or body is None:
        raise UpstreamUnavailable("empty upstream response")
    if not (isinstance(body, dict) and body.get("playerID")) and not (isinstance(body, list) and body):
        raise PlayerNotFound(player_id)  # upstream answered, but with no player (e.g. an error message body)
    try:
        return Player(player_data).to_dict()
    except (KeyError, TypeError, ValueError, IndexError) as e:
        raise UpstreamUnavailable(f"unexpected player data: {e}") from e

def _player_game_row(game_id, info, player_id, player_name, season, team_id, participation, fantasy_points):
    """a schedule row for a game the player has no stat line for (bye, did not play, or not yet played)."""
    row = PlayerGame(game_id, info, {
        "playerID": player_id,
        "longName": player_name,
        "season": season,
        "teamID": team_id,
        "teamAbv": info.get("teamAbv"),
        "fantasyPointsDefault": fantasy_points,
        "snapCounts": {},
        "Defense": {},
        "Receiving": {},
        "Rushing": {},
        "Passing": {},
    })
    row.participation = participation
    return row.to_dict()


def get_player_game_stats_transformed(player_id, season):
    """
    builds a player's week-by-week game log for a season: every regular season and playoff game on the schedule of
    the team(s) they played for, labeled by participation:
      - "played":   the player has a stat line for the game
      - "dnp":      the team played but the player did not (injury, inactive, etc.)
      - "bye":      the team had no game that week
      - "upcoming": not completed yet (in-progress seasons)
    works for completed seasons, the season in progress, and seasons where the player has no games yet. traded
    players are followed across teams by date.

    upstream cost: 1 games call + 1 schedule call per team (+1 player info call only when the player has no games),
    all served from the response cache on repeat views.

    :param player_id: the ID of the player to fetch stats for.
    :param season: the season year for which to fetch the stats.
    :return: {"games": [...], "playerId": str, "season": str}
    """
    season = int(season)
    empty = {"games": [], "playerId": player_id, "season": str(season)}

    # 1. games the player has a stat line for. a season with no games yet may come back empty or as an api error.
    try:
        response = Server.get_nfl_games_and_stats_for_player(player_id=player_id, season_year=season)
    except Exception as e:
        print(f"no game stats for player {player_id} in {season}: {e}")
        response = {}
    body = response.get("body") if isinstance(response, dict) else None
    played = {game_id: PlayerGame(game_id, {}, stats) for game_id, stats in body.items()} if isinstance(body, dict) else {}
    chronological = sorted(played.values(), key=lambda g: g.game_id)  # game ids start with yyyymmdd

    # 2. which team the player was on over time: (first game date, team id) spans, in order
    spans = []
    for game in chronological:
        if game.team_id and (not spans or spans[-1][1] != game.team_id):
            spans.append((game.game_id[:8], game.team_id))
    player_name = chronological[0].player_name if chronological else None

    if not spans:
        # no stat lines this season. a past season is simply "no games" (an old team's schedule would be wrong, and
        # costs calls). for the current season, a rostered player gets his current team's schedule (season not
        # started, rookie, injured); a free agent is unsigned. the info request shares its cache entry with the
        # player page's bio request.
        if season < current_season():
            return {**empty, "emptyReason": "no_games"}
        info = Server.get_player_info(player_id=player_id).get("body") or {}
        if isinstance(info, list):
            info = info[0] if info else {}
        if str(info.get("isFreeAgent")) == "True":
            return {**empty, "emptyReason": "unsigned"}
        if not info.get("teamID"):
            return {**empty, "emptyReason": "no_games"}
        spans = [("00000000", info.get("teamID"))]
        player_name = info.get("longName")

    def team_on(date: str) -> str:
        team = spans[0][1]
        for start, team_id in spans:
            if start <= date:
                team = team_id
        return team

    # 3. the schedule of each team, restricted to the dates the player belonged to it
    timeline = []
    for team_id in dict.fromkeys(team_id for _, team_id in spans):
        schedule = (Server.get_nfl_team_schedule(team_id, season).get("body") or {}).get("schedule") or []
        for game in schedule:
            game_id = game.get("gameID", "")
            if game.get("seasonType") == "Preseason" or team_on(game_id[:8]) != team_id:
                continue
            timeline.append((game_id, team_id, game))
    timeline.sort(key=lambda entry: entry[0])

    # 4. one row per schedule game, with bye rows filling regular season gaps
    rows = []
    last_week = 0
    for game_id, team_id, game in timeline:
        week = encode_game_week(game.get("gameWeek"), game.get("seasonType"))
        if game.get("seasonType") == "Regular Season" and week - last_week > 1:
            for bye_week in range(last_week + 1, week):
                rows.append(_player_game_row("Bye", {"gameWeek": str(bye_week)}, player_id, player_name, season,
                                             team_id, "bye", {}))
        if game_id in played:
            player_game = played[game_id]
            player_game.load_data(game)
            rows.append(player_game.to_dict())
        elif game.get("gameStatus") == "Completed":
            rows.append(_player_game_row(game_id, game, player_id, player_name, season, team_id, "dnp",
                                         {"standard": 0, "PPR": 0, "halfPPR": 0}))
        else:
            rows.append(_player_game_row(game_id, game, player_id, player_name, season, team_id, "upcoming", {}))
        last_week = max(last_week, week)

    result = {"games": rows, "playerId": player_id, "season": str(season)}
    if not rows:
        result["emptyReason"] = "no_schedule"
    return result

############################### TEAM TRANSFORMATIONS ###############################

def get_all_nfl_teams_transformed(sort_by="standings", rosters=False, schedules=False, top_performers=True, team_stats=True, team_stats_season=2024):
    """
    fetches all NFL teams from the server and transforms them into a list of Team objects.

    :param sort_by: the attribute to sort the teams by.
    :param rosters: whether to include rosters in the response.
    :param schedules: whether to include schedules in the response.
    :param top_performers: whether to include top performers in the response.
    :param team_stats: whether to include team stats in the response.
    :param team_stats_season: the season for which to fetch team stats.
    :return: a list of Team objects.
    """
    teams = Server.get_nfl_teams(sort_by, rosters, schedules, top_performers, team_stats, team_stats_season)
    return teams

def get_nfl_team_schedule_transformed(team_id, season=2024):
    """
    fetches the NFL team schedule for a specific team and season from the server.

    :param team_id: the ID of the team to fetch the schedule for.
    :param season: the season year for which to fetch the schedule.
    :return: a list of games in the team's schedule.
    """
    team_data = Server.get_nfl_team_schedule(team_id, season)
    return team_data["body"]["schedule"]