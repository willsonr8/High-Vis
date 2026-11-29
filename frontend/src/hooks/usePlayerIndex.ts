import {useCallback, useState} from "react";
import {getLoadedPlayerIndex, loadPlayerIndex, SearchablePlayer} from "@/api/playerIndex";

type IndexStatus = "idle" | "loading" | "ready" | "error";

/**
 * exposes the shared player search index. loading is lazy: nothing is fetched until ensureLoaded() is called
 * (on search focus/typing), so pages that merely render the navbar search cost nothing.
 */
export function usePlayerIndex() {
    const [index, setIndex] = useState<SearchablePlayer[] | null>(getLoadedPlayerIndex);
    const [status, setStatus] = useState<IndexStatus>(() => (getLoadedPlayerIndex() ? "ready" : "idle"));

    const ensureLoaded = useCallback(async (): Promise<SearchablePlayer[] | null> => {
        const loaded = getLoadedPlayerIndex();
        if (loaded) {
            setIndex(loaded);
            setStatus("ready");
            return loaded;
        }
        setStatus("loading");
        try {
            const result = await loadPlayerIndex();
            setIndex(result);
            setStatus("ready");
            return result;
        } catch (error) {
            console.error("Failed to load player index", error);
            setStatus("error");
            return null;
        }
    }, []);

    return {index, status, ensureLoaded};
}
