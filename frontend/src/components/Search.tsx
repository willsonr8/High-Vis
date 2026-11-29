"use client";

import {MagnifyingGlassIcon} from '@heroicons/react/24/outline';
import React, {ChangeEvent, FormEvent, KeyboardEvent, useEffect, useId, useMemo, useRef, useState, useTransition} from 'react';
import {useRouter} from "next/navigation";
import {findExactMatch, ROSTER_STATUS_LABELS, searchPlayers, SearchablePlayer} from "@/api/playerIndex";
import {usePlayerIndex} from "@/hooks/usePlayerIndex";
import LoadingSpinner from "@/components/shared/LoadingSpinner";

/**
 * shared search state for the homepage search and the navbar mini search.
 * suggestions are filtered locally from the cached player index on every keystroke (no network per character), and
 * selecting a player navigates by id, which reuses the backend's per-player cache entry.
 */
/** @param onPicked called right after a player is picked, e.g. to collapse the navbar search. */
function usePlayerSearch(onPicked?: () => void) {
    const router = useRouter();
    const {index, status, ensureLoaded} = usePlayerIndex();
    const [term, setTerm] = useState('');
    const [open, setOpen] = useState(false);
    const [activeIndex, setActiveIndex] = useState(-1);
    const [error, setError] = useState<string | null>(null);
    const listId = useId();
    // navigating inside a transition: isPending stays true until the new page has rendered, so the picked name stays
    // in the box while it loads and is cleared once the player's page is up (#50).
    const [navigating, startNavigation] = useTransition();
    const awaitingNavigation = useRef(false);

    useEffect(() => {
        if (!navigating && awaitingNavigation.current) {
            awaitingNavigation.current = false;
            setTerm('');
        }
    }, [navigating]);

    const results = useMemo(() => (index ? searchPlayers(index, term) : []), [index, term]);

    const pick = (player: SearchablePlayer) => {
        setTerm(player.name);
        setOpen(false);
        setActiveIndex(-1);
        setError(null);
        awaitingNavigation.current = true;
        onPicked?.();
        startNavigation(() => {
            router.push(`/players?player-id=${encodeURIComponent(player.id)}`);
        });
    };

    const onChange = (e: ChangeEvent<HTMLInputElement>) => {
        setTerm(e.target.value);
        setActiveIndex(-1);
        setOpen(true);
        setError(null);
        void ensureLoaded();
    };

    const onFocus = () => {
        void ensureLoaded();
        if (term.trim()) setOpen(true);
    };

    const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
            setActiveIndex((i) => Math.min(i + 1, results.length - 1));
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActiveIndex((i) => Math.max(i - 1, -1));
        } else if (e.key === "Escape") {
            setOpen(false);
            setActiveIndex(-1);
        }
    };

    const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!term.trim()) return;
        if (open && activeIndex >= 0 && results[activeIndex]) {
            pick(results[activeIndex]);
            return;
        }
        const loaded = index ?? await ensureLoaded();
        if (!loaded) {
            setError("Couldn't load players. Please try again.");
            return;
        }
        const matches = searchPlayers(loaded, term, 2);
        const match = findExactMatch(loaded, term) ?? (matches.length === 1 ? matches[0] : undefined);
        if (match) {
            pick(match);
        } else {
            setError(matches.length ? "Select a player from the list." : "Invalid player. Please try again.");
            setOpen(true);
        }
    };

    const close = () => {
        setOpen(false);
        setActiveIndex(-1);
    };

    const inputProps = {
        type: "text",
        value: term,
        onChange,
        onFocus,
        onKeyDown,
        autoComplete: "off",
        spellCheck: false,
        role: "combobox",
        "aria-autocomplete": "list" as const,
        "aria-expanded": open && term.trim().length > 0,
        "aria-controls": listId,
        "aria-activedescendant": open && activeIndex >= 0 ? `${listId}-opt-${activeIndex}` : undefined,
    };

    return {
        term, results, status, error, listId, activeIndex, setActiveIndex, pick, onSubmit, close, inputProps,
        showDropdown: open && term.trim().length > 0,
    };
}

interface SuggestionsProps {
    listId: string;
    term: string;
    results: SearchablePlayer[];
    status: string;
    activeIndex: number;
    onHover: (i: number) => void;
    onPick: (p: SearchablePlayer) => void;
    className?: string;
}

function PlayerSuggestions({listId, term, results, status, activeIndex, onHover, onPick, className = ""}: SuggestionsProps) {
    const listRef = useRef<HTMLUListElement>(null);

    // keep the keyboard-highlighted option visible while arrowing through a long list
    useEffect(() => {
        if (activeIndex < 0 || !listRef.current) return;
        const el = listRef.current.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`);
        el?.scrollIntoView({block: "nearest"});
    }, [activeIndex]);

    let body: React.ReactNode;
    if (status === "loading" || status === "idle") {
        body = <LoadingSpinner size="sm" inline label="Loading players..." className="search-dropdown__status"/>;
    } else if (status === "error") {
        body = <p className="search-dropdown__status">Couldn&apos;t load players. Please try again.</p>;
    } else if (!results.length) {
        body = <p className="search-dropdown__status">No players match &ldquo;{term.trim()}&rdquo;</p>;
    } else {
        body = (
            <ul ref={listRef} id={listId} role="listbox" className="search-dropdown__list">
                {results.map((player, i) => (
                    <li
                        key={player.id}
                        id={`${listId}-opt-${i}`}
                        data-index={i}
                        role="option"
                        aria-selected={i === activeIndex}
                        className={`search-dropdown__option${i === activeIndex ? " is-active" : ""}`}
                        // mousedown + preventDefault keeps focus in the input, so blur handlers don't close the list
                        // before the click registers.
                        onMouseDown={(e) => {
                            e.preventDefault();
                            onPick(player);
                        }}
                        onMouseEnter={() => onHover(i)}
                    >
                        <span className="search-dropdown__name">{player.name}</span>
                        <span className="search-dropdown__meta">
                            {/* players on no roster only have a last-known team, so show their status in its place */}
                            {player.status ? (
                                <>
                                    {player.pos}
                                    <span className="search-dropdown__inactive">{ROSTER_STATUS_LABELS[player.status]}</span>
                                </>
                            ) : (
                                [player.pos, player.team].filter(Boolean).join(" · ")
                            )}
                        </span>
                    </li>
                ))}
            </ul>
        );
    }

    return <div className={`search-dropdown ${className}`}>{body}</div>;
}

const Search = () => {
    const s = usePlayerSearch();

    return (
        <div className="relative flex flex-1 shrink-0">
            <form className="search-form" onSubmit={s.onSubmit}>
                <div className={"primary-search-container"}>
                    <div className="search-field">
                        <input
                            {...s.inputProps}
                            className="primary-search peer block text-sm w-full outline-none"
                            placeholder={"Search players"}
                            aria-label="Search players"
                            onBlur={s.close}
                        />
                        <MagnifyingGlassIcon
                            className="search-field__icon h-[18px] w-[18px]"
                            aria-hidden="true"/>
                        {s.showDropdown && (
                            <PlayerSuggestions
                                listId={s.listId}
                                term={s.term}
                                results={s.results}
                                status={s.status}
                                activeIndex={s.activeIndex}
                                onHover={s.setActiveIndex}
                                onPick={s.pick}
                            />
                        )}
                    </div>
                </div>
                {s.error && <div><p className="search-error">{s.error}</p></div>}
                <div className={"search-button-div"}>
                    <button className={"button-submit"} type="submit">Search</button>
                </div>
            </form>
        </div>
    );
}

export const MiniSearch = () => {
    const inputRef = useRef<HTMLInputElement>(null);
    // blurring collapses the pill (see onBlur below) once a player is picked
    const s = usePlayerSearch(() => inputRef.current?.blur());
    const [openSearch, setOpenSearch] = useState(false);

    useEffect(() => {
        if (openSearch && inputRef.current) {
            inputRef.current.focus();
        }
    }, [openSearch]);

    // the form, input and magnifier are always mounted; opening only animates the input's width via css. keeping one
    // structure means the magnifier never changes position between states.
    return (
        <form className={`mini-search-form${openSearch ? " is-open" : ""}`} onSubmit={s.onSubmit}>
            <input
                {...s.inputProps}
                ref={inputRef}
                className="mini-search"
                placeholder={"Search players"}
                aria-label="Search players"
                tabIndex={openSearch ? 0 : -1}
                aria-hidden={!openSearch}
                onKeyDown={(e) => {
                    s.inputProps.onKeyDown(e);
                    if (e.key === "Escape") inputRef.current?.blur();
                }}
                onBlur={() => {
                    s.close();
                    setOpenSearch(false);
                }}
            />
            <button
                type={openSearch ? "submit" : "button"}
                className="mini-search-toggle"
                aria-label={openSearch ? "Search" : "Open player search"}
                // keep focus in the input so clicking the magnifier submits instead of blurring (and closing) first
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                    if (!openSearch) setOpenSearch(true);
                }}
            >
                <MagnifyingGlassIcon className={"mini-submit-button"}/>
            </button>
            {openSearch && s.showDropdown && (
                <PlayerSuggestions
                    className="search-dropdown--mini"
                    listId={s.listId}
                    term={s.term}
                    results={s.results}
                    status={s.status}
                    activeIndex={s.activeIndex}
                    onHover={s.setActiveIndex}
                    onPick={s.pick}
                />
            )}
        </form>
    )
}

export default Search;
