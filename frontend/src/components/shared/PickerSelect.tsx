import React from "react";
import {Select, SelectItem, Selection} from "@heroui/react";
import {pickerClassNames, pickerWidth} from "@/components/shared/selectStyles";

export interface PickerOption {
    key: string;
    label: string;
}

interface PickerSelectProps {
    options: PickerOption[];
    value: string;
    onChange: (key: string) => void;
    "aria-label": string;
}

/** single-choice picker in the shared underlined style, sized to the selected label. */
export default function PickerSelect({options, value, onChange, "aria-label": ariaLabel}: PickerSelectProps) {
    const selectedLabel = options.find((o) => o.key === value)?.label ?? "";

    const handleSelectionChange = (selection: Selection) => {
        if (selection === "all") return;
        const next = Array.from(selection)[0];
        if (typeof next === "string" && next !== value) onChange(next);
    };

    return (
        <Select
            items={options}
            variant={"underlined"}
            color={"secondary"}
            classNames={pickerClassNames}
            style={pickerWidth(selectedLabel)}
            selectedKeys={new Set([value])}
            disallowEmptySelection
            onSelectionChange={handleSelectionChange}
            aria-label={ariaLabel}
        >
            {(item) => <SelectItem key={item.key}>{item.label}</SelectItem>}
        </Select>
    );
}
