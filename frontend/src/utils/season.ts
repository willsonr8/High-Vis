// mirrors backend/constants.py: the new season takes over on august 1 (ahead of week 1 kickoff); january-july belong
// to the previous season (the playoffs, then the offseason).
const SEASON_START_MONTH = 8;

export function getCurrentSeason(today: Date = new Date()): number {
    return today.getMonth() + 1 >= SEASON_START_MONTH ? today.getFullYear() : today.getFullYear() - 1;
}

/** the backend's per-player season list (newest first), or just the current season if it's missing. */
export function getPlayerSeasons(seasons?: number[] | null): number[] {
    return seasons && seasons.length ? seasons : [getCurrentSeason()];
}
