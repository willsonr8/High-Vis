import axios from "axios";
import {PlayerInfoProp} from "@/interfaces/playerInfo";
import {SeasonView, WeekView} from "@/interfaces/allPlayers";

export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

// failures here are all handled in the ui (an error card or a not-found page), so they're logged as warnings.
// console.error would also raise next's dev error overlay for what is an expected, handled outcome.

/** a player lookup: the player, a definite "no such player", or a failure worth retrying. */
export type PlayerLookup =
    | { status: "ok"; data: PlayerInfoProp }
    | { status: "not_found" }
    | { status: "error" };

async function lookupPlayer(url: string): Promise<PlayerLookup> {
    try {
        const response = await axios.get(url);
        return response.data?.player ? {status: "ok", data: response.data} : {status: "not_found"};
    } catch (error) {
        if (axios.isAxiosError(error) && error.response?.status === 404) {
            return {status: "not_found"};
        }
        console.warn("Failed to get player information", error);
        return {status: "error"};
    }
}

export const getPlayerBio = (playerName: string) =>
    lookupPlayer(`${API_URL}/player/name/${encodeURIComponent(playerName)}`);

export const getPlayerById = (playerID: string) =>
    lookupPlayer(`${API_URL}/player/id/${encodeURIComponent(playerID)}`);

export const getFantasyPlayerStats = async (playerID: string, year: string) => {
    try {
        const response = await axios.get(`${API_URL}/player/id/${playerID}/player_stats/${year}`);
        return response.data;
    } catch (error) {
        console.warn("Failed to get fantasy stats", error);
        return null;
    }
};

/** an All Players view: the data, or a failure worth retrying. */
export type LeagueLookup<T> = { status: "ok"; data: T } | { status: "error" };

async function lookupLeague<T>(url: string, kind: string): Promise<LeagueLookup<T>> {
    try {
        const response = await axios.get(url);
        return {status: "ok", data: {...response.data, kind} as T};
    } catch (error) {
        console.warn("Failed to get all players", error);
        return {status: "error"};
    }
}

/** regular season totals for every fantasy-relevant player, ranked by PPR points. */
export const getAllPlayersSeason = (season: number) =>
    lookupLeague<SeasonView>(`${API_URL}/player/all_players/${season}`, "season");

/** one week: actual stats for finished games, projections for the rest. */
export const getAllPlayersWeek = (season: number, week: number) =>
    lookupLeague<WeekView>(`${API_URL}/player/all_players/${season}/week/${week}`, "week");
