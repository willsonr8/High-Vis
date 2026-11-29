import {Table, TableBody, TableCell, TableColumn, TableHeader, TableRow} from "@heroui/react";
import React, {useEffect, useState} from "react";
import {
    DefenseStats,
    FantasyPoints,
    GameStats,
    PassingStats,
    PlayerStatsProps,
    ReceivingStats,
    RushingStats,
    SnapCounts
} from "@/interfaces/playerStats";
import LoadingSpinner from "@/components/shared/LoadingSpinner";

export type StatKey =
    | "encodedGameWeek"
    | "gameId"
    | keyof SnapCounts
    | keyof ReceivingStats
    | keyof RushingStats
    | keyof DefenseStats
    | keyof PassingStats
    | keyof FantasyPoints;

export const columnMap: Record<StatKey, { key: StatKey; label: string }> = {
    // General Game Info
    encodedGameWeek: {key: "encodedGameWeek", label: "Week"},
    gameId: {key: "gameId", label: "Game"},

    // SnapCounts
    defSnap: {key: "defSnap", label: "Def Snaps"},
    defSnapPct: {key: "defSnapPct", label: "Def Snap %"},
    offSnap: {key: "offSnap", label: "Off Snaps"},
    offSnapPct: {key: "offSnapPct", label: "Off Snap %"},
    stSnap: {key: "stSnap", label: "ST Snaps"},
    stSnapPct: {key: "stSnapPct", label: "ST Snap %"},

    // ReceivingStats
    receptions: {key: "receptions", label: "Receptions"},
    recTD: {key: "recTD", label: "Rec TDs"},
    longRec: {key: "longRec", label: "Long Rec"},
    targets: {key: "targets", label: "Targets"},
    recYds: {key: "recYds", label: "Rec Yds"},
    recAvg: {key: "recAvg", label: "Yds/Rec"},
    recTwoPointConversions: {key: "recTwoPointConversions", label: "2pt Rec"},

    // RushingStats
    rushAvg: {key: "rushAvg", label: "Yds/Rush"},
    rushYds: {key: "rushYds", label: "Rush Yds"},
    carries: {key: "carries", label: "Carries"},
    longRush: {key: "longRush", label: "Long Rush"},
    rushTD: {key: "rushTD", label: "Rush TDs"},
    rushTwoPointConversions: {key: "rushTwoPointConversions", label: "2pt Rush"},

    // DefenseStats
    fumblesLost: {key: "fumblesLost", label: "Fumbles Lost"},
    defensiveInterceptions: {key: "defensiveInterceptions", label: "INTs"},
    forcedFumbles: {key: "forcedFumbles", label: "Forced Fumbles"},
    fumbles: {key: "fumbles", label: "Fumbles"},
    fumblesRecovered: {key: "fumblesRecovered", label: "Fumbles Recovered"},
    totalTackles: {key: "totalTackles", label: "Total Tackles"},
    defTD: {key: "defTD", label: "Def TDs"},
    soloTackles: {key: "soloTackles", label: "Solo Tackles"},
    tfl: {key: "tfl", label: "TFL"},
    qbHits: {key: "qbHits", label: "QB Hits"},
    sacks: {key: "sacks", label: "Sacks"},
    passDeflections: {key: "passDeflections", label: "Pass Deflections"},
    twoPointConversionReturns: {key: "twoPointConversionReturns", label: "2pt Returns"},

    // PassingStats
    passYds: {key: "passYds", label: "Pass Yds"},
    passTD: {key: "passTD", label: "Pass TDs"},
    passInt: {key: "passInt", label: "INTs"},
    passCmp: {key: "passCmp", label: "Completions"},
    passAtt: {key: "passAtt", label: "Attempts"},
    longPass: {key: "longPass", label: "Long Pass"},
    passRating: {key: "passRating", label: "Rating"},
    passTwoPointConversions: {key: "passTwoPointConversions", label: "2pt Pass"},
    passAvg: {key: "passAvg", label: "Yds/Attempt"},
    qbr: {key: "qbr", label: "QBR"},
    rtg: {key: "rtg", label: "RTG"},
    sacked: {key: "sacked", label: "Sacked"},

    // FantasyPoints
    PPR: {key: "PPR", label: "PPR Points"},
    halfPPR: {key: "halfPPR", label: "halfPPR Points"},
    standard: {key: "standard", label: "standard Points"}
};

type Position = "QB" | "RB" | "WR" | "DEF";

const positionColumns: Record<Position, StatKey[]> = {
  QB: [
    "encodedGameWeek", "gameId", "PPR", "passCmp", "passAtt", "passYds", "passTD", "passTwoPointConversions", "passInt", "passAvg", "longPass",
    "sacked", "qbr", "passRating", "rtg",
    "carries", "rushYds", "rushTD", "rushAvg", "longRush", "rushTwoPointConversions",
    "fumbles", "fumblesLost",
    "targets", "receptions", "recYds", "recTD", "recAvg"
  ],
  RB: [
    "encodedGameWeek", "gameId", "PPR", "carries", "rushYds", "rushTD", "rushAvg", "longRush", "rushTwoPointConversions",
    "targets", "receptions", "recYds", "recTD", "recTwoPointConversions", "recAvg", "longRec",
    "fumbles", "fumblesLost",
    "passCmp", "passAtt", "passYds", "passTD", "passTwoPointConversions", "passInt", "passAvg", "longPass",
  ],
  WR: [
    "encodedGameWeek", "gameId", "PPR", "targets", "receptions", "recYds", "recTD", "recTwoPointConversions", "recAvg", "longRec",
    "carries", "rushYds", "rushTD", "rushAvg", "longRush", "rushTwoPointConversions",
    "fumbles", "fumblesLost",
    "passCmp", "passAtt", "passYds", "passTD", "passTwoPointConversions", "passInt", "passAvg", "longPass",
  ],
  DEF: [
    "encodedGameWeek", "gameId", "PPR", "totalTackles", "soloTackles", "sacks", "tfl", "qbHits",
    "defensiveInterceptions", "forcedFumbles", "fumblesRecovered",
    "passDeflections", "defTD", "twoPointConversionReturns"
  ]
};

const PARTICIPATION_TAGS: Partial<Record<GameStats["participation"], string>> = {
    dnp: "DNP",
    upcoming: "Upcoming",
};

function getStatValue(item: GameStats, key: StatKey): React.ReactNode {
    if (key == "encodedGameWeek") {
        return item["gameWeek"]
    }
    if (key == "gameId") {
        if (item.participation === "bye") {
            return "Bye"
        }
        const matchup = item.teamAbvAway + " @ " + item.teamAbvHome
        const tag = PARTICIPATION_TAGS[item.participation]
        return tag ? (
            <span className={"game-cell"}>
                {matchup}<span className={`participation-tag participation-tag--${item.participation}`}>{tag}</span>
            </span>
        ) : matchup
    }
    // byes, games the player missed and games not played yet have no stat line: show a dash rather than zeros,
    // so a missed game can't be mistaken for a zero-point game.
    if (item.participation !== "played") {
        return "–"
    }
    if (key in item) {
        if ((item as any)[key] == undefined) {
            return "0";
        }
        else {
            return (item as any)[key];
        }
    }
    for (const nested of ["Defense", "Rushing", "Receiving", "Passing", "snapCounts", "fantasyPoints"]) {
        if ((item as any)[nested] && key in (item as any)[nested]) {
            if ((item as any)[nested][key] == undefined) {
                return "0"
            }
            else {
                return (item as any)[nested][key]
            }
        }
    }
    return ""
}

// the week and matchup columns are locked while the table scrolls sideways. their widths are set in css
// (.game-log__week / .game-log__game) so the matchup column's sticky offset always equals the week column's width.
const cellClass = (key: StatKey) =>
    key === "encodedGameWeek" ? "game-log__week" : key === "gameId" ? "game-log__game" : "game-log__stat";

export function getColumnsForPosition(position: string): { key: StatKey; label: string }[] {
    let keys: StatKey[] = positionColumns[position as Position] ?? positionColumns["WR"];
    return keys.filter((key) => key in columnMap).map((key) => columnMap[key]);
}

export default function RenderNewTable({ playerStats }: PlayerStatsProps) {
    const [loading, setLoading] = useState(true);
    const [position, setPosition] = useState("WR");
    const [columns, setColumns] = useState<{ key: StatKey; label: string }[]>([]);
    const [games, setGames] = useState<GameStats[]>([]);

    useEffect(() => {
        setLoading(true)

        const newPosition = playerStats.position;
        const newGames = playerStats.games;
        const newCols = getColumnsForPosition(newPosition);

        setPosition(newPosition);
        setGames(newGames);
        setColumns(newCols);

        setLoading(false)
    }, [playerStats]);

    if (loading) return <LoadingSpinner size="sm"/>;
    return (
        <Table aria-label="Game log" classNames={{wrapper: "game-log__wrapper", table: "game-log"}}>
            <TableHeader columns={columns}>
                {columns.map((column) => (
                    <TableColumn key={column.key} className={cellClass(column.key)}>
                        {column.label}
                    </TableColumn>
                ))}
            </TableHeader>
            <TableBody items={games}>
                {(item) => (
                    <TableRow className={`table-row table-row--${item.participation}`} key={`${item.gameId}-${item.encodedGameWeek}`}>
                        {columns.map((col) => (
                            <TableCell key={col.key} className={cellClass(col.key)}>
                                {getStatValue(item, col.key)}
                            </TableCell>
                        ))}
                    </TableRow>
                )}
            </TableBody>
        </Table>
    );
};