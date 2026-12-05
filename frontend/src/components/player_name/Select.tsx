import React from "react";
import PickerSelect from "@/components/shared/PickerSelect";

interface SeasonSelectProps {
    /** seasons to offer, newest first. comes from the backend so new seasons appear without code changes. */
    seasons: number[];
    year: string;
    setYear: (year: string) => void;
}

export default function SeasonSelect({seasons, year, setYear}: SeasonSelectProps) {
    const options = seasons.map((s) => ({key: String(s), label: String(s)}));
    return <PickerSelect options={options} value={year} onChange={setYear} aria-label={"Season"}/>;
}
