import React, {useMemo} from "react";
import {Select, SelectItem, Selection} from "@heroui/react";
import {pickerClassNames, pickerWidth} from "@/components/player_name/selectStyles";
import {getColumnsForPosition, StatKey} from "@/components/player_name/NewTable";

interface DataToggleProps {
    position: string;
    /** controlled by the parent so the toggle always matches what the chart is drawing. */
    value: StatKey;
    onChange: (key: StatKey) => void;
}

export default function DataToggle({position, value, onChange}: DataToggleProps) {
    // every stat column except week and matchup
    const options = useMemo(() => getColumnsForPosition(position).slice(2), [position]);

    const selectedLabel = options.find((o) => o.key === value)?.label ?? "";

    const handleSelectionChange = (selection: Selection) => {
        if (selection === "all") return;
        const next = Array.from(selection)[0];
        if (next) onChange(next as StatKey);
    };

    return (
        <Select
            isRequired={true}
            items={options}
            variant={"underlined"}
            color={"secondary"}
            classNames={pickerClassNames}
            style={pickerWidth(selectedLabel)}
            selectedKeys={new Set([value])}
            disallowEmptySelection
            onSelectionChange={handleSelectionChange}
            aria-label={"Data display selection"}
        >
            {(item) => (<SelectItem key={item.key}>{item.label}</SelectItem>)}
        </Select>
    );
}
