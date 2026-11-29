"""
Cache-only preview backend: the real Flask app, with every upstream call answered from the disk cache.
A cache miss returns {} and is logged as MISS; nothing ever reaches the paid API.

usage: backend/venv/Scripts/python.exe .claude/skills/high-vis/scripts/stub_backend.py [port]   (default 5055)
"""
import pathlib
import sys

REPO = pathlib.Path(__file__).resolve().parents[4]
sys.path.insert(0, str(REPO))

from backend.server.requests import Server  # noqa: E402
import backend.server.cache as api_cache  # noqa: E402


def cache_only(cls, endpoint):
    hit = api_cache.get(endpoint)
    print("HIT " if hit is not None else "MISS", endpoint[:100], flush=True)
    return hit if hit is not None else {}


Server.make_request = classmethod(cache_only)

from backend.app import create_app  # noqa: E402

port = int(sys.argv[1]) if len(sys.argv) > 1 else 5055
create_app().run(port=port, debug=False, use_reloader=False)
