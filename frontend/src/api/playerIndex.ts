import axios from "axios";
import {API_URL} from "@/api/ApiCalls";

/**
 * client-side player search index.
 *
 * the full list is fetched from our backend at most once per browser per day (localStorage, plus the browser http
 * cache via the backend's Cache-Control header), and every keystroke is filtered locally. typing in a search box
 * therefore never makes a network request, and never reaches the paid upstream api.
 */

export type RosterStatus = "free_agent" | "inactive";

/** label shown instead of a team for players on no roster (search dropdown and player overview). */
export const ROSTER_STATUS_LABELS: Record<RosterStatus, string> = {
    free_agent: "Free Agent",
    inactive: "Inactive",
};

export interface PlayerIndexEntry {
    id: string;
    name: string;
    pos: string;
    team: string;
    /** present only for players on no roster: free agents, and "inactive" (unsigned with no recent games). */
    status?: RosterStatus;
}

export interface SearchablePlayer extends PlayerIndexEntry {
    /** normalized full name, used for exact-match lookups. */
    key: string;
    /** normalized name words, used for prefix matching. */
    words: string[];
}

// bump INDEX_VERSION whenever the index's contents or shape change: it renames the localStorage key and busts the
// browser http cache (the endpoint is cached for 24h), so every client fetches the new index once.
const INDEX_VERSION = 3;
const STORAGE_KEY = `beacon:player-index:v${INDEX_VERSION}`;
const TTL_MS = 24 * 60 * 60 * 1000;

let memo: SearchablePlayer[] | null = null;
let inflight: Promise<SearchablePlayer[]> | null = null;

/**
 * lowercases, strips accents and punctuation so "Ja'Marr" matches "jam" and "St. Brown" matches "st brown".
 * hyphens split words, so "Amon-Ra" matches both "amon ra" and "ra".
 */
export const normalize = (s: string) =>
    s.normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase()
        .replace(/-/g, " ")
        .replace(/[^a-z0-9\s]/g, "")
        .replace(/\s+/g, " ")
        .trim();

function prepare(entries: PlayerIndexEntry[]): SearchablePlayer[] {
    return entries
        .map((e) => {
            const key = normalize(e.name);
            return {...e, key, words: key.split(" ")};
        })
        .sort((a, b) => a.name.localeCompare(b.name, "en", {sensitivity: "base"}));
}

function readStored(): PlayerIndexEntry[] | null {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || Date.now() - parsed.savedAt > TTL_MS || !Array.isArray(parsed.entries) || !parsed.entries.length) {
            return null;
        }
        return parsed.entries;
    } catch {
        return null;
    }
}

function writeStored(entries: PlayerIndexEntry[]) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({savedAt: Date.now(), entries}));
    } catch {
        // storage full or blocked (private mode): the in-memory copy still serves this page session.
    }
}

/** the index if it is already loaded in this tab, without triggering a fetch. */
export const getLoadedPlayerIndex = () => memo;

/**
 * loads the index once per tab. concurrent callers (e.g. the homepage search and the navbar mini search) share one
 * in-flight request. an empty or failed response is not memoized, so a later call can retry.
 */
export function loadPlayerIndex(): Promise<SearchablePlayer[]> {
    if (memo) return Promise.resolve(memo);
    if (inflight) return inflight;

    const stored = readStored();
    if (stored) {
        memo = prepare(stored);
        return Promise.resolve(memo);
    }

    inflight = axios
        .get<PlayerIndexEntry[]>(`${API_URL}/player/search_index?v=${INDEX_VERSION}`)
        .then((res) => {
            const entries = Array.isArray(res.data) ? res.data : [];
            if (!entries.length) throw new Error("Player index is empty");
            writeStored(entries);
            memo = prepare(entries);
            return memo;
        })
        .finally(() => {
            inflight = null;
        });
    return inflight;
}

/**
 * players whose name words start with every query token, in alphabetical order.
 * "jo al" matches "Josh Allen"; "allen" matches "Josh Allen" and "Keenan Allen".
 */
export function searchPlayers(index: SearchablePlayer[], query: string, limit = 50): SearchablePlayer[] {
    const tokens = normalize(query).split(" ").filter(Boolean);
    if (!tokens.length) return [];
    const results: SearchablePlayer[] = [];
    for (const player of index) {
        if (tokens.every((t) => player.words.some((w) => w.startsWith(t)))) {
            results.push(player);
            if (results.length >= limit) break;
        }
    }
    return results;
}

/** a player whose full name exactly matches the query, ignoring case/punctuation/accents. */
export function findExactMatch(index: SearchablePlayer[], query: string): SearchablePlayer | undefined {
    const key = normalize(query);
    return key ? index.find((p) => p.key === key) : undefined;
}
