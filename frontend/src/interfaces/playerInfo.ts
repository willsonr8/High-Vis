import {RushingStats, ReceivingStats, PassingStats, DefenseStats} from "./playerStats"

interface Injury {
    description: string;
    designation: string;
    injDate: string;
    injReturnDate: string;
}

export interface PlayerInfo {
    age: string;
    birthday: string;
    espnHeadshot: string;
    experience: string;
    gamesPlayed: string;
    height: string;
    injury: Injury;
    isFreeAgent: boolean;
    jerseyNum: string;
    lastGamePlayed: string;
    name: string;
    playerId: string;
    position: string;
    /** seasons with data for this player, newest first (from the backend). */
    seasons?: number[];
    /** roster status from the backend: "active" (on a roster), "free_agent", or "inactive". */
    status?: "active" | "free_agent" | "inactive";
    school: string;
    stats: {
        RushingStats: RushingStats;
        ReceivingStats: ReceivingStats;
        PassingStats: PassingStats;
        DefenseStats: DefenseStats;
    }
    teamAbv: string;
    teamID: string;
    weight: string;
}

export interface PlayerInfoProp {
    player: PlayerInfo;
}

export interface PlayerInfoError {

}