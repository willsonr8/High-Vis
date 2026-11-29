import datetime

# earliest season the upstream api serves game-by-game player stats for
MIN_SUPPORTED_SEASON = 2022

# the new season takes over on august 1, before preseason and well before week 1 kickoff (early september), so the
# new schedule (all games upcoming) is browsable as soon as it exists. january/february playoff games still belong
# to the previous season, and march-july shows the season that just ended.
SEASON_START_MONTH = 8


def current_season(today: datetime.date | None = None) -> int:
    """the nfl season currently in progress (or most recently completed, during the offseason)."""
    today = today or datetime.date.today()
    return today.year if today.month >= SEASON_START_MONTH else today.year - 1


def player_seasons(experience: int | None, last_game_played: str | None = None,
                   today: datetime.date | None = None) -> list[int]:
    """
    seasons a player has data for, newest first, clamped to what the api supports.

    `experience` is the api's accrued season count (rookies "R" -> 0). it only counts the current season once the
    player has played a regular season game in it: a 2025 rookie playing in 2026 is at 2 (2025 + 2026), but one on a
    practice squad or unsigned is still at 1 (2025 only), as are veterans like a 6th-year player sitting out. so for a
    player with no regular season game yet this season, the count is taken to end at last season, with the current
    season listed on top of it. at worst that adds one season the player has no games in (shown as "didn't play").
    """
    latest = current_season(today)
    seasons = max(experience or 1, 1)
    first = latest - seasons + 1 if played_regular_season_game(last_game_played, latest) else latest - seasons
    return list(range(latest, max(first, MIN_SUPPORTED_SEASON) - 1, -1))


def played_regular_season_game(last_game_played: str | None, season: int) -> bool:
    """whether a player's last game is a regular season (or playoff) game of `season`. preseason games (august) don't
    count: the api doesn't accrue a season for them."""
    date = (last_game_played or "")[:8]
    if not date.isdigit():
        return False
    year, month = int(date[:4]), int(date[4:6])
    return (year == season and month >= 9) or (year == season + 1 and month < SEASON_START_MONTH)


def game_season(game_id: str) -> int | None:
    """the season a game belongs to, from an id like 20241020_KC@SF (january-july games belong to the prior season)."""
    date = (game_id or "")[:8]
    if not date.isdigit():
        return None
    year, month = int(date[:4]), int(date[4:6])
    return year if month >= SEASON_START_MONTH else year - 1


# roster status shown in search and on the player page. the api has no "retired" flag, only isFreeAgent (on no
# roster), so "inactive" is deliberately loose: an unsigned player with no game in the current or previous season.
ACTIVE, FREE_AGENT, INACTIVE = "active", "free_agent", "inactive"


def player_status(is_free_agent, last_game_played: str | None, today: datetime.date | None = None) -> str:
    if str(is_free_agent) != "True":
        return ACTIVE
    season = game_season(last_game_played or "")
    if season is not None and season >= current_season(today) - 1:
        return FREE_AGENT
    return INACTIVE
