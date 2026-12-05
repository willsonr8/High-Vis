"""
running registry of every player we have ever seen.

the upstream player list (/getNFLPlayerList) is not a full roster: it silently drops players without recent games
(practice squad players, long-term injuries, comebacks), which made them unsearchable. this registry keeps them:
each fresh upstream list is merged in (new players added, known players updated) and players missing from the latest
list are kept with their last-known details and flagged as not listed.

  - SEED_PATH (committed): slim snapshot built from an older, fuller upstream list, so every checkout starts with
    the full history and no api calls.
  - REGISTRY_PATH (gitignored): the running registry, created from the seed on first use and updated as lists arrive.

merging costs no api calls: it reuses whatever list the response cache already holds.
"""
import json
import os
import threading

from backend.constants import player_status

DATA_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "data")
SEED_PATH = os.path.join(DATA_DIR, "player_registry_seed.json")
REGISTRY_PATH = os.environ.get("PLAYER_REGISTRY_PATH", os.path.join(DATA_DIR, "player_registry.json"))

_lock = threading.Lock()
_players: dict | None = None      # player id -> slim entry
_last_merged_ids: frozenset | None = None  # ids of the last upstream list merged, to skip redundant merges


def slim(p: dict) -> dict | None:
    """the fields the registry keeps from an upstream player record."""
    player_id = p.get("playerID")
    name = p.get("longName") or p.get("espnName")
    if not player_id or not name:
        return None
    return {
        "id": player_id,
        "name": name,
        "pos": p.get("pos") or "",
        "team": p.get("team") or "",
        "lastGamePlayed": p.get("lastGamePlayed") or "",
        "isFreeAgent": str(p.get("isFreeAgent")) == "True",
    }


def _load() -> dict:
    global _players
    if _players is None:
        path = REGISTRY_PATH if os.path.exists(REGISTRY_PATH) else SEED_PATH
        try:
            with open(path, encoding="utf-8") as f:
                entries = json.load(f)
        except (OSError, ValueError):
            entries = []
        _players = {e["id"]: e for e in entries if e.get("id")}
        _backfill_free_agency(_players)
    return _players


def _backfill_free_agency(players: dict) -> None:
    """running files written before isFreeAgent was tracked get it from the seed (players not in the seed keep None
    until the upstream list next includes them)."""
    missing = [e for e in players.values() if "isFreeAgent" not in e]
    if not missing or not os.path.exists(SEED_PATH):
        return
    with open(SEED_PATH, encoding="utf-8") as f:
        seed = {e["id"]: e for e in json.load(f)}
    for entry in missing:
        entry["isFreeAgent"] = seed.get(entry["id"], {}).get("isFreeAgent")


def _save(players: dict) -> None:
    os.makedirs(os.path.dirname(REGISTRY_PATH), exist_ok=True)
    tmp = REGISTRY_PATH + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(sorted(players.values(), key=lambda e: e["id"]), f, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp, REGISTRY_PATH)  # atomic: a crash mid-write never leaves a truncated registry


def merge_upstream_list(upstream: list) -> dict:
    """merge a fresh upstream player list into the registry. returns the registry (id -> entry)."""
    global _last_merged_ids
    with _lock:
        players = _load()
        incoming = [e for e in (slim(p) for p in upstream if isinstance(p, dict)) if e]
        ids = frozenset(e["id"] for e in incoming)
        if not ids or ids == _last_merged_ids:
            return players
        changed = False
        for entry in incoming:
            new = {**entry, "listed": True}
            if players.get(entry["id"]) != new:
                players[entry["id"]] = new
                changed = True
        for player_id, entry in players.items():
            if player_id not in ids and entry.get("listed", True):
                entry["listed"] = False
                changed = True
        if changed:
            _save(players)
        _last_merged_ids = ids
        return players


def is_known(player_id: str) -> bool:
    """whether the registry has this player id. every id the search offers comes from the registry, so an unknown id
    is a bad or hand-edited link and can be rejected without a paid upstream call."""
    with _lock:
        return str(player_id) in _load()


def status(entry: dict) -> str:
    """active / free_agent / inactive for a registry entry (see constants.player_status)."""
    return player_status("True" if entry.get("isFreeAgent") else "False", entry.get("lastGamePlayed"))


def get(player_id: str) -> dict | None:
    """the registry entry for a player id (name, pos, team, ...), or None if unknown."""
    with _lock:
        return _load().get(str(player_id))
