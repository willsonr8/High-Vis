import {CSSProperties} from "react";

/**
 * shared look for the pickers (season, stat, and the All Players filters). the trigger is sized to the selected label (see pickerWidth) instead
 * of stretching across the card, so the chevron sits right next to the text, and the chevron is bright enough to read
 * on the dark card.
 */
export const pickerClassNames = {
    base: "picker",
    trigger: "picker__trigger",
    value: "picker__value",
    selectorIcon: "picker__chevron",
};

/** room for the label plus the chevron, in ch so it tracks the font. */
export const pickerWidth = (label: string): CSSProperties => ({width: `${Math.max(label.length, 4) + 5}ch`});
