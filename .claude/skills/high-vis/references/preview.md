# Zero-cost preview

Use this to see the UI, or to exercise the backend, without spending API calls and without touching the owner's dev
server on :3000. The real Flask app runs with upstream calls answered only from the disk cache, and a production build
of the frontend points at it. Paths below are from the repo root; scripts live in `.claude/skills/high-vis/scripts/`.

## 1. Pick data that is cached

```bash
backend/venv/Scripts/python.exe .claude/skills/high-vis/scripts/cache_lookup.py 4362628
```

Lines marked `PAID` would be cache misses: the stub returns empty data for them, so the page shows an error or empty
state there. Players known to be well cached: Ja'Marr Chase `4362628` (2026 in progress, bye week), Breece Hall
`4427366` (Jets, DNP weeks), Tom Brady `2330` (inactive, NFL logo), Brandon Aiyuk `4360438` (practice squad, all DNP).

## 2. Start the stub backend and a preview build

```bash
backend/venv/Scripts/python.exe .claude/skills/high-vis/scripts/stub_backend.py 5055   # run in the background
cd frontend
NEXT_PUBLIC_API_URL=http://localhost:5055 npx next build
npx next start -p 3055                                                                     # run in the background
```

`next build` bakes the API URL into the bundle, so rebuild after every frontend change (stop `next start` first;
it holds the port). The stub prints `HIT`/`MISS` per upstream request, which shows exactly what a real run would pay for.

## 3. Drive a browser and take screenshots

```bash
node .claude/skills/high-vis/scripts/drive.mjs .claude/skills/high-vis/scripts/example-steps.mjs 1440 1000
```

Write a steps file per check (copy `example-steps.mjs`). Helpers: `nav(path, waitMs)`, `js(fn, ...args)` (runs in the
page), `shot(name, selector?)`, `click(x, y)`, `type(text)`, `key("Enter")`, `theme("light" | "dark")`, `sleep(ms)`.
Screenshots go to `OUT_DIR` (default: `<temp>/high-vis-preview`); read them to check the result. The last line lists
console output: a `console.error` there would show as an error in the owner's dev overlay.

Tips:
- HeroUI selects need real mouse clicks (`click`), not `element.click()`.
- Charts size themselves after layout; `shot` with a selector waits briefly. If a chart capture is blank, wait longer.
- The headless profile's localStorage may not persist between runs, so set the theme with `theme()` in the steps.

## 4. Clean up

Stop the preview processes, then rebuild without the stub URL so `.next` is not left pointing at port 5055:

```powershell
Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*next*start -p 3055*' -or $_.CommandLine -like '*stub_backend.py*' -or $_.CommandLine -like '*high-vis-preview*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
```

```bash
cd frontend && npx next build
```

Stopping background tasks from the agent harness can leave orphan node processes; killing by command line (above)
catches them. Never match on `next dev` or port 3000: that is the owner's server.

## Testing backend code without the network

For logic changes, call the transformer or Flask test client with `make_request` stubbed and counted:

```python
import sys; sys.path.insert(0, '.')
from backend.server.requests import Server
import backend.server.cache as cache
calls = []
def stub(cls, endpoint):
    calls.append(endpoint)
    return cache.get(endpoint) or {}
Server.make_request = classmethod(stub)
from backend.app import create_app
client = create_app().test_client()
r = client.get('/player/id/abc')
print(r.status_code, len(calls))   # 404, 0 upstream calls
```

Return synthetic payloads from `stub` to test edge cases (error bodies, empty lists, exceptions).
