"use client";

import React from "react";
import Link from "next/link";
import {usePathname} from "next/navigation";
import {faXTwitter, faInstagram, faGithub} from '@fortawesome/free-brands-svg-icons';
import {FontAwesomeIcon} from "@fortawesome/react-fontawesome";
import {MiniSearch} from "@/components/Search";

function NavBar() {
    const pathname = usePathname();
    // the homepage has its own primary search bar, so the navbar search is only shown elsewhere
    const showMiniSearch = pathname !== "/";
    // player pages are reached from the search, so they keep the search tab lit
    const activeTab = pathname?.startsWith("/all-players") ? "all-players" : pathname === "/" || pathname?.startsWith("/players") ? "search" : null;
    const tabClass = (tab: string) => `navbar-item${activeTab === tab ? " active" : ""}`;

    return (
            <nav className={"global-navbar"}>
                <div className={"home-header"}>
                    <div className={"title-header"}>
                        <p className={"title-text"}>{"BEACON"}</p>
                    </div>
                    <ul className={"navbar-tabs"}>
                        <li className={tabClass("search")}><Link href={"/"}>Player Search</Link></li>
                        <li className={tabClass("all-players")}><Link href={"/all-players"}>All Players</Link></li>
                        <li className={"navbar-item"}><a href={"#"}>About Us</a></li>
                    </ul>
                    <div className={"navbar-right"}>
                        {showMiniSearch && <MiniSearch/>}
                        <ul className={"social-icons"}>
                            <li className={"icon"}>
                                <Link href="https://github.com/willsonr8/High-Vis/" target="_blank" aria-label="GitHub">
                                    <FontAwesomeIcon icon={faGithub} size="2x" />
                                </Link>
                            </li>
                            <li>
                                <Link href="https://x.com" target="_blank" aria-label="X">
                                    <FontAwesomeIcon icon={faXTwitter} size="2x" />
                                </Link>
                            </li>
                            <li>
                                <Link href="https://instagram.com" target="_blank" aria-label="Instagram">
                                    <FontAwesomeIcon icon={faInstagram} size="2x" />
                                </Link>
                            </li>
                        </ul>
                    </div>
                </div>
            </nav>
    )
}

export default NavBar
