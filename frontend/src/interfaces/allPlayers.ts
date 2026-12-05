import {Participation} from "@/interfaces/playerStats";

/** mirrors STAT_FIELDS in backend/server/all_players.py. */
export interface LeagueStatLine {
    passCmp: number;
    passAtt: number;
    passYds: number;
    passTD: number;
    passInt: number;
    carries: number;
    rushYds: number;
    rushTD: number;
    receptions: number;
    targets: number;
    recYds: number;
    recTD: number;
}

export type LeagueStatKey = keyof LeagueStatLine;

export interface LeaguePoints {
    ppr: number;
    halfPpr: number;
    standard: number;
}

/** a team's game in the selected week, from that player's side. */
export interface LeagueGame {
    gameId: string;
    opponent: string;
    isHome: boolean;
    gameTimeEpoch?: string;
}

interface LeaguePlayerBase {
    playerId: string;
    name: string;
    /** the api's position: QB, RB, WR, TE or PK (kicker). empty when unknown. */
    pos: string;
    team: string;
}

/** a player whose game this week is over: actual stats (projection attached while the week is still going). */
export interface WeekPlayedRow extends LeaguePlayerBase {
    participation: Extract<Participation, "played">;
    game: LeagueGame;
    stats: LeagueStatLine;
    points: LeaguePoints;
    projectedPpr: number | null;
}

/** a player whose game hasn't finished: projection only. */
export interface WeekUpcomingRow extends LeaguePlayerBase {
    participation: Extract<Participation, "upcoming">;
    game: LeagueGame;
    stats: null;
    points: { [K in keyof LeaguePoints]: null };
    projectedPpr: number | null;
}

export type WeekPlayerRow = WeekPlayedRow | WeekUpcomingRow;

export interface SeasonPlayerRow extends LeaguePlayerBase {
    gamesPlayed: number;
    stats: LeagueStatLine;
    points: LeaguePoints;
    pprPerGame: number;
}

/** completed: every game final; upcoming: none played; in_progress: some of each. */
export type WeekStatus = "completed" | "in_progress" | "upcoming";

export interface WeekSummary {
    week: number;
    status: WeekStatus;
}

interface LeagueViewBase {
    season: number;
    /** completed games whose box score couldn't be loaded, so their players are missing. */
    failedGames: number;
    weeks: WeekSummary[];
    /** seasons the backend serves, newest first. */
    seasons: number[];
}

export interface SeasonView extends LeagueViewBase {
    kind: "season";
    players: SeasonPlayerRow[];
}

export interface WeekView extends LeagueViewBase {
    kind: "week";
    week: number;
    status: WeekStatus | "no_games";
    hasProjections: boolean;
    players: WeekPlayerRow[];
}

export type LeagueView = SeasonView | WeekView;
