import React from "react";

type SpinnerSize = "sm" | "md" | "lg";

interface LoadingSpinnerProps {
    /** visual size of the ring. sm suits inline/dropdown use, lg suits full-page loads. */
    size?: SpinnerSize;
    /** visible caption under (or beside, when inline) the ring. also used as the accessible label. */
    label?: string;
    /** lay the ring and label out in a row with no padding, for use inside text or small containers. */
    inline?: boolean;
    /** fill most of the viewport height and center, for route-level loading states. */
    fullPage?: boolean;
    className?: string;
}

/**
 * shared loading indicator used across the app. pure css (styles live in globals.css under LOADING SPINNER),
 * so it renders identically on the server and client and adds no js weight.
 */
export default function LoadingSpinner({
    size = "md",
    label,
    inline = false,
    fullPage = false,
    className = "",
}: LoadingSpinnerProps) {
    const classes = [
        "loading-spinner",
        `loading-spinner--${size}`,
        inline ? "loading-spinner--inline" : "",
        fullPage ? "loading-spinner--page" : "",
        className,
    ].filter(Boolean).join(" ");

    return (
        <div className={classes} role="status" aria-live="polite">
            <span className="loading-spinner__ring" aria-hidden="true"/>
            {label ? <span className="loading-spinner__label">{label}</span> : <span className="sr-only">Loading</span>}
        </div>
    );
}
