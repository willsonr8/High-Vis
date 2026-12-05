import React from "react";

interface EmptyStateProps {
    /** a heroicon (or any svg component taking className); rendered centered above the text. */
    icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
    /** short headline. optional: a single message reads fine on its own in small cards. */
    title?: string;
    /** the explanation shown under the icon (and title). */
    message: React.ReactNode;
    /** actions such as a retry button or a search box. */
    children?: React.ReactNode;
    /** "page" for route-level states (not found, failed to load); "card" inside a content card. */
    variant?: "card" | "page";
    /** tints the icon badge: neutral for "nothing here", warning for failures. */
    tone?: "neutral" | "warning";
    className?: string;
}

/**
 * shared "nothing to show" state: an icon badge centered above a message. used for seasons without games, charts
 * with no data, and the player not found / failed to load pages. styles live in globals.css under EMPTY STATE.
 */
export default function EmptyState({
    icon: Icon,
    title,
    message,
    children,
    variant = "card",
    tone = "neutral",
    className = "",
}: EmptyStateProps) {
    return (
        <div className={`empty-state empty-state--${variant} empty-state--${tone} ${className}`}>
            <span className="empty-state__icon" aria-hidden="true"><Icon/></span>
            {title && <h2 className="empty-state__title">{title}</h2>}
            <p className="empty-state__message">{message}</p>
            {children && <div className="empty-state__actions">{children}</div>}
        </div>
    );
}
