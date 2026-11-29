"use client";

import React from "react";
import {MoonIcon, SunIcon} from "@heroicons/react/24/outline";

export type Theme = "dark" | "light";

export const THEME_STORAGE_KEY = "beacon:theme";

/**
 * runs in <head> before the page paints (see app/layout.tsx): applies the saved theme, or the system preference on a
 * first visit, so a light-mode user never sees a flash of the dark theme.
 */
export const themeInitScript = `(function(){try{
var t=localStorage.getItem("${THEME_STORAGE_KEY}");
if(t!=="light"&&t!=="dark"){t=window.matchMedia("(prefers-color-scheme: light)").matches?"light":"dark";}
var c=document.documentElement.classList;c.remove("light","dark");c.add(t);
}catch(e){}})();`;

function applyTheme(theme: Theme) {
    const root = document.documentElement;
    root.classList.remove("light", "dark");
    root.classList.add(theme); // heroui, tailwind's dark: variant and the css theme tokens all key off this class
    try {
        localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
        // storage blocked (private mode): the theme still applies for this page view
    }
}

/**
 * floating light/dark switch, fixed to the bottom-left corner on every page. which icon shows is decided by css from
 * the <html> class, so the server render and the first client render match whatever theme the init script picked.
 */
export default function ThemeToggle() {
    const toggle = () => {
        const next: Theme = document.documentElement.classList.contains("light") ? "dark" : "light";
        applyTheme(next);
    };

    return (
        <button type="button" className="theme-toggle" onClick={toggle} aria-label="Toggle light and dark mode"
                title="Toggle light and dark mode">
            {/* in dark mode the sun offers the switch to light, and vice versa */}
            <SunIcon className="theme-toggle__icon theme-toggle__icon--sun" aria-hidden="true"/>
            <MoonIcon className="theme-toggle__icon theme-toggle__icon--moon" aria-hidden="true"/>
        </button>
    );
}
