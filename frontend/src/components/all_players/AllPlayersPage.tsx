import React, {useCallback, useEffect, useMemo, useState} from "react";
import {Pagination, Tab, Tabs} from "@heroui/react";
import {ArrowPathIcon, CalendarDaysIcon, ExclamationTriangleIcon, FunnelIcon} from "@heroicons/react/24/outline";
import {getAllPlayersSeason, getAllPlayersWeek} from "@/api/ApiCalls";
import {LeagueView, WeekStatus} from "@/interfaces/allPlayers";
import LeagueTable, {LeagueRow, positionLabel, SEASON_COLUMNS, weekColumns} from "@/components/all_players/LeagueTable";
import PickerSelect from "@/components/shared/PickerSelect";
import SeasonSelect from "@/components/player_name/Select";
import LoadingSpinner from "@/components/shared/LoadingSpinner";
import EmptyState from "@/components/shared/EmptyState";
import {getCurrentSeason} from "@/utils/season";
import {getFullTeamName} from "@/utils/fullTeamNameMap";

const PAGE_SIZE = 50;
const ALL = "all";
const SEASON_TAB = "season";
const POSITIONS = ["QB", "RB", "WR", "TE", "PK"];

const WEEK_STATUS_LABELS: Partial<Record<WeekStatus, string>> = {
    in_progress: "Live",
    upcoming: "Upcoming",
};

/** a tab is "season" or a week number; views are cached per season and tab. */
const viewKey = (season: number, tab: string) => `${season}:${tab}`;

function emptyMessage(view: LeagueView): string {
    if (view.kind === "season") return `No ${view.season} games have been played yet.`;
    if (view.status === "no_games") return `There are no games in week ${view.week} of ${view.season}.`;
    if (view.status === "upcoming" || view.status === "in_progress") {
        return `Projections for week ${view.week} aren't available yet. Check back closer to kickoff.`;
    }
    return `No stats were recorded in week ${view.week} of ${view.season}.`;
}

export default function AllPlayersPage(): React.JSX.Element {
    const [season, setSeason] = useState(getCurrentSeason());
    const [tab, setTab] = useState(SEASON_TAB);
    // views already loaded: switching back to one is instant and makes no request
    const [views, setViews] = useState<Record<string, LeagueView>>({});
    const [failed, setFailed] = useState<Record<string, boolean>>({});
    const [position, setPosition] = useState(ALL);
    const [team, setTeam] = useState(ALL);
    const [page, setPage] = useState(1);

    const key = viewKey(season, tab);
    const view = views[key] ?? null;
    const error = failed[key] ?? false;
    const loading = !view && !error;

    useEffect(() => {
        if (view || error) return;
        let cancelled = false;
        const request = tab === SEASON_TAB ? getAllPlayersSeason(season) : getAllPlayersWeek(season, Number(tab));
        request.then((result) => {
            if (cancelled) return;
            if (result.status === "ok") setViews((prev) => ({...prev, [key]: result.data}));
            else setFailed((prev) => ({...prev, [key]: true}));
        });
        // a slow response for a tab the user already left must not land in the newer one's place
        return () => {
            cancelled = true;
        };
    }, [key, season, tab, view, error]);

    const retry = useCallback(() => setFailed((prev) => ({...prev, [key]: false})), [key]);

    // the week list and season list come from any view of this season already loaded
    const seasonInfo = view ?? Object.values(views).find((v) => v.season === season) ?? null;
    const weeks = seasonInfo?.weeks ?? [];
    const seasons = Object.values(views).find((v) => v.seasons.length)?.seasons ?? [getCurrentSeason()];

    const teamOptions = useMemo(() => {
        const teams = new Set<string>();
        Object.values(views).forEach((v) => v.season === season && v.players.forEach((p) => p.team && teams.add(p.team)));
        return [{key: ALL, label: "All teams"},
            ...[...teams].sort().map((t) => ({key: t, label: getFullTeamName(t) ?? t}))];
    }, [views, season]);
    const positionOptions = [{key: ALL, label: "All positions"}, ...POSITIONS.map((p) => ({key: p, label: positionLabel(p)}))];

    const rows: LeagueRow[] = useMemo(() => {
        const players: LeagueRow[] = view?.players ?? [];
        return players.filter((p) => (position === ALL || p.pos === position) && (team === ALL || p.team === team));
    }, [view, position, team]);
    const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    const currentPage = Math.min(page, pages);
    const pageRows = rows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

    // a new tab, season or filter starts again at page 1
    const resetting = <T, >(set: (value: T) => void) => (value: T) => {
        set(value);
        setPage(1);
    };

    const columns = view?.kind === "week" ? weekColumns(view.hasProjections) : SEASON_COLUMNS;
    const label = tab === SEASON_TAB ? `${season} season` : `Week ${tab}`;

    return (
        <div className="all-players">
            <div className="all-players__card shadow-small">
                <div className="all-players__header">
                    <h1 className="all-players__title">All Players</h1>
                    <div className="all-players__filters">
                        <SeasonSelect seasons={seasons} year={String(season)}
                                      setYear={resetting((y: string) => setSeason(Number(y)))}/>
                        <PickerSelect options={positionOptions} value={position} onChange={resetting(setPosition)}
                                      aria-label="Position"/>
                        <PickerSelect options={teamOptions} value={team} onChange={resetting(setTeam)} aria-label="Team"/>
                    </div>
                </div>

                <Tabs aria-label="Season or week" variant="underlined" color="secondary" selectedKey={tab}
                      onSelectionChange={(k) => resetting(setTab)(String(k))}
                      classNames={{base: "all-players__tabs", tabList: "all-players__tab-list", tab: "all-players__tab",
                          cursor: "all-players__tab-cursor"}}>
                    {[
                        <Tab key={SEASON_TAB} title="Season"/>,
                        ...weeks.map(({week, status}) => (
                            <Tab key={String(week)} title={
                                <span className="all-players__tab-title">
                                    Wk {week}
                                    {WEEK_STATUS_LABELS[status] &&
                                        <span className={`all-players__week-status all-players__week-status--${status}`}
                                              title={WEEK_STATUS_LABELS[status]} aria-label={WEEK_STATUS_LABELS[status]}/>}
                                </span>
                            }/>
                        )),
                    ]}
                </Tabs>

                {loading ? (
                    <LoadingSpinner label={`Loading ${label.toLowerCase()} stats...`}/>
                ) : error || !view ? (
                    <EmptyState icon={ExclamationTriangleIcon} tone="warning"
                                message={`Couldn't load ${label.toLowerCase()} stats. Please try again in a moment.`}>
                        <button type="button" className="empty-state__button" onClick={retry}>
                            <ArrowPathIcon aria-hidden="true"/>Try again
                        </button>
                    </EmptyState>
                ) : view.players.length === 0 ? (
                    <EmptyState icon={CalendarDaysIcon} message={emptyMessage(view)}/>
                ) : (
                    <>
                        {view.failedGames > 0 && (
                            <p className="all-players__notice" role="status">
                                <ExclamationTriangleIcon aria-hidden="true"/>
                                {view.failedGames === 1 ? "1 game" : `${view.failedGames} games`} couldn&apos;t be
                                loaded, so some players are missing. Reload the page to try again.
                            </p>
                        )}
                        {rows.length === 0 ? (
                            <EmptyState icon={FunnelIcon} message="No players match these filters."/>
                        ) : (
                            <>
                                <LeagueTable columns={columns} rows={pageRows} label={`${label} player stats`}
                                             firstRank={(currentPage - 1) * PAGE_SIZE + 1}/>
                                {pages > 1 && (
                                    <div className="all-players__pagination">
                                        <Pagination total={pages} page={currentPage} onChange={setPage}
                                                    color="secondary" size="sm" showControls isCompact/>
                                    </div>
                                )}
                            </>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}
