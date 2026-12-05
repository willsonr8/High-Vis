import React from "react";
import Link from "next/link";
import {Table, TableBody, TableCell, TableColumn, TableHeader, TableRow} from "@heroui/react";
import {LeagueGame, LeagueStatKey, SeasonPlayerRow, WeekPlayerRow} from "@/interfaces/allPlayers";
import {getTeamName} from "@/utils/teamMap";

export type LeagueRow = SeasonPlayerRow | WeekPlayerRow;

type ColumnKey = "rank" | "player" | "pos" | "team" | "game" | "gamesPlayed" | "ppr" | "projectedPpr" | "pprPerGame"
    | LeagueStatKey;

interface Column {
    key: ColumnKey;
    label: string;
}

const STAT_COLUMNS: Column[] = [
    {key: "passYds", label: "Pass Yds"},
    {key: "passTD", label: "Pass TD"},
    {key: "passInt", label: "INT"},
    {key: "carries", label: "Carries"},
    {key: "rushYds", label: "Rush Yds"},
    {key: "rushTD", label: "Rush TD"},
    {key: "receptions", label: "Rec"},
    {key: "targets", label: "Targets"},
    {key: "recYds", label: "Rec Yds"},
    {key: "recTD", label: "Rec TD"},
];

const LEAD_COLUMNS: Column[] = [
    {key: "rank", label: "#"},
    {key: "player", label: "Player"},
    {key: "pos", label: "Pos"},
    {key: "team", label: "Team"},
];

export const SEASON_COLUMNS: Column[] = [
    ...LEAD_COLUMNS,
    {key: "gamesPlayed", label: "GP"},
    {key: "ppr", label: "PPR"},
    {key: "pprPerGame", label: "PPR/G"},
    ...STAT_COLUMNS,
];

export function weekColumns(hasProjections: boolean): Column[] {
    return [
        ...LEAD_COLUMNS,
        {key: "game", label: "Opp"},
        {key: "ppr", label: "PPR"},
        ...(hasProjections ? [{key: "projectedPpr", label: "Proj"} as Column] : []),
        ...STAT_COLUMNS,
    ];
}

/** the api calls kickers "PK". */
export const positionLabel = (pos: string) => (pos === "PK" ? "K" : pos || "–");

const points = (value: number | null | undefined) => (value === null || value === undefined ? "–" : value.toFixed(1));

const kickoff = (epoch?: string) => {
    const seconds = Number(epoch);
    if (!seconds) return null;
    return new Date(seconds * 1000).toLocaleString(undefined, {weekday: "short", hour: "numeric", minute: "2-digit"});
};

function TeamCell({team}: { team: string }) {
    const slug = getTeamName(team);
    return (
        <span className="league-table__team">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {slug && <img src={`/team_logos/${slug}-logo.png`} alt="" aria-hidden="true"/>}
            {team || "–"}
        </span>
    );
}

function GameCell({game, upcoming}: { game: LeagueGame; upcoming: boolean }) {
    const time = upcoming ? kickoff(game.gameTimeEpoch) : null;
    return (
        <span className="game-cell">
            {game.isHome ? "vs" : "@"} {game.opponent}
            {upcoming && <span className="participation-tag participation-tag--upcoming">{time ?? "Upcoming"}</span>}
        </span>
    );
}

function cellValue(row: LeagueRow, key: ColumnKey, rank: number): React.ReactNode {
    switch (key) {
        case "rank":
            return rank;
        case "player":
            return <Link href={`/players?player-id=${encodeURIComponent(row.playerId)}`} className="league-table__name">{row.name}</Link>;
        case "pos":
            return positionLabel(row.pos);
        case "team":
            return <TeamCell team={row.team}/>;
        case "game":
            return "game" in row ? <GameCell game={row.game} upcoming={row.participation === "upcoming"}/> : null;
        case "gamesPlayed":
            return "gamesPlayed" in row ? row.gamesPlayed : null;
        case "ppr":
            return points(row.points.ppr);
        case "pprPerGame":
            return "pprPerGame" in row ? points(row.pprPerGame) : null;
        case "projectedPpr":
            return "projectedPpr" in row ? points(row.projectedPpr) : null;
        default:
            // players yet to play have no stat line: a dash, so it can't be read as a zero
            return row.stats ? row.stats[key] : "–";
    }
}

const cellClass = (key: ColumnKey) =>
    key === "rank" ? "league-table__rank" : key === "player" ? "league-table__player" :
        key === "ppr" ? "league-table__stat league-table__points" : "league-table__stat";

interface LeagueTableProps {
    columns: Column[];
    rows: LeagueRow[];
    /** rank of the first row (rows are one page of the filtered list). */
    firstRank: number;
    label: string;
}

export default function LeagueTable({columns, rows, firstRank, label}: LeagueTableProps) {
    return (
        <Table aria-label={label} classNames={{wrapper: "league-table__wrapper", table: "league-table"}}>
            <TableHeader columns={columns}>
                {(column) => <TableColumn key={column.key} className={cellClass(column.key)}>{column.label}</TableColumn>}
            </TableHeader>
            <TableBody items={rows.map((row, i) => ({row, rank: firstRank + i}))}>
                {({row, rank}) => (
                    <TableRow key={row.playerId}
                              className={`table-row ${"participation" in row ? `table-row--${row.participation}` : ""}`}>
                        {(columnKey) => (
                            <TableCell className={cellClass(columnKey as ColumnKey)}>
                                {cellValue(row, columnKey as ColumnKey, rank)}
                            </TableCell>
                        )}
                    </TableRow>
                )}
            </TableBody>
        </Table>
    );
}
