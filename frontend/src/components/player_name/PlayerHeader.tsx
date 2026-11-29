import {getTeamName} from "@/utils/teamMap";
import React, {CSSProperties, useState} from "react";
import {PlayerInfoProp} from "@/interfaces/playerInfo";
import {getFullTeamName} from "@/utils/fullTeamNameMap";
import {getTeamColor} from "@/utils/teamColors";
import {ROSTER_STATUS_LABELS} from "@/api/playerIndex";

// shown instead of a team logo for players on no roster. drop the image at frontend/public/team_logos/nfl-logo.png;
// until it exists the logo slot simply stays empty.
const NFL_LOGO = "/team_logos/nfl-logo.png";

const present = (v: unknown) => v !== null && v !== undefined && v !== "";

export default function PlayerHeader({ player } : PlayerInfoProp) {
    // some players (rookies, practice squad) have no espn headshot, or the url 404s
    const [headshotFailed, setHeadshotFailed] = useState(false);
    const [logoFailed, setLogoFailed] = useState(false);
    const showHeadshot = Boolean(player.espnHeadshot) && !headshotFailed;

    // the api keeps a player's last team after he leaves it, so team details are only shown for rostered players
    const rosterStatus = player.status && player.status !== "active" ? player.status : null;
    const teamSlug = rosterStatus ? null : getTeamName(player.teamAbv);
    const teamName = rosterStatus ? null : getFullTeamName(player.teamAbv);
    const teamColor = rosterStatus ? undefined : getTeamColor(player.teamAbv);
    const logoSrc = rosterStatus ? NFL_LOGO : teamSlug ? `/team_logos/${teamSlug}-logo.png` : null;
    const injury = player.injury?.designation;
    const experience = Number(player.experience);

    const facts: { label: string; value: React.ReactNode }[] = [
        {label: "Age", value: player.age},
        {label: "Born", value: player.birthday},
        {label: "Height", value: player.height},
        {label: "Weight", value: present(player.weight) ? `${player.weight} lbs` : null},
        {label: "Experience", value: present(player.experience) ? (experience === 0 ? "Rookie" : `${experience} ${experience === 1 ? "season" : "seasons"}`) : null},
        {label: "School", value: player.school},
    ].filter((f) => present(f.value));

    const subline = rosterStatus ? [player.position].filter(present) : [
        player.position,
        present(player.jerseyNum) ? `#${player.jerseyNum}` : null,
        teamName ?? player.teamAbv,
    ].filter(present);

    return (
        <section
            className={"player-hero"}
            style={teamColor ? ({"--team-color": teamColor} as CSSProperties) : undefined}
        >
            <div className={"player-hero__inner"}>
                <div className={"player-hero__headshot"}>
                    {showHeadshot ? (
                        <img src={player.espnHeadshot} alt={`${player.name} headshot`} onError={() => setHeadshotFailed(true)}/>
                    ) : (
                        <div className={"player-hero__headshot-placeholder"} aria-label="No headshot available"/>
                    )}
                </div>
                <div className={"player-hero__info"}>
                    <h1 className={"player-hero__name aldrich"}>{player.name}</h1>
                    <p className={"player-hero__subline"}>
                        {subline.map((part, i) => (
                            <React.Fragment key={i}>
                                {i > 0 && <span className={"player-hero__dot"} aria-hidden="true">•</span>}
                                <span>{part}</span>
                            </React.Fragment>
                        ))}
                        {rosterStatus && <span className={"player-hero__status"}>{ROSTER_STATUS_LABELS[rosterStatus]}</span>}
                        {injury && <span className={"player-hero__injury"}>{injury}</span>}
                    </p>
                    <dl className={"player-hero__facts"}>
                        {facts.map((f) => (
                            <div key={f.label} className={"player-hero__fact"}>
                                <dt>{f.label}</dt>
                                <dd title={String(f.value)}>{f.value}</dd>
                            </div>
                        ))}
                    </dl>
                </div>
                <div className={"player-hero__logo"}>
                    {logoSrc && !logoFailed && (
                        <img src={logoSrc} alt={rosterStatus ? "NFL logo" : `${teamName ?? player.teamAbv} logo`} onError={() => setLogoFailed(true)}/>
                    )}
                </div>
            </div>
        </section>
    )
}
