import React, {useMemo} from 'react';
import {LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine, TooltipProps} from 'recharts';
import {ChartBarIcon} from "@heroicons/react/24/outline";
import {columnMap, StatKey} from "@/components/player_name/NewTable";
import {GameStats, Participation} from "@/interfaces/playerStats";
import EmptyState from "@/components/shared/EmptyState";

const NESTED_STATS = ["fantasyPoints", "Rushing", "Receiving", "Passing", "snapCounts", "Defense"] as const;
const PLAYOFF_LABELS: Record<number, string> = {19: "WC", 20: "DIV", 21: "CONF", 22: "SB"};

/** the numeric value of a stat for one game, or null when it isn't a number. */
function getStat(game: GameStats, key: StatKey): number | null {
    for (const group of NESTED_STATS) {
        const stats = (game as unknown as Record<string, Record<string, unknown> | undefined>)[group];
        if (stats && key in stats) {
            const value = Number(stats[key]);
            return Number.isFinite(value) ? value : null;
        }
    }
    return null;
}

// at most this many intervals on the y-axis, so the labels never crowd
const MAX_Y_INTERVALS = 6;

/**
 * a clean y-axis: evenly spaced ticks at a "nice" step (1, 2 or 5 times a power of ten), the smallest step that keeps
 * the axis within MAX_Y_INTERVALS intervals, with the top rounded up to a multiple of it. e.g. 4 TDs -> 0..4 by 1,
 * 27 points -> 0..30 by 5, 241 yards -> 0..250 by 50. steps are never below 1: every stat here counts whole things
 * or reads fine in whole units.
 */
export function niceAxis(max: number): number[] {
    const target = Math.max(max, 1);
    let step = 1;
    for (let magnitude = 1; ; magnitude *= 10) {
        const fit = [1, 2, 5].map((m) => m * magnitude).find((s) => Math.ceil(target / s) <= MAX_Y_INTERVALS);
        if (fit) {
            step = fit;
            break;
        }
    }
    const top = Math.ceil(target / step) * step;
    return Array.from({length: top / step + 1}, (_, i) => i * step);
}

interface ChartPoint {
    week: number;
    /** null for byes and missed games, which breaks the line there instead of drawing through them. */
    value: number | null;
    participation: Participation;
}

const formatWeekLabel = (w: number) => (PLAYOFF_LABELS[w] ? PLAYOFF_LABELS[w] : `Week ${w}`);

function ChartTooltip({active, payload, label, statLabel}: TooltipProps<number, string> & { statLabel: string }) {
    const point = payload?.[0]?.payload as ChartPoint | undefined;
    if (!active || !point) return null;
    const text = point.participation === "bye" ? "Bye week"
        : point.participation === "dnp" ? "Did not play"
        : `${statLabel}: ${point.value}`;
    return (
        <div className="chart-tooltip">
            <p className="chart-tooltip__week">{formatWeekLabel(Number(label))}</p>
            <p className="chart-tooltip__value">{text}</p>
        </div>
    );
}

export default function RenderLineChart({selectionKey, data}: { selectionKey: StatKey; data: GameStats[] }) {
    const label = columnMap[selectionKey]?.label ?? "Stat";

    const {points, played, gaps, weeks, yTicks} = useMemo(() => {
        // byes and games missed (DNP) become null points, so the line stops at them and picks up the following week
        // rather than drawing through a week with no stat line (or plotting 0, which would read as a bad game).
        // upcoming games are left out: the line simply ends at the last game played.
        const points: ChartPoint[] = data
            .filter((g) => g.participation !== "upcoming")
            .map((g) => ({
                week: Number(g.encodedGameWeek),
                value: g.participation === "played" ? getStat(g, selectionKey) : null,
                participation: g.participation,
            }))
            .filter((p) => Number.isFinite(p.week) && p.week > 0)
            .sort((a, b) => a.week - b.week);
        const played = points.filter((p) => p.value !== null);
        const gaps = points.filter((p) => p.participation === "bye" || p.participation === "dnp");
        // ticks for every scheduled week (including byes and upcoming games) keep the axis stable across stats
        const weeks = Array.from(new Set(data.map((g) => Number(g.encodedGameWeek)).filter((w) => w > 0))).sort((a, b) => a - b);
        const yTicks = niceAxis(Math.max(0, ...played.map((p) => p.value as number)));
        return {points, played, gaps, weeks, yTicks};
    }, [data, selectionKey]);

    if (!played.length) {
        return <EmptyState icon={ChartBarIcon} className="empty-state--fill" message={`No ${label} recorded this season yet.`}/>;
    }

    const formatWeek = (w: number) => PLAYOFF_LABELS[w] ?? String(w);

    return (
        <ResponsiveContainer width="100%" height="100%">
            <LineChart data={points} margin={{top: 50, right: 24, left: 20, bottom: 36}}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)"/>
                <XAxis
                    dataKey="week"
                    type="number"
                    domain={[weeks[0] ?? 1, weeks[weeks.length - 1] ?? 18]}
                    ticks={weeks}
                    tickFormatter={formatWeek}
                    interval={0}
                    allowDecimals={false}
                    stroke="var(--text-muted)"
                    tick={{fontSize: 12}}
                    label={{value: "Game Week", position: "insideBottom", offset: -12, fill: "var(--text-muted)"}}
                />
                <YAxis
                    domain={[0, yTicks[yTicks.length - 1]]}
                    ticks={yTicks}
                    allowDecimals={false}
                    stroke="var(--text-muted)"
                    tick={{fontSize: 12}}
                    label={{value: label, angle: -90, position: "insideLeft", style: {textAnchor: "middle"}, fill: "var(--text-muted)"}}
                />
                {/* a marker on each week without a stat line, so a gap in the line says why it is there */}
                {gaps.map((g) => (
                    <ReferenceLine
                        key={g.week}
                        x={g.week}
                        stroke={g.participation === "bye" ? "var(--text-faint)" : "var(--danger-line)"}
                        strokeDasharray="4 4"
                        // 1px dashed lines that land between pixels anti-alias to near invisible; 1.5 keeps every marker even
                        strokeWidth={1.5}
                        label={{
                            value: g.participation === "bye" ? "BYE" : "DNP",
                            position: "top", // above the plot, so the dashed line doesn't run through the label
                            fill: g.participation === "bye" ? "var(--text-muted)" : "var(--danger-text)",
                            fontSize: 10,
                            fontWeight: 600,
                        }}
                    />
                ))}
                <Tooltip content={<ChartTooltip statLabel={label}/>} cursor={{stroke: "var(--border-strong)"}}/>
                <Line type="linear" dataKey="value" name={label} stroke="var(--accent)" strokeWidth={2}
                      connectNulls={false}
                      dot={{r: 3, fill: "var(--accent)"}} activeDot={{r: 6}}
                      // the draw-in animation stalled after season/stat switches and left the chart blank; a data
                      // chart reads better rendering instantly anyway.
                      isAnimationActive={false}/>
                <text x={"50%"} y={22} textAnchor="middle" dominantBaseline="middle" fill="var(--text)" fontSize={16} fontWeight="500">
                    {`${label} by Game Week`}
                </text>
            </LineChart>
        </ResponsiveContainer>
    );
}
