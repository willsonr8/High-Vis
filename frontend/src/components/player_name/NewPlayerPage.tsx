import React, {useEffect, useState} from "react";
import {PlayerInfoProp} from "@/interfaces/playerInfo";
import {NewPlayerStats, PlayerStats} from "@/interfaces/playerStats";
import SeasonSelect from "@/components/player_name/Select";
import RenderNewTable, {StatKey} from "@/components/player_name/NewTable"
import DataToggle from "@/components/player_name/DataToggle";
import RenderLineChart from "@/components/player_name/LineChart";
import {getFantasyPlayerStats} from "@/api/ApiCalls";
import PlayerHeader from "@/components/player_name/PlayerHeader";
import LoadingSpinner from "@/components/shared/LoadingSpinner";
import {getPlayerSeasons} from "@/utils/season";
import EmptyState from "@/components/shared/EmptyState";
import {CalendarDaysIcon, ExclamationTriangleIcon, NoSymbolIcon, UserMinusIcon} from "@heroicons/react/24/outline";

/** why a season has no rows, as an icon plus message (#51). */
function emptySeason(reason: PlayerStats["emptyReason"], name: string, year: string) {
    switch (reason) {
        case "unsigned":
            return {icon: UserMinusIcon, message: `${name} isn't signed to an NFL team for the ${year} season.`};
        case "no_games":
            return {icon: NoSymbolIcon, message: `${name} didn't play in any games in ${year}.`};
        default:
            return {icon: CalendarDaysIcon, message: `The ${year} schedule hasn't been posted yet.`};
    }
}

// the page is keyed by player id (see app/players/page.tsx), so all state here is per player.
export default function NewPlayerPage({ player } : PlayerInfoProp): React.JSX.Element {
    const seasons = getPlayerSeasons(player.seasons);
    const [year, setYear] = useState<string>(String(seasons[0]));
    // seasons already loaded for this player: switching back to one is instant and makes no request
    const [seasonData, setSeasonData] = useState<Record<string, PlayerStats>>({});
    const [error, setError] = useState(false);
    // owned here (not inside the toggle) so the toggle and chart can never disagree after a remount or season switch
    const [selectionKey, setSelectionKey] = useState<StatKey>("PPR");
    const loadedForYear = seasonData[year] ?? null;
    const loading = !loadedForYear && !error;
    const alreadyLoaded = Boolean(loadedForYear);

    useEffect(() => {
        if (alreadyLoaded) return;
        let cancelled = false;
        getFantasyPlayerStats(player.playerId, year)
            .then((response) => {
                if (cancelled) return;
                if (!response) {
                    setError(true);
                    return;
                }
                const stats = NewPlayerStats(response);
                stats.position = player.position;
                stats.season = year;
                setError(false);
                setSeasonData((prev) => ({...prev, [year]: stats}));
            })
            .catch(() => {
                if (!cancelled) setError(true);
            });
        // a slow response for a season the user already switched away from must not overwrite the newer one
        return () => {
            cancelled = true;
        };
    }, [player.playerId, player.position, year, alreadyLoaded]);

    const changeYear = (next: string) => {
        setError(false);
        setYear(next);
    };

    const seasonPicker = <SeasonSelect seasons={seasons} year={year} setYear={changeYear}/>;

    return (
        <div>
            <div className={"container-1"}>
                <PlayerHeader player={player}/>
            </div>
            <div className={"container-2"}>
                <div className={"data-table shadow-small"}>
                    <div className={"select-container"}>{seasonPicker}</div>
                    {loading ? (
                        <LoadingSpinner label={`Loading ${year} game log...`}/>
                    ) : error || !loadedForYear ? (
                        <EmptyState icon={ExclamationTriangleIcon} tone="warning" message={`Couldn't load ${year} stats. Please try again later.`}/>
                    ) : loadedForYear.games.length === 0 ? (
                        <EmptyState {...emptySeason(loadedForYear.emptyReason, player.name, year)}/>
                    ) : (
                        <RenderNewTable playerStats={loadedForYear}/>
                    )}
                </div>
            </div>
            {/* nothing to chart for a season without games: the game log card already explains why */}
            {!(loadedForYear && loadedForYear.games.length === 0) && (
            <div className={"container-3"}>
                <div className={"line-chart shadow-small"}>
                    <div className={"select-container"}>
                        <DataToggle position={player.position} value={selectionKey} onChange={setSelectionKey}/>
                    </div>
                    {loading ? (
                        <LoadingSpinner label="Loading chart..."/>
                    ) : loadedForYear && !error ? (
                        <div className={"line-chart__plot"}>
                            <RenderLineChart selectionKey={selectionKey} data={loadedForYear.games}/>
                        </div>
                    ) : null}
                </div>
            </div>
            )}
        </div>
    );
}
