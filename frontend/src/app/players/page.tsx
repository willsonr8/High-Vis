"use client"
import React, {Suspense, useCallback, useEffect, useState} from 'react';
import Link from "next/link";
import {useSearchParams} from 'next/navigation';
import {ArrowPathIcon, ExclamationTriangleIcon, HomeIcon, UserCircleIcon} from "@heroicons/react/24/outline";
import NavBar from "@/components/NavBar";
import NewPlayerPage from "@/components/player_name/NewPlayerPage";
import {getPlayerBio, getPlayerById, PlayerLookup} from '@/api/ApiCalls';
import LoadingSpinner from "@/components/shared/LoadingSpinner";
import EmptyState from "@/components/shared/EmptyState";
import Search from "@/components/Search";

type PageState = PlayerLookup | { status: "loading" };

/** no such player: offer a search right here instead of a dead end. */
function PlayerNotFound() {
    return (
        <EmptyState
            variant="page"
            icon={UserCircleIcon}
            title="Player not found"
            message="We couldn't find that player. The link may be out of date, so try searching for them instead."
        >
            <div className="empty-state__search">
                <Search/>
            </div>
            <Link href="/" className="empty-state__button empty-state__button--ghost">
                <HomeIcon aria-hidden="true"/>Back to home
            </Link>
        </EmptyState>
    );
}

/** the lookup failed (backend down, upstream error): nothing says the player doesn't exist, so offer a retry. */
function PlayerLoadFailed({onRetry}: { onRetry: () => void }) {
    return (
        <EmptyState
            variant="page"
            tone="warning"
            icon={ExclamationTriangleIcon}
            title="Couldn't load this player"
            message="Something went wrong reaching our stats service. Please try again in a moment."
        >
            <button type="button" className="empty-state__button" onClick={onRetry}>
                <ArrowPathIcon aria-hidden="true"/>Try again
            </button>
            <Link href="/" className="empty-state__button empty-state__button--ghost">
                <HomeIcon aria-hidden="true"/>Back to home
            </Link>
        </EmptyState>
    );
}

const PlayerHomeContent: React.FC = () => {
    const [state, setState] = useState<PageState>({status: "loading"});
    const [attempt, setAttempt] = useState(0);
    const searchParams = useSearchParams();
    // search links by id (unique, and shares the backend cache entry with the stats route). player-name is kept so
    // older links still work.
    const playerId = searchParams?.get('player-id')
    const playerName = searchParams?.get('player-name')

    useEffect(() => {
        if (!playerId && !playerName) {
            setState({status: "not_found"});
            return;
        }
        let cancelled = false;
        setState({status: "loading"});
        (playerId ? getPlayerById(playerId) : getPlayerBio(playerName as string)).then((result) => {
            if (!cancelled) setState(result);
        });
        return () => {
            cancelled = true;
        };
    }, [playerId, playerName, attempt]);

    const retry = useCallback(() => setAttempt((n) => n + 1), []);

    return (
        <div className={"all-container"}>
            <NavBar/>
            {state.status === "loading" ? (
                <LoadingSpinner size="lg" fullPage label="Loading player data..."/>
            ) : state.status === "ok" ? (
                <div className={"all-player-page-container text-body"}>
                    {/* key remounts the page when navigating between players so its local state resets */}
                    <NewPlayerPage key={state.data.player.playerId} {...state.data}/>
                </div>
            ) : state.status === "not_found" ? (
                <PlayerNotFound/>
            ) : (
                <PlayerLoadFailed onRetry={retry}/>
            )}
        </div>
    )
}

// useSearchParams() requires a Suspense boundary for static prerendering.
const PlayerHome: React.FC = () => (
    <Suspense fallback={<LoadingSpinner size="lg" fullPage label="Loading player data..."/>}>
        <PlayerHomeContent/>
    </Suspense>
);

export default PlayerHome;
