// Headless browser driver for the preview build (Chrome DevTools Protocol, Node 22+ built-in WebSocket).
// usage: node drive.mjs <steps.mjs> [width] [height]
// steps.mjs default-exports async ({nav, js, shot, sleep, type, key, click, theme}) => { ... }; see example-steps.mjs.
// env: PREVIEW_URL (default http://localhost:3055), OUT_DIR (screenshots; default <tmp>/high-vis-preview),
//      BROWSER (path to Edge or Chrome; default Windows Edge), DEBUG_PORT (default 9333)
import {spawn} from "node:child_process";
import {mkdirSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join, resolve} from "node:path";
import {pathToFileURL} from "node:url";

const BASE = process.env.PREVIEW_URL ?? "http://localhost:3055";
const OUT = process.env.OUT_DIR ?? join(tmpdir(), "high-vis-preview");
const BROWSER = process.env.BROWSER ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const PORT = process.env.DEBUG_PORT ?? "9333";
const [, , stepsFile, w = "1440", h = "1000"] = process.argv;
if (!stepsFile) {
  console.log("usage: node drive.mjs <steps.mjs> [width] [height]");
  process.exit(1);
}
mkdirSync(OUT, {recursive: true});

const browser = spawn(BROWSER, ["--headless=new", "--disable-gpu", "--hide-scrollbars", `--user-data-dir=${join(OUT, "profile")}`,
  `--remote-debugging-port=${PORT}`, `--window-size=${w},${h}`, "about:blank"]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let target;
for (let i = 0; i < 40 && !target; i++) {
  try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((t) => t.type === "page"); } catch {}
  await sleep(250);
}
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));

let id = 0;
const pending = new Map();
const consoleMsgs = [];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (pending.has(m.id)) { pending.get(m.id)(m.result ?? m.error); pending.delete(m.id); }
  if (m.method === "Runtime.consoleAPICalled") {
    consoleMsgs.push(`${m.params.type}: ${m.params.args.map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 160)}`);
  }
};
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({id: i, method, params})); });

/** runs fn in the page with JSON-serializable args and returns its (awaited) result. */
const js = async (fn, ...args) => {
  const res = await send("Runtime.evaluate", {expression: `(${fn.toString()})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true});
  if (res.exceptionDetails) throw new Error(JSON.stringify(res.exceptionDetails).slice(0, 400));
  return res.result?.value;
};
const nav = async (path, wait = 4000) => { await send("Page.navigate", {url: `${BASE}${path}`}); await sleep(wait); };
/** full viewport, or the element matching selector. */
const shot = async (name, selector) => {
  let clip;
  if (selector) {
    const r = await js((sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      el.scrollIntoView({block: "start"});
      const b = el.getBoundingClientRect();
      return {x: b.x + scrollX, y: b.y + scrollY, width: b.width, height: b.height};
    }, selector);
    if (!r) { console.log(`no element for ${selector}`); return; }
    clip = {...r, scale: 1};
    await sleep(800); // let charts re-measure after scrolling
  }
  const {data} = await send("Page.captureScreenshot", clip ? {captureBeyondViewport: true, clip} : {});
  const file = join(OUT, `${name}.png`);
  writeFileSync(file, Buffer.from(data, "base64"));
  console.log(file);
};
const type = async (text) => { for (const ch of text) { await send("Input.insertText", {text: ch}); await sleep(30); } };
const key = async (k) => {
  const enter = k === "Enter";
  await send("Input.dispatchKeyEvent", {type: "keyDown", key: k, code: k, windowsVirtualKeyCode: enter ? 13 : 0, ...(enter ? {text: "\r"} : {})});
  await send("Input.dispatchKeyEvent", {type: "keyUp", key: k, code: k});
};
/** a real mouse click; HeroUI selects ignore element.click(). */
const click = async (x, y) => {
  for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", {type, x, y, button: "left", clickCount: 1});
};
/** switches the theme for this page view without touching saved preferences. */
const theme = (t) => js((t) => { document.documentElement.classList.remove("light", "dark"); document.documentElement.classList.add(t); }, t);

await send("Page.enable");
await send("Runtime.enable");
try {
  const steps = (await import(pathToFileURL(resolve(stepsFile)).href)).default;
  await steps({nav, js, shot, sleep, type, key, click, theme, send});
} catch (e) {
  console.log("STEP ERROR", e.message);
}
console.log("console:", JSON.stringify(consoleMsgs.slice(-12)));
ws.close();
browser.kill();
