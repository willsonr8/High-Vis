import React from "react";
import {Select, SelectItem, Selection} from "@heroui/react";
import {pickerClassNames, pickerWidth} from "@/components/player_name/selectStyles";

interface SeasonSelectProps {
    /** seasons to offer, newest first. comes from the backend so new seasons appear without code changes. */
    seasons: number[];
    year: string;
    setYear: (year: string) => void;
}

export default function SeasonSelect({seasons, year, setYear}: SeasonSelectProps) {
    const items = seasons.map((s) => ({key: String(s), label: String(s)}));

    const handleSelectionChange = (selection: Selection) => {
        if (selection === "all") return;
        const next = Array.from(selection)[0];
        if (typeof next === "string" && next !== year) setYear(next);
    };

    return (
        <Select
            items={items}
            variant={"underlined"}
            color={"secondary"}
            classNames={pickerClassNames}
            style={pickerWidth(year)}
            selectedKeys={new Set([year])}
            disallowEmptySelection
            onSelectionChange={handleSelectionChange}
            aria-label={"Season"}
        >
            {(item) => <SelectItem key={item.key}>{item.label}</SelectItem>}
        </Select>
    );
}
